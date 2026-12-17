import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

import {
  defaultLogGeminiEvent,
  executeWithGeminiResilience,
  extractHttpStatus,
  GeminiAllUnavailableError,
  isModelInRateLimitCooldown,
  markModelRateLimited,
  sanitizeErrorMessage,
  TEXT_FALLBACK_CANDIDATES,
  TTS_FALLBACK_MAP,
  type GeminiProgressEvent,
} from './server/geminiResilience.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId from firebase-applet-config.json strictly for verifyIdToken
let firebaseProjectId = '';
try {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;
const adminAuth = adminApp ? getAuth(adminApp) : null;

// Shared Gemini API clients (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);
const ALLOWED_TTS_MODELS = new Set(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

// Mencegah permintaan ganda bersamaan dari klik berulang pada operasi yang sama per pengguna
const inFlightRequests = new Set<string>();
let searchGroundingCooldownUntil = 0;

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!adminAuth) {
    res.status(503).json({ error: 'Konfigurasi Firebase proyek belum tersedia di server.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan masuk dengan Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Email akun Google belum terverifikasi.' });
      return;
    }
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email ?? '',
    };
    next();
  } catch (err) {
    console.error('verifyIdToken failed:', err);
    res.status(401).json({ error: 'Token sesi tidak valid atau kedaluwarsa. Silakan muat ulang atau masuk kembali.' });
  }
}

function getSafeTextModel(requested?: unknown): string {
  if (typeof requested === 'string' && ALLOWED_TEXT_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-4-hydrogen';
}

function getSafeTtsModel(requested?: unknown): string {
  if (typeof requested === 'string' && ALLOWED_TTS_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-3.8-flash-tts';
}

function safeParseAiJson<T extends Record<string, unknown>>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function mapGeminiError(
  err: unknown,
  operation = 'gemini-request',
  fallbackModelName = 'unknown',
): { status: number; message: string; retryable: boolean } {
  if (err instanceof GeminiAllUnavailableError) {
    return {
      status: 503,
      message: 'AI sementara tidak tersedia. Silakan coba kembali.',
      retryable: true,
    };
  }

  const status = extractHttpStatus(err);
  const safeMsg = sanitizeErrorMessage(err);

  if (status === 503) {
    return {
      status: 503,
      message: 'AI sementara tidak tersedia. Silakan coba kembali.',
      retryable: true,
    };
  }
  if (status === 403 || safeMsg.includes('API_KEY_INVALID') || safeMsg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Kunci API Gemini belum valid atau tidak memiliki izin. Silakan periksa API key Anda di panel Settings > Secrets.',
      retryable: false,
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'Kuota permintaan Gemini API sedang penuh (429). Silakan tunggu beberapa saat lalu coba lagi, atau gunakan API key berbayar melalui panel Settings > Secrets.',
      retryable: true,
    };
  }
  if (status === 404) {
    return {
      status: 404,
      message: 'Model Gemini yang dipilih tidak tersedia pada endpoint saat ini.',
      retryable: false,
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'Permintaan tidak valid untuk Gemini API. Periksa kembali masukan Anda.',
      retryable: false,
    };
  }

  defaultLogGeminiEvent({
    timestamp: new Date().toISOString(),
    model: fallbackModelName,
    operation,
    httpStatus: status,
    attempts: 1,
    errorMessage: safeMsg,
  });

  return {
    status: 500,
    message: 'Terjadi kesalahan pada server AI. Silakan coba kembali.',
    retryable: true,
  };
}

function createAiResponder(req: Request, res: Response) {
  const wantsNdjson = Boolean(req.headers.accept?.includes('application/x-ndjson'));
  let streamStarted = false;

  const ensureStreamHeaders = () => {
    if (wantsNdjson && !streamStarted && !res.headersSent) {
      streamStarted = true;
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    }
  };

  return {
    sendProgress(event: GeminiProgressEvent) {
      if (!wantsNdjson) return;
      ensureStreamHeaders();
      res.write(`${JSON.stringify(event)}\n`);
    },
    sendResult(data: unknown) {
      if (wantsNdjson) {
        ensureStreamHeaders();
        res.write(`${JSON.stringify({ type: 'result', data })}\n`);
        res.end();
        return;
      }
      res.json(data);
    },
    sendError(status: number, message: string, retryable = true) {
      if (wantsNdjson && streamStarted) {
        res.write(`${JSON.stringify({ type: 'error', status, error: message, retryable })}\n`);
        res.end();
        return;
      }
      res.status(status).json({ error: message, retryable });
    },
  };
}

function splitTextForTts(text: string, maxChunkLength = 1400): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (cleaned.length <= maxChunkLength) {
    return [cleaned];
  }

  const paragraphs = cleaned.split(/\n+/).filter((p) => p.trim().length > 0);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).trim().length <= maxChunkLength) {
      current = current ? `${current}\n\n${para}` : para;
    } else {
      if (current) chunks.push(current);
      if (para.length <= maxChunkLength) {
        current = para;
      } else {
        // Split long paragraph by sentence
        const sentences = para.match(/[^.!?]+[.!?]+(\s|$)/g) || [para];
        let sub = '';
        for (const sent of sentences) {
          if ((sub + ' ' + sent).trim().length <= maxChunkLength) {
            sub = sub ? `${sub} ${sent.trim()}` : sent.trim();
          } else {
            if (sub) chunks.push(sub);
            sub = sent.trim().slice(0, maxChunkLength);
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [cleaned.slice(0, maxChunkLength)];
}

function concatenateWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 0) {
    return Buffer.alloc(0);
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  // Standard RIFF WAV header is 44 bytes (Gemini unary TTS outputs 24kHz mono 16-bit WAV)
  const firstHeader = Buffer.from(wavBuffers[0].subarray(0, 44));
  const pcmChunks = wavBuffers.map((buf) => (buf.length > 44 ? buf.subarray(44) : buf));
  const totalDataLength = pcmChunks.reduce((acc, b) => acc + b.length, 0);

  // Update RIFF chunk size (total length - 8) and data subchunk size
  firstHeader.writeUInt32LE(36 + totalDataLength, 4);
  firstHeader.writeUInt32LE(totalDataLength, 40);

  return Buffer.concat([firstHeader, ...pcmChunks]);
}

function estimateWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  // Read byteRate from WAV header bytes 28..31 (fallback 48000 for 24kHz mono 16-bit)
  const byteRate = wavBuffer.readUInt32LE(28) || 48000;
  const dataSize = wavBuffer.length - 44;
  return Math.max(0.1, Number((dataSize / byteRate).toFixed(1)));
}

function cleanNarrationForSpeech(rawText: string): string {
  // Strip any stray bracketed visual instructions if user accidentally left them
  return rawText
    .replace(/\[(?:VISUAL|ARAHAN VISUAL|LAYAR|GAMBAR|CATATAN VISUAL)[^\]]*\]/gi, '')
    .replace(/\((?:VISUAL|ARAHAN VISUAL|GAMBAR):[^)]*\)/gi, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'EDUCONTENT STUDIO' });
  });

  // 1. Social Media Trend & Viral Learning Content Analysis Endpoint
  app.post('/api/ai/analyze-curriculum', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:analyze-curriculum`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Permintaan analisa sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    let selectedModel = 'gemini-4-hydrogen';

    try {
      const {
        topic = 'Konten Edukasi Anak SD',
        targetAudience = 'Semua Siswa SD & Orang Tua',
        platform = 'Semua Platform Sosmed (TikTok, Reels, Shorts)',
        englishLibraryContext = null,
        model,
      } = req.body ?? {};

      const cleanTopic = String(topic || 'Konten Edukasi Anak SD').trim().slice(0, 500);
      const cleanAudience = String(targetAudience || 'Semua Siswa SD & Orang Tua').trim().slice(0, 100);
      const cleanPlatform = String(platform || 'Semua Platform Sosmed').trim().slice(0, 100);
      const engCtx =
        englishLibraryContext && typeof englishLibraryContext === 'object'
          ? {
              pillarLabel: String((englishLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((englishLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((englishLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 200),
              contextLabel: String((englishLibraryContext as Record<string, unknown>).contextLabel || '').trim().slice(0, 150),
              contextDescription: String((englishLibraryContext as Record<string, unknown>).contextDescription || '').trim().slice(0, 300),
            }
          : null;
      selectedModel = getSafeTextModel(model);

      // Step 1: Gather live social media trend context via Google Search grounding (best-effort)
      let liveTrendContext = '';
      let searchSources: string[] = [];
      let step1PrimaryUnavailable = isModelInRateLimitCooldown(selectedModel);

      if (Date.now() >= searchGroundingCooldownUntil) {
        const searchCandidates = [
          selectedModel,
          ...(TEXT_FALLBACK_CANDIDATES[selectedModel] || []),
        ].filter(
          (m, idx, arr) =>
            ALLOWED_TEXT_MODELS.has(m) &&
            arr.indexOf(m) === idx &&
            !isModelInRateLimitCooldown(m),
        );

        for (const searchModel of searchCandidates) {
          try {
            const searchResp = await ai.models.generateContent({
              model: searchModel,
              contents: `Cari tahu tren konten edukasi dan pembelajaran anak/sekolah dasar yang sedang ramai diminati atau viral di media sosial Indonesia saat ini (${cleanPlatform}) terkait topik "${cleanTopic}" untuk audiens "${cleanAudience}". Sebutkan pola topik, gaya penyajian, dan alasan kenapa banyak ditonton, di-save, atau di-share.`,
              config: {
                tools: [{ googleSearch: {} }],
              },
            });

            liveTrendContext = (searchResp.text ?? '').trim();
            const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(chunks)) {
              searchSources = chunks
                .map((c: { web?: { title?: string; uri?: string } }) => c.web?.title || '')
                .filter((t: string) => t.length > 0)
                .slice(0, 5);
            }
            searchGroundingCooldownUntil = 0;
            break;
          } catch (searchErr) {
            const searchStatus = extractHttpStatus(searchErr);
            if (searchStatus === 429) {
              markModelRateLimited(searchModel);
              if (searchModel === selectedModel) {
                step1PrimaryUnavailable = true;
              }
              // Jika semua model terkena 429 atau kuota Search Grounding penuh, jeda sementara 30 menit
              searchGroundingCooldownUntil = Date.now() + 30 * 60 * 1000;
            } else if (searchStatus === 503) {
              if (searchModel === selectedModel) {
                step1PrimaryUnavailable = true;
              }
              searchGroundingCooldownUntil = Date.now() + 2 * 60 * 1000;
            } else if (searchStatus === 403 || searchStatus === 400 || searchStatus === 404) {
              searchGroundingCooldownUntil = Date.now() + 30 * 60 * 1000;
            }
            console.info(
              `[analyze-curriculum] Search grounding dilewati (${searchModel}, status ${searchStatus}), lanjut analisa langsung.`,
            );
          }
        }
      }

      const systemInstruction = `Anda adalah Analis Tren Media Sosial & Strategi Konten Edukasi Indonesia.
Tugas Anda sederhana dan praktis: menganalisa konten pembelajaran apa yang sedang banyak peminatnya atau berpotensi viral di media sosial sekarang, lalu memberikan rekomendasi konten saran yang konkret.
Jangan membahas Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), atau birokrasi kurikulum yang rumit. Fokus pada minat audiens sosmed, daya tarik visual/emosional, potensi save & share, dan saran konten siap eksekusi dalam Bahasa Indonesia.`;

      const englishResearchNote = engCtx?.topicTitle
        ? `\nKONTEKS ENGLISH CONTENT LIBRARY (ENGLISH MADE EASY – INDONESIAN KIDS):
- Pilar & Sub-bagian: ${engCtx.pillarLabel}${engCtx.subSectionTitle ? ` · ${engCtx.subSectionTitle}` : ''}
- Materi Terpilih: ${engCtx.topicTitle}
- Konteks Situasi Anak Indonesia: ${engCtx.contextLabel}${engCtx.contextDescription ? ` (${engCtx.contextDescription})` : ''}
- Standar: Target audiens anak Indonesia usia 8–12 tahun (kelas 3–6 SD), level Beginner–Elementary, bahasa pengantar Bahasa Indonesia, praktis, komunikatif, dekat dengan keseharian anak, bukan ceramah buku pelajaran.\n`
        : '';

      const userPrompt = `Analisa peluang konten pembelajaran yang berpotensi ramai peminat atau viral di media sosial sekarang:
- Fokus Topik / Bidang: ${cleanTopic}
- Target Audiens: ${cleanAudience}
- Platform Utama: ${cleanPlatform}
${englishResearchNote}${liveTrendContext ? `\nRingkasan Riset Tren Terkini:\n${liveTrendContext}\n` : ''}

Berikan hasil analisa yang ringkas, jelas, dan langsung pakai:
1. title: Judul ringkas laporan analisa tren (maks 120 karakter).
2. socialTrendSummary: Ringkasan kondisi dunia sosmed sekarang — jenis konten belajar apa yang sedang ramai dicari, ditonton, dan disukai audiens (2-3 paragraf singkat padat).
3. trendingTopics: 4-6 poin topik/tema pembelajaran yang sedang naik daun atau banyak peminatnya di sosmed sekarang.
4. viralReasons: 4-6 alasan psikologis & algoritma mengapa konten tersebut berpotensi viral (banyak save, share, komentar).
5. suggestedContents: 5-7 saran konten konkret yang bisa langsung dibuat (sertakan sudut pandang eksekusinya).
6. hookAndTips: 4-5 saran hook 3 detik pertama & cara penyampaian agar penonton betah menonton sampai habis.
7. catchyShortTitles: 6-8 saran judul SINGKAT yang unik, kuat hook-nya, dan memikat penonton (WAJIB 3-7 kata saja, siap pasang di cover TikTok, IG Reels, & YouTube Shorts). Buat bervariasi menggunakan berbagai rumus hook: rasa penasaran/curiosity gap, plot twist/kontraintuitif, mitos vs fakta, tantangan cepat, trik/hack unik, dan POV relatable. Hindari judul kaku seperti buku pelajaran!
8. uploadScheduleSuggestions: 3 rekomendasi jadwal upload layaknya asisten pribadi yang memberi saran & mengingatkan — masing-masing untuk TikTok, Instagram Reels, dan YouTube Shorts (sebutkan hari terbaik, jam prime time WIB untuk audiens siswa/orang tua Indonesia, dan pengingat strategi singkatnya).`;

      const step2Primary = step1PrimaryUnavailable
        ? (TEXT_FALLBACK_CANDIDATES[selectedModel]?.[0] || selectedModel)
        : selectedModel;
      const step2Result = await executeWithGeminiResilience({
        operation: 'analyze-curriculum',
        primaryModel: step2Primary,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[step2Primary],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  socialTrendSummary: { type: Type.STRING },
                  trendingTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  viralReasons: { type: Type.ARRAY, items: { type: Type.STRING } },
                  suggestedContents: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hookAndTips: { type: Type.ARRAY, items: { type: Type.STRING } },
                  catchyShortTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
                  uploadScheduleSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'title',
                  'socialTrendSummary',
                  'trendingTopics',
                  'viralReasons',
                  'suggestedContents',
                  'hookAndTips',
                  'catchyShortTitles',
                  'uploadScheduleSuggestions',
                ],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(step2Result.data.text, {});
      const mappedAnalysis = {
        title: String(parsed.title || `Analisa Tren: ${cleanTopic}`).slice(0, 200),
        isVerifiedAgainstDoc: searchSources.length > 0,
        verificationNote:
          searchSources.length > 0
            ? `Analisa diperkaya riset tren web terkini (${searchSources.join(', ')}).`
            : 'Analisa tren sosmed dan potensi viral disusun berdasarkan pola minat konten edukasi terkini.',
        learningOutcomes: String(parsed.socialTrendSummary || '').slice(0, 4000),
        relevantMaterials: Array.isArray(parsed.trendingTopics) ? parsed.trendingTopics.slice(0, 15) : [],
        dailyLifeConnections: Array.isArray(parsed.viralReasons) ? parsed.viralReasons.slice(0, 15) : [],
        videoOpportunities: Array.isArray(parsed.suggestedContents) ? parsed.suggestedContents.slice(0, 15) : [],
        learningObjectives: Array.isArray(parsed.hookAndTips) ? parsed.hookAndTips.slice(0, 15) : [],
        conceptMap: Array.isArray(parsed.catchyShortTitles) ? parsed.catchyShortTitles.slice(0, 20) : [],
        studentDifficulties: Array.isArray(parsed.uploadScheduleSuggestions)
          ? parsed.uploadScheduleSuggestions.slice(0, 15)
          : [],
        crossCurricularLinks: [],
      };

      responder.sendResult({
        analysis: mappedAnalysis,
        modelUsed: step2Result.modelUsed,
        usedFallback: step2Result.usedFallback || step1PrimaryUnavailable,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'analyze-curriculum', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 2. Content Ideas Generation Endpoint
  app.post('/api/ai/generate-ideas', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:generate-ideas`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Permintaan generate ide sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const { analysis, customTopic, count = 4, preferredFormats, englishLibraryContext = null, model } = req.body ?? {};
    if (!analysis && !String(customTopic || '').trim()) {
      res.status(400).json({
        error: 'Pilih hasil analisis atau masukkan topik pembelajaran terlebih dahulu.',
        retryable: false,
      });
      return;
    }

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const selectedModel = getSafeTextModel(model);

    try {
      const safeCount = Math.min(Math.max(Number(count) || 4, 2), 10);
      const engCtx =
        englishLibraryContext && typeof englishLibraryContext === 'object'
          ? {
              pillarLabel: String((englishLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((englishLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((englishLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 200),
              contextLabel: String((englishLibraryContext as Record<string, unknown>).contextLabel || '').trim().slice(0, 150),
              contextDescription: String((englishLibraryContext as Record<string, unknown>).contextDescription || '').trim().slice(0, 300),
            }
          : null;

      const allowedFormatsList = [
        'Video edukasi singkat',
        'Storytelling',
        'Fakta menarik',
        'Penjelasan konsep',
        'Tips pembelajaran',
        'Animasi edukatif',
        'Video edukasi berdurasi panjang',
      ];

      const contextText = analysis
        ? `Berdasarkan hasil analisa tren konten pembelajaran berikut:
Judul Analisa: ${analysis.title}
Platform / Fokus: ${analysis.curriculum} · ${analysis.subject}
Topik: ${analysis.topic}
Tren Sosmed Saat Ini: ${analysis.learningOutcomes || ''}
Topik Ramai Peminat: ${(analysis.relevantMaterials || []).join('; ')}
Saran Konten Berpotensi Viral: ${(analysis.videoOpportunities || []).join('; ')}
Alasan Potensi Viral: ${(analysis.dailyLifeConnections || []).join('; ')}`
        : `Berdasarkan topik pembelajaran: ${String(customTopic || '').slice(0, 500)}`;

      const englishIdeaGuidance = engCtx?.topicTitle
        ? `
ATURAN KHUSUS ENGLISH CONTENT LIBRARY (ENGLISH MADE EASY – INDONESIAN KIDS):
- Pilar: ${engCtx.pillarLabel}${engCtx.subSectionTitle ? ` (${engCtx.subSectionTitle})` : ''}
- Satu Topik Utama Spesifik: ${engCtx.topicTitle} (jangan gabungkan topik besar lain)
- Konteks Situasi: ${engCtx.contextLabel}${engCtx.contextDescription ? ` — ${engCtx.contextDescription}` : ''}
- Target Audiens: Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD, level Beginner–Elementary).
- Gunakan bahasa pengantar Indonesia yang komunikatif dan contoh kalimat/percakapan bahasa Inggris yang akurat secara tata bahasa, dekat dengan keseharian anak Indonesia, serta bukan ceramah buku pelajaran kaku.
- Hindari slang kasar/vulgar/palsu; jika topik informal, jelaskan bahwa ungkapan itu bersifat informal dan kapan tepat dipakai.`
        : '';

      const formatInstruction =
        Array.isArray(preferredFormats) && preferredFormats.length > 0
          ? `Prioritaskan variasi dari format berikut: ${preferredFormats.join(', ')}.`
          : 'Gunakan variasi format video yang beragam.';

      const result = await executeWithGeminiResilience({
        operation: 'generate-ideas',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `${contextText}
${englishIdeaGuidance}

Hasilkan ${safeCount} rekomendasi ide konten video edukasi yang segar, kreatif, menarik, dan 100% setia pada topik di atas.
${formatInstruction}
Format video WAJIB dipilih tepat dari daftar berikut: ${allowedFormatsList.join(' | ')}.
Untuk setiap ide:
- Pastikan "title", "mainTopic", "hook", "angle", "summary", dan "keyMessage" konsisten membahas topik yang diminta di atas (jangan melenceng ke topik lain).
- Buat "title" yang singkat (3-8 kata saja), unik, punya hook kuat (memancing rasa penasaran, plot twist, atau insight menarik) agar penonton berhenti scroll, namun tetap menyebutkan atau mencerminkan inti topiknya dengan jelas. Jangan pakai judul kaku seperti "Belajar Materi X".
- Sertakan 4 alternatif judul singkat tambahan pada "shortTitleOptions" (masing-masing 3-8 kata) yang 100% masih membahas "mainTopic" dan "summary" ide tersebut, hanya berbeda sudut pandang hook (curiosity gap, mitos vs fakta, POV relatable, atau tips cepat).`,
            config: {
              systemInstruction:
                'Anda adalah Produser Kreatif Konten Edukasi Indonesia. Semua respons wajib dalam Bahasa Indonesia yang komunikatif, hangat, mudah dipahami, dan selalu setia pada topik yang diberikan.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  ideas: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: {
                          type: Type.STRING,
                          description: 'Judul singkat unik & punya hook kuat menarik penonton (maksimal 3-7 kata)',
                        },
                        shortTitleOptions: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '4 pilihan judul singkat alternatif (3-7 kata) dengan variasi hook unik (curiosity gap, twist, tantangan, POV)',
                        },
                        mainTopic: { type: Type.STRING },
                        targetAudience: { type: Type.STRING },
                        hook: { type: Type.STRING, description: 'Kalimat pembuka 3-5 detik pertama yang memikat perhatian siswa' },
                        angle: { type: Type.STRING, description: 'Sudut pandang pembahasan yang unik' },
                        summary: { type: Type.STRING, description: 'Ringkasan alur isi video' },
                        keyMessage: { type: Type.STRING, description: 'Pesan inti pembelajaran' },
                        format: { type: Type.STRING, enum: allowedFormatsList },
                        estimatedDuration: { type: Type.STRING, description: 'Contoh: 60 detik atau 4-5 menit' },
                        visualSuggestions: { type: Type.STRING, description: 'Saran visual, properti, atau ilustrasi konkret' },
                        whyWorthCreating: { type: Type.STRING, description: 'Alasan pedagogis & daya tarik konten' },
                      },
                      required: [
                        'title',
                        'shortTitleOptions',
                        'mainTopic',
                        'targetAudience',
                        'hook',
                        'angle',
                        'summary',
                        'keyMessage',
                        'format',
                        'estimatedDuration',
                        'visualSuggestions',
                        'whyWorthCreating',
                      ],
                    },
                  },
                },
                required: ['ideas'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<{ ideas?: unknown[] }>(result.data.text, { ideas: [] });
      responder.sendResult({
        ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [],
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'generate-ideas', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 3. Script & Prompt Generation Endpoint
  app.post('/api/ai/generate-script', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const {
      mode,
      title,
      ideaMainTopic,
      ideaFormat,
      ideaHook,
      ideaAngle,
      ideaSummary,
      targetAudience,
      platform,
      duration,
      languageStyle,
      narratorCharacter,
      deliveryStyle,
      keyMessage,
      englishLibraryMode = false,
      englishPillar = '',
      includeVisualDirections = true,
      model,
    } = req.body ?? {};

    const normalizedMode = mode === 'prompt' ? 'prompt' : 'narration';
    const operation = normalizedMode === 'prompt' ? 'generate-script-prompt' : 'generate-script-narration';
    const lockKey = `${uid}:${operation}`;

    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Permintaan pembuatan prompt/naskah sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!title || String(title).trim().length === 0) {
      res.status(400).json({
        error: 'Judul konten wajib diisi untuk membuat prompt atau naskah.',
        retryable: false,
      });
      return;
    }

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const selectedModel = getSafeTextModel(model);

    try {
      const safeAudience = String(targetAudience || '').trim() || 'Penonton Indonesia sesuai topik';
      const isEnglishMode = Boolean(englishLibraryMode);
      const wantsVisuals = includeVisualDirections !== false;
      const safeEnglishPillar = String(englishPillar || '').trim();
      const hasIdeaContext = Boolean(
        String(ideaHook || '').trim() ||
          String(ideaAngle || '').trim() ||
          String(ideaSummary || '').trim() ||
          String(ideaMainTopic || '').trim(),
      );

      const specSummary = `Judul Konten: ${title}
Topik Utama: ${ideaMainTopic || title}
${isEnglishMode && safeEnglishPillar ? `Pilar Library English Made Easy: ${safeEnglishPillar}\n` : ''}Format / Gaya Konten: ${ideaFormat || 'Video edukasi singkat'}
Hook Pembuka Wajib: ${ideaHook || '-'}
Sudut Pandang (Angle) Wajib: ${ideaAngle || '-'}
Ringkasan Alur Ide: ${ideaSummary || '-'}
Pesan Utama: ${keyMessage || '-'}
Target Penonton: ${safeAudience}
Platform: ${platform || 'YouTube Shorts / Reels / TikTok'}
Target Durasi: ${duration || '1 menit'}
Gaya Bahasa: ${languageStyle || 'Ramah, komunikatif, dan mudah dipahami'}
Karakter Narator: ${narratorCharacter || 'Pendidik yang hangat dan komunikatif'}
Gaya Penyampaian: ${deliveryStyle || 'Bercerita interaktif'}`;

      const ideaAdherenceRule = hasIdeaContext
        ? `ATURAN KESETIAAN IDE (MUTLAK):
- Naskah/prompt WAJIB mengikuti 100% Judul Konten, Topik Utama, Hook Pembuka Wajib, Sudut Pandang (Angle) Wajib, Ringkasan Alur Ide, dan Pesan Utama di atas.
- JANGAN keluar topik, JANGAN mengganti premis utama, dan JANGAN mengarang konsep baru di luar Ringkasan Alur Ide yang dipilih.
- Bagian pembuka (3 detik pertama) WAJIB langsung mengadaptasi Hook Pembuka Wajib dan Sudut Pandang (Angle) di atas.
- Gunakan contoh dan bahasa yang tepat untuk Target Penonton "${safeAudience}", jangan memaksakan audiens lain.`
        : `ATURAN FOKUS TOPIK:
- Fokus penuh pada Judul Konten, Pesan Utama, dan Target Penonton "${safeAudience}". Jangan melebar ke topik lain di luar judul.`;

      const englishLibraryRules = isEnglishMode
        ? `
ATURAN KHUSUS ENGLISH MADE EASY – INDONESIAN KIDS (WAJIB DIPATUHI):
- Fokus HANYA pada satu topik utama di atas (${ideaMainTopic || title}). Jangan menggabungkan beberapa topik besar dalam satu naskah.
- Target audiens: anak Indonesia usia 8–12 tahun (kelas 3–6 SD), level Beginner hingga Elementary.
- Posisi konten: praktis, sederhana, komunikatif, dan menyenangkan — BUKAN ceramah atau penjelasan buku pelajaran yang kaku.
- Bahasa lisan bilingual Indonesia–Inggris yang natural: Bahasa Indonesia dipakai untuk menjelaskan arti dan konteks dengan kalimat pendek yang ramah anak; setiap ungkapan/kalimat bahasa Inggris WAJIB disertai arti bahasa Indonesia yang alami (hindari terjemahan harfiah yang kaku).
- Standar akurasi & keamanan:
  * Semua kalimat bahasa Inggris WAJIB benar secara tata bahasa (grammar) dan alami digunakan penutur asli.
  * Jangan menyederhanakan materi hingga menyampaikan aturan grammar yang salah.
  * Jangan membuat slang atau singkatan palsu, jangan mengklaim sesuatu sedang tren tanpa bukti, dan jangan memakai slang kasar/vulgar/tidak sesuai usia.
  * Jika membahas bahasa informal/slang (Pilar 4), jelaskan secara eksplisit bahwa ungkapan itu bersifat informal dan kapan tepat digunakan.
  * Gunakan nama tokoh dan situasi nyata yang dekat dengan keseharian anak Indonesia (misalnya di rumah, kantin sekolah, main bersama teman).
- Alur pengembangan narasi:
  1. Pembukaan menarik yang langsung memperkenalkan situasi sehari-hari atau pertanyaan pemantik (hindari basa-basi panjang).
  2. Penjelasan materi bertahap dengan kalimat pendek dan mudah diucapkan.
  3. Contoh kalimat bahasa Inggris lengkap dengan arti bahasa Indonesia + contoh percakapan singkat yang sesuai.
  4. Ajak penonton mencoba mengucapkan/menjawab + 1 latihan atau kuis singkat interaktif.
  5. Rangkuman singkat dan penutup positif yang menyemangati anak.
- ${
  wantsVisuals
    ? 'Jika menyertakan arahan visual, pisahkan sepenuhnya ke field visualDirections — jangan pernah mencampurnya ke dalam teks narasi lisan.'
    : 'JANGAN menyertakan arahan visual, prompt gambar, atau arahan editing apa pun karena pengguna tidak memintanya — fokus 100% pada teks narasi voice-over murni.'
}`
        : '';

      if (normalizedMode === 'prompt') {
        const result = await executeWithGeminiResilience({
          operation: 'generate-script-prompt',
          primaryModel: selectedModel,
          fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
          allowedModels: ALLOWED_TEXT_MODELS,
          client: ai,
          onProgress: (ev) => responder.sendProgress(ev),
          runFn: async (activeModel) =>
            ai.models.generateContent({
              model: activeModel,
              contents: `Buatkan satu prompt profesional dalam Bahasa Indonesia yang siap disalin dan digunakan untuk menghasilkan naskah narasi video yang utuh dan tepat sasaran berdasarkan spesifikasi berikut:
${specSummary}

${ideaAdherenceRule}
${englishLibraryRules}

Prompt harus memuat peran AI, konteks audiens ("${safeAudience}"), kewajiban mempertahankan Topik Utama, Hook, Angle, dan Ringkasan Alur Ide di atas, struktur alur narasi yang jelas (pembukaan langsung ke situasi/hook, pembahasan bertahap dengan contoh konkret, ajakan interaksi/kuis bila relevan, kesimpulan dan penutup positif), aturan menulis kalimat narasi utuh yang natural diucapkan untuk voice-over (bukan poin-poin), serta ${
                isEnglishMode && !wantsVisuals
                  ? 'larangan menyertakan arahan visual, prompt gambar, atau arahan editing apa pun.'
                  : 'pemisahan tegas antara teks narasi TTS dan arahan visual.'
              }`,
              config: {
                systemInstruction:
                  'Anda adalah Prompt Engineer profesional untuk produksi naskah video edukasi Indonesia. Pastikan prompt mengunci topik, keakuratan materi, dan audiens secara persis tanpa melenceng.',
              },
            }),
        });

        responder.sendResult({
          generatedPrompt: (result.data.text ?? '').trim(),
          modelUsed: result.modelUsed,
          usedFallback: result.usedFallback,
        });
        return;
      }

      // mode === 'narration'
      const result = await executeWithGeminiResilience({
        operation: 'generate-script-narration',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Tuliskan naskah narasi video yang LENGKAP dan 100% setia pada topik/ide berikut:
${specSummary}

${ideaAdherenceRule}
${englishLibraryRules}

ATURAN PENULISAN NARASI (SANGAT PENTING):
1. Alur narasi mengalir natural:
   - Pembukaan langsung ke situasi/pertanyaan pemantik atau Hook Pembuka Wajib (tanpa basa-basi panjang)
   - Penjelasan bertahap yang jelas & mudah dipahami "${safeAudience}"
   - Contoh nyata & percakapan singkat yang relevan (plus terjemahan bahasa Indonesia bila mode bilingual)
   - Ajakan menirukan / latihan singkat atau kuis ringan
   - Rangkuman & penutup positif yang natural untuk "${platform || 'media sosial'}"
2. Field "narrationText" HARUS berisi kalimat narasi utuh yang natural saat diucapkan oleh voice over / TTS, BUKAN poin-poin atau daftar bullet.
3. JANGAN masukkan label seperti "[Hook]:", "(Visual: ...)", instruksi kamera, nama pembicara dalam kurung siku, atau efek suara ke dalam "narrationText". Teks dalam "narrationText" harus 100% murni kalimat yang dibacakan!
4. ${
              wantsVisuals
                ? 'Seluruh arahan visual, ilustrasi, teks layar, dan transisi video dipisahkan ke dalam field "visualDirections" yang disusun berurutan per segmen.'
                : 'JANGAN buat arahan visual, prompt gambar, atau arahan editing sama sekali. Isi field "visualDirections" dengan string kosong "".'
            }`,
            config: {
              systemInstruction: isEnglishMode
                ? 'Anda adalah Penulis Naskah Edukasi Bilingual Indonesia–Inggris untuk anak SD Indonesia (English Made Easy). Pastikan seluruh kalimat bahasa Inggris 100% akurat secara grammar, alami, ramah anak usia 8–12 tahun, tanpa bahasa kaku buku teks, dan teks narrationText 100% siap dibacakan voice-over.'
                : 'Anda adalah Penulis Naskah Video profesional Indonesia. Anda WAJIB setia pada ide, hook, angle, ringkasan, dan target penonton yang diberikan—dilarang keras keluar topik. Pisahkan mutlak teks lisan TTS dari arahan visual.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  narrationText: {
                    type: Type.STRING,
                    description:
                      'Teks narasi utuh murni siap dibacakan oleh Text-to-Speech, tanpa instruksi visual, prompt gambar, atau tag panggung.',
                  },
                  visualDirections: {
                    type: Type.STRING,
                    description: wantsVisuals
                      ? 'Panduan visual, ilustrasi, B-roll, dan teks layar terpisah yang selaras dengan alur narasi.'
                      : 'Biarkan kosong "" karena arahan visual tidak diminta.',
                  },
                },
                required: ['narrationText', 'visualDirections'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      const cleanNarration = cleanNarrationForSpeech(String(parsed.narrationText ?? ''));
      responder.sendResult({
        narrationText: cleanNarration,
        visualDirections: wantsVisuals ? String(parsed.visualDirections ?? '').trim() : '',
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, operation, selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 4. Gemini Text-to-Speech Generation Endpoint
  app.post('/api/ai/generate-speech', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:generate-speech`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Proses pembuatan suara sebelumnya masih berjalan. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      text,
      model,
      voiceName = 'Kore',
      language = 'Bahasa Indonesia',
      speakingStyle = 'Ramah, jelas, dan edukatif',
      intonation = 'Ekspresif dan bersahabat',
      speakingRate = 'Normal',
      emotion = 'Hangat dan antusias',
    } = req.body ?? {};

    if (typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({
        error: 'Teks narasi untuk diubah menjadi suara tidak boleh kosong.',
        retryable: false,
      });
      return;
    }

    const safeText = cleanNarrationForSpeech(text);
    if (!safeText) {
      res.status(400).json({
        error: 'Teks narasi tidak menyisakan kalimat lisan setelah pembersihan arahan visual.',
        retryable: false,
      });
      return;
    }

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const safeModel = getSafeTtsModel(model);

    try {
      const safeVoice = typeof voiceName === 'string' && ALLOWED_VOICES.has(voiceName) ? voiceName : 'Kore';

      const styleInstruction = [
        `Bahasa: ${String(language).slice(0, 40)}`,
        `Gaya bicara: ${String(speakingStyle).slice(0, 80)}`,
        `Intonasi: ${String(intonation).slice(0, 60)}`,
        `Kecepatan penyampaian: ${String(speakingRate).slice(0, 30)}`,
        `Emosi narasi: ${String(emotion).slice(0, 60)}`,
      ].join('. ');

      const chunks = splitTextForTts(safeText, 1400);
      const wavBuffers: Buffer[] = [];
      let currentPrimaryModel = safeModel;
      let usedFallbackOverall = false;

      // Proses per segmen dengan ketahanan individual agar segmen yang sudah selesai tidak diulang
      for (let i = 0; i < chunks.length; i++) {
        const chunkText = chunks[i];
        const chunkResult = await executeWithGeminiResilience({
          operation: 'generate-speech',
          primaryModel: currentPrimaryModel,
          fallbackModel: TTS_FALLBACK_MAP[currentPrimaryModel],
          allowedModels: ALLOWED_TTS_MODELS,
          client: ttsAi,
          onProgress: (ev) => responder.sendProgress(ev),
          runFn: async (activeModel) => {
            const ttsResponse = await ttsAi.models.generateContent({
              model: activeModel,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: chunkText,
                      speechMetadata: {
                        style: styleInstruction,
                      },
                    } as unknown as { text: string },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: safeVoice,
                    },
                  },
                },
              },
            });

            const base64Part = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!base64Part) {
              throw new Error('Gemini TTS tidak mengembalikan data audio pada salah satu segmen.');
            }
            return Buffer.from(base64Part, 'base64');
          },
        });

        wavBuffers.push(chunkResult.data);
        if (chunkResult.usedFallback) {
          usedFallbackOverall = true;
          currentPrimaryModel = chunkResult.modelUsed;
        }
      }

      const finalWav = concatenateWavBuffers(wavBuffers);
      const durationSec = estimateWavDurationSeconds(finalWav);

      responder.sendResult({
        audioBase64: finalWav.toString('base64'),
        mimeType: 'audio/wav',
        durationSec,
        sizeBytes: finalWav.length,
        modelUsed: currentPrimaryModel,
        usedFallback: usedFallbackOverall,
        voiceUsed: safeVoice,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'generate-speech', safeModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 5. Catchy Short Title Suggestions Endpoint
  app.post('/api/ai/short-titles', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:short-titles`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Permintaan saran judul sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      topic = '',
      currentTitle = '',
      keyMessage = '',
      hook = '',
      angle = '',
      summary = '',
      targetAudience = '',
      platform = 'TikTok, IG Reels, & YouTube Shorts',
      hookStyle = 'Semua Variasi Hook',
      englishLibraryMode = false,
      englishPillar = '',
      model,
    } = req.body ?? {};
    const safeTopic = String(topic || '').trim().slice(0, 400);
    const safeCurrentTitle = String(currentTitle || '').trim().slice(0, 300);
    const safeKeyMessage = String(keyMessage || '').trim().slice(0, 500);
    const safeHook = String(hook || '').trim().slice(0, 300);
    const safeAngle = String(angle || '').trim().slice(0, 300);
    const safeSummary = String(summary || '').trim().slice(0, 600);
    const safeAudience = String(targetAudience || '').trim().slice(0, 200);
    const isEnglishMode = Boolean(englishLibraryMode);
    const safeEnglishPillar = String(englishPillar || '').trim().slice(0, 120);

    if (!safeTopic && !safeCurrentTitle && !safeKeyMessage && !safeSummary) {
      res.status(400).json({
        error: 'Isi topik atau judul awal terlebih dahulu untuk meminta saran judul singkat.',
        retryable: false,
      });
      return;
    }

    const contextLines = [
      safeTopic ? `Topik Utama: "${safeTopic}"` : '',
      isEnglishMode && safeEnglishPillar ? `Pilar English Made Easy: "${safeEnglishPillar}"` : '',
      safeCurrentTitle ? `Judul Saat Ini: "${safeCurrentTitle}"` : '',
      safeKeyMessage ? `Pesan Utama / Inti Isi: "${safeKeyMessage}"` : '',
      safeHook ? `Hook Pembuka: "${safeHook}"` : '',
      safeAngle ? `Sudut Pandang: "${safeAngle}"` : '',
      safeSummary ? `Ringkasan Alur Video: "${safeSummary}"` : '',
      safeAudience ? `Target Penonton: "${safeAudience}"` : '',
      `Platform: ${String(platform).slice(0, 100)}`,
      `Preferensi Gaya Hook: ${String(hookStyle).slice(0, 80)}`,
    ]
      .filter(Boolean)
      .join('\n');

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const selectedModel = getSafeTextModel(model);

    try {
      const result = await executeWithGeminiResilience({
        operation: 'short-titles',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Konteks Video yang Sedang Dibuat:
${contextLines}

Racik 6 saran judul SINGKAT yang unik, memancing rasa ingin tahu, punya hook kuat (scroll-stopper), dan TETAP 100% RELEVAN dengan topik dan konteks video di atas.

ATURAN KETAT KESESUAIAN TOPIK (WAJIB):
- Setiap saran judul WAJIB membahas topik yang sama persis dengan Topik Utama, Judul Saat Ini, Pesan Utama, dan Ringkasan Alur Video di atas.
- DILARANG keluar topik, DILARANG mengarang subjek/materi lain, dan DILARANG membuat clickbait umum yang mengaburkan apa isi videonya.
- Penonton harus bisa langsung menangkap kaitan judul dengan topik video tersebut dalam 1 detik.
- Jika Preferensi Gaya Hook bukan "Semua Variasi Hook", prioritaskan gaya hook yang dipilih tersebut sambil tetap menjaga akurasi topik.

Teknik variasi hook yang bisa dipakai (seluruhnya wajib terikat pada topik di atas):
1. Curiosity Gap / Misteri (memicu ingin tahu jawaban dari topik di atas)
2. Plot Twist / Kontra-Intuitif (meluruskan anggapan keliru tentang topik di atas)
3. Tips / Cara Cepat (manfaat praktis langsung dari topik di atas)
4. Mitos vs Fakta / Fakta Menarik seputar topik di atas
5. POV / Situasi Sehari-hari yang berkaitan langsung dengan topik di atas
6. Tantangan / Pertanyaan Pemantik yang relevan dengan topik di atas

Aturan bentuk judul:
- Singkat dan padat: 3 hingga 8 kata per judul agar nyaman dibaca cepat di thumbnail/cover video.
- Hindari judul terlalu kaku seperti daftar isi buku teks ("Pembelajaran Tentang...", "Mengenal Materi..."), namun jangan mengorbankan kejelasan topik.${
              isEnglishMode
                ? '\n- KHUSUS MODE ENGLISH MADE EASY: Judul wajib tetap fokus 100% pada materi/ungkapan bahasa Inggris di atas untuk anak Indonesia usia 8–12 tahun (kelas 3–6 SD), memadukan hook bahasa Indonesia yang seru dengan ungkapan bahasa Inggris yang akurat.'
                : ''
            }`,
            config: {
              systemInstruction:
                'Anda adalah Creative Director & Copywriter Konten Video Indonesia yang sangat disiplin menjaga akurasi topik. Tugas Anda adalah membuat variasi judul singkat 3-8 kata yang menarik perhatian TANPA pernah keluar dari topik asli yang diberikan pengguna.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  titles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING, description: 'Judul singkat 3-8 kata yang kuat, unik, dan 100% sesuai topik' },
                        hookType: {
                          type: Type.STRING,
                          description: 'Jenis hook singkat, misal: Curiosity Gap, Plot Twist, Tips Cepat, Mitos vs Fakta, POV Relatable, atau Tantangan',
                        },
                        reason: {
                          type: Type.STRING,
                          description: 'Alasan 1 kalimat kenapa judul ini menarik dan tetap tepat sasaran ke topik',
                        },
                      },
                      required: ['title', 'hookType', 'reason'],
                    },
                  },
                },
                required: ['titles'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<{ titles?: unknown[] }>(result.data.text, { titles: [] });
      responder.sendResult({
        titles: Array.isArray(parsed.titles) ? parsed.titles.slice(0, 8) : [],
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'short-titles', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 6. Personal Assistant Upload Schedule Advisor & Reminder (TikTok, IG Reels, YouTube Shorts)
  app.post('/api/ai/upload-assistant', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:upload-assistant`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Asisten jadwal masih menyusun saran sebelumnya. Mohon tunggu sebentar.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const selectedModel = getSafeTextModel(req.body?.model);

    try {
      const {
        displayName = 'Pendidik',
        currentDate = new Date().toISOString().slice(0, 10),
        currentDayName = 'Hari ini',
        currentTimeWib = '09:00 WIB',
        weeklyTarget = 3,
        monthlyTarget = 12,
        focusTopic = '',
        plannerSummary = [],
        ideasSummary = [],
      } = req.body ?? {};

      const safePlanner = Array.isArray(plannerSummary) ? plannerSummary.slice(0, 12) : [];
      const safeIdeas = Array.isArray(ideasSummary) ? ideasSummary.slice(0, 8) : [];

      const result = await executeWithGeminiResilience({
        operation: 'upload-assistant',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Data Konteks Kreator Saat Ini:
- Nama Kreator: ${String(displayName).slice(0, 80)}
- Tanggal & Waktu Sekarang: ${String(currentDayName).slice(0, 40)}, ${String(currentDate).slice(0, 20)} (${String(currentTimeWib).slice(0, 20)})
- Target Produksi: ${Number(weeklyTarget) || 3} video/minggu (${Number(monthlyTarget) || 12} video/bulan)
- Topik Fokus Tambahan: ${String(focusTopic || 'Konten edukasi anak SD & parenting').slice(0, 200)}
- Daftar Jadwal Aktif di Planner: ${JSON.stringify(safePlanner)}
- Stok Ide di Bank Ide: ${JSON.stringify(safeIdeas)}

Bertindaklah sebagai asisten pribadi yang hangat, proaktif, memberi saran praktis, dan mengingatkan pengguna:
1. Sapa pengguna dan berikan pengingat utama hari ini terkait upload atau progres jadwal mereka (jika ada item belum selesai atau deadline dekat, ingatkan dengan ramah; jika kosong, ajak mulai menjadwalkan).
2. Berikan 3-4 poin pengingat spesifik (status: 'penting' | 'saran' | 'aman').
3. Berikan rencana jadwal upload khusus untuk masing-masing platform: "TikTok", "Instagram Reels", dan "YouTube Shorts" (jam prime time WIB untuk audiens siswa SD & orang tua di Indonesia, hari terbaik, frekuensi mingguan, tips asisten, tanggal slot terdekat format YYYY-MM-DD mulai dari ${String(currentDate).slice(0, 10)}, dan 1 saran judul singkat 3-7 kata yang unik, punya hook tajam, dan memancing penonton untuk platform tersebut).`,
            config: {
              systemInstruction:
                'Anda adalah Asisten Pribadi Konten Kreator Edukasi Indonesia. Nada bicara Anda ramah, suportif, langsung ke inti, bertindak aktif mengingatkan jadwal, memberi saran jam upload TikTok/IG/Shorts, dan meracik judul pendek unik ber-hook tajam yang menghentikan scroll penonton.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  assistantGreeting: { type: Type.STRING },
                  reminders: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        urgency: { type: Type.STRING, enum: ['penting', 'saran', 'aman'] },
                        message: { type: Type.STRING },
                        actionHint: { type: Type.STRING },
                      },
                      required: ['urgency', 'message', 'actionHint'],
                    },
                  },
                  platformSchedules: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        platform: {
                          type: Type.STRING,
                          enum: ['TikTok', 'Instagram Reels', 'YouTube Shorts'],
                        },
                        bestDays: { type: Type.STRING },
                        bestTimes: { type: Type.STRING },
                        frequency: { type: Type.STRING },
                        assistantTip: { type: Type.STRING },
                        suggestedNextSlotDate: { type: Type.STRING },
                        suggestedTitle: {
                          type: Type.STRING,
                          description: 'Saran judul singkat 3-7 kata yang unik, ber-hook kuat (curiosity/twist/tantangan), dan memikat penonton',
                        },
                      },
                      required: [
                        'platform',
                        'bestDays',
                        'bestTimes',
                        'frequency',
                        'assistantTip',
                        'suggestedNextSlotDate',
                        'suggestedTitle',
                      ],
                    },
                  },
                },
                required: ['assistantGreeting', 'reminders', 'platformSchedules'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      responder.sendResult({
        advice: parsed,
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'upload-assistant', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // 7. Social Media Caption & High-Audience Upload Advisor Endpoint
  app.post('/api/ai/caption-assistant', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:caption-assistant`;
    if (inFlightRequests.has(lockKey)) {
      res.status(429).json({
        error: 'Asisten caption masih memproses permintaan sebelumnya. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      title = '',
      contentContext = '',
      targetAudience = 'Siswa SD, Orang Tua, & Guru Indonesia',
      platforms = ['TikTok', 'Instagram Reels', 'YouTube Shorts'],
      captionStyle = 'Variasi Hook Lengkap',
      targetDayLabel = '',
      currentDayName = 'Hari ini',
      currentTimeWib = '09:00 WIB',
      model,
    } = req.body ?? {};

    const cleanTitle = String(title || '').trim().slice(0, 300);
    const cleanContext = String(contentContext || '').trim().slice(0, 2500);
    const cleanTargetDay = String(targetDayLabel || '').trim().slice(0, 80);

    if (!cleanTitle && !cleanContext) {
      res.status(400).json({
        error: 'Isi judul atau ringkasan materi konten terlebih dahulu agar asisten dapat membuat caption.',
        retryable: false,
      });
      return;
    }

    const validPlatforms = Array.isArray(platforms) && platforms.length > 0
      ? platforms.map((p) => String(p).trim().slice(0, 50)).filter(Boolean).slice(0, 6)
      : ['TikTok', 'Instagram Reels', 'YouTube Shorts'];

    inFlightRequests.add(lockKey);
    const responder = createAiResponder(req, res);
    const selectedModel = getSafeTextModel(model);

    try {
      const result = await executeWithGeminiResilience({
        operation: 'caption-assistant',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Konteks Konten yang Akan Di-upload:
- Judul / Topik Konten: ${cleanTitle || '-'}
- Isi / Ringkasan / Potongan Naskah: ${cleanContext || '-'}
- Target Audiens: ${String(targetAudience).slice(0, 120)}
- Platform Tujuan: ${validPlatforms.join(', ')}
- Gaya Caption & Hook yang Diinginkan: ${String(captionStyle).slice(0, 100)}
- Rencana Hari Upload (Opsional): ${cleanTargetDay || 'Belum ditentukan (fleksibel)'}
- Hari & Waktu Saat Ini: ${String(currentDayName).slice(0, 40)}, ${String(currentTimeWib).slice(0, 20)}

Tugas Anda sebagai Asisten Social Media Strategist & Copywriter Konten Edukasi Indonesia:
1. Untuk SETIAP platform yang diminta (${validPlatforms.join(', ')}), buatkan 1 caption siap unggah yang SINGKAT, PADAT, UNIK, dan mengandung HOOK KUAT di baris pembuka (agar orang berhenti scroll).
   - ATURAN PANJANG CAPTION (WAJIB): Jangan menulis caption panjang atau berparagraf-paragraf! Buat "fullCaption" maksimal 2 sampai 3 kalimat pendek saja (sekitar 20–45 kata, total maksimal ~260 karakter termasuk CTA singkat dan 3 hashtag). Ringan dibaca dalam 3 detik.
   - Sesuaikan gaya caption dengan karakter tiap platform (TikTok: punchy & pancing komentar; Instagram Reels: singkat bernilai & ajak save; YouTube Shorts/YouTube: ringkas + kata kunci; Threads/Facebook: obrolan singkat yang akrab).${
     cleanTargetDay
       ? `\n   - Sesuaikan nuansa hook, konteks sapaan, dan CTA agar pas dengan momen hari upload yang dipilih (${cleanTargetDay}) secara natural (tanpa perlu kaku menyebut tanggal).`
       : ''
   }
   - Pisahkan "openingHook" (1 kalimat pembuka singkat maksimal 10 kata) dan "fullCaption" (caption ringkas lengkap termasuk openingHook, 1 kalimat inti, CTA singkat, dan 3 hashtag).
2. Di bagian "highAudienceUploadAdvice", berikan saran upload konten yang BANYAK AUDIENSNYA secara ringkas:
   - "bestAudienceWindows": Untuk tiap platform yang dipilih, jelaskan hari terbaik${
     cleanTargetDay ? ` (utamakan analisis jam prime time terbaik khusus untuk hari ${cleanTargetDay})` : ''
   }, jam prime time WIB dengan audiens terbanyak, perilaku audiens Indonesia di jam tersebut, dan 1 tips singkat agar algoritma mendorong ke lebih banyak penonton.
   - "highDemandContentAngles": Berikan 3 rekomendasi ide/angle konten lanjutan yang sedang tinggi peminatnya (judul singkat ber-hook, format, alasan singkat ramai audiens, dan hook 3 detik pertama).
   - "uploadChecklist": 4 checklist singkat dan praktis sebelum & sesudah upload.`,
            config: {
              systemInstruction:
                'Anda adalah Asisten Strategi Konten & Social Media Copywriter Edukasi Indonesia. Seluruh keluaran wajib berbahasa Indonesia yang segar, natural, kreatif, singkat, tidak bertele-tele, dan berbasis perilaku audiens media sosial Indonesia.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  captions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        platform: { type: Type.STRING },
                        hookType: {
                          type: Type.STRING,
                          description: 'Jenis hook unik, misal: Curiosity Gap, Plot Twist, POV Orang Tua, Tantangan Komentar, Hack Cepat',
                        },
                        openingHook: {
                          type: Type.STRING,
                          description: '1 kalimat hook pembuka singkat maksimal 10 kata',
                        },
                        fullCaption: {
                          type: Type.STRING,
                          description: 'Caption SINGKAT siap salin (maksimal 2-3 kalimat pendek, ~20-45 kata, total di bawah 260 karakter termasuk CTA singkat & 3 hashtag)',
                        },
                        ctaPrompt: {
                          type: Type.STRING,
                          description: '1 kalimat ajakan interaksi singkat maksimal 7 kata',
                        },
                        hashtags: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: 'Maksimal 3-4 hashtag pendek yang relevan',
                        },
                        whyItWorks: {
                          type: Type.STRING,
                          description: 'Alasan 1 kalimat singkat (maksimal 10 kata) mengapa caption ini menarik',
                        },
                      },
                      required: [
                        'platform',
                        'hookType',
                        'openingHook',
                        'fullCaption',
                        'ctaPrompt',
                        'hashtags',
                        'whyItWorks',
                      ],
                    },
                  },
                  highAudienceUploadAdvice: {
                    type: Type.OBJECT,
                    properties: {
                      bestAudienceWindows: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            platform: { type: Type.STRING },
                            peakDays: { type: Type.STRING },
                            peakHoursWib: { type: Type.STRING },
                            audienceBehavior: { type: Type.STRING },
                            expectedReachTip: { type: Type.STRING },
                          },
                          required: [
                            'platform',
                            'peakDays',
                            'peakHoursWib',
                            'audienceBehavior',
                            'expectedReachTip',
                          ],
                        },
                      },
                      highDemandContentAngles: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            titleIdea: { type: Type.STRING },
                            format: { type: Type.STRING },
                            whyHighAudience: { type: Type.STRING },
                            hookAngle: { type: Type.STRING },
                          },
                          required: ['titleIdea', 'format', 'whyHighAudience', 'hookAngle'],
                        },
                      },
                      uploadChecklist: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['bestAudienceWindows', 'highDemandContentAngles', 'uploadChecklist'],
                  },
                },
                required: ['captions', 'highAudienceUploadAdvice'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      responder.sendResult({
        captionAdvice: parsed,
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'caption-assistant', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      inFlightRequests.delete(lockKey);
    }
  });

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`EDUCONTENT STUDIO server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
