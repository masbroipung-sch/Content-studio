import type { GoogleGenAI } from '@google/genai';
import { extractHttpStatus } from './geminiResilience.ts';

export interface GrowthAnalyzeRequestPayload {
  analyticsContext: unknown;
  periodLabel: string;
  materialTopics: string[];
  existingIdeas: Array<Record<string, unknown>>;
  creatorGoal?: string;
}

export interface GrowthChatRequestPayload {
  question: string;
  analyticsContext: unknown;
  periodLabel: string;
  reportSummary?: unknown;
  history: Array<{ role: string; text: string }>;
  materialTopics: string[];
}

function safeParseJson<T extends Record<string, unknown>>(rawText: string | undefined, fallback: T): T {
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

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampStrArray(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeAnalyticsContext(raw: unknown): Record<string, unknown> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const platformStatuses = Array.isArray(obj.platformStatuses)
    ? obj.platformStatuses.slice(0, 6).map((p) => {
        const rec = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        return {
          label: clampStr(rec.label, 40),
          accountName: clampStr(rec.accountName, 80),
          connected: Boolean(rec.connected),
          fetchedAt: clampStr(rec.fetchedAt, 40) || null,
          followers: typeof rec.followers === 'number' ? rec.followers : null,
          totalProfileContentCount:
            typeof rec.totalProfileContentCount === 'number' ? rec.totalProfileContentCount : null,
          totalProfileViews: typeof rec.totalProfileViews === 'number' ? rec.totalProfileViews : null,
          periodPostCount: typeof rec.periodPostCount === 'number' ? rec.periodPostCount : 0,
          periodViews: typeof rec.periodViews === 'number' ? rec.periodViews : null,
          periodReach: typeof rec.periodReach === 'number' ? rec.periodReach : null,
          periodLikes: typeof rec.periodLikes === 'number' ? rec.periodLikes : null,
          periodComments: typeof rec.periodComments === 'number' ? rec.periodComments : null,
          periodShares: typeof rec.periodShares === 'number' ? rec.periodShares : null,
          periodSaves: typeof rec.periodSaves === 'number' ? rec.periodSaves : null,
          avgRetentionPct: typeof rec.avgRetentionPct === 'number' ? rec.avgRetentionPct : null,
          avgDurationSec: typeof rec.avgDurationSec === 'number' ? rec.avgDurationSec : null,
          avgEngagementRatePct:
            typeof rec.avgEngagementRatePct === 'number' ? rec.avgEngagementRatePct : null,
          scopeNote: clampStr(rec.scopeNote, 240),
        };
      })
    : [];

  const sanitizeItems = (arr: unknown, maxCount: number) =>
    Array.isArray(arr)
      ? arr.slice(0, maxCount).map((item) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            platform: clampStr(rec.platformLabel, 40),
            title: clampStr(rec.title, 140),
            publishedAt: clampStr(rec.publishedAt, 20),
            durationSec: typeof rec.durationSec === 'number' ? rec.durationSec : null,
            views: typeof rec.views === 'number' ? rec.views : null,
            reach: typeof rec.reach === 'number' ? rec.reach : null,
            likes: typeof rec.likes === 'number' ? rec.likes : null,
            comments: typeof rec.comments === 'number' ? rec.comments : null,
            shares: typeof rec.shares === 'number' ? rec.shares : null,
            saves: typeof rec.saves === 'number' ? rec.saves : null,
            retentionPct: typeof rec.retentionPct === 'number' ? rec.retentionPct : null,
            avgViewDurationSec:
              typeof rec.avgViewDurationSec === 'number' ? rec.avgViewDurationSec : null,
            engagementRatePct:
              typeof rec.engagementRatePct === 'number' ? rec.engagementRatePct : null,
            captionExcerpt: clampStr(rec.captionOrDesc, 220),
          };
        })
      : [];

  return {
    period: clampStr(obj.period, 16),
    latestFetchedAt: clampStr(obj.latestFetchedAt, 40) || null,
    totals: obj.totals && typeof obj.totals === 'object' ? obj.totals : {},
    periodComparison:
      obj.periodComparison && typeof obj.periodComparison === 'object' ? obj.periodComparison : {},
    platformStatuses,
    topItems: sanitizeItems(obj.topItems, 8),
    evaluationItems: sanitizeItems(obj.evaluationItems, 8),
    recentChronologicalItems: sanitizeItems(obj.filteredItems, 24),
    apiCoverageNotices: clampStrArray(obj.apiCoverageNotices, 8, 220),
    manualEvaluationNotes: clampStrArray(obj.manualEvaluationNotes, 8, 240),
  };
}

async function runInteractionWithFallback({
  ai,
  signal,
  onFallback,
  input,
  systemInstruction,
  jsonSchema,
  timeoutMs = 50_000,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  onFallback?: (model: string, attempt: number, total: number) => void;
  input: string;
  systemInstruction: string;
  jsonSchema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{ rawOutputText: string; modelUsed: string; usedFallback: boolean }> {
  const candidateModels = ['gemini-4-hydrogen', 'gemini-helium'];
  let rawOutputText = '';
  let modelUsed = candidateModels[0];
  let usedFallback = false;
  let lastErr: unknown = null;

  for (let idx = 0; idx < candidateModels.length; idx++) {
    const candidate = candidateModels[idx];
    if (idx > 0) {
      usedFallback = true;
      onFallback?.(candidate, idx + 1, candidateModels.length);
    }

    try {
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      const combinedSignal = AbortSignal.any
        ? AbortSignal.any([signal, timeoutSignal])
        : timeoutSignal;

      const interactionPromise = ai.interactions.create({
        model: candidate,
        input,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: jsonSchema,
        },
        stream: false,
        store: false,
      });

      const interaction = await new Promise<Awaited<typeof interactionPromise>>(
        (resolve, reject) => {
          if (combinedSignal.aborted) {
            const abortErr = new Error('Permintaan dibatalkan.');
            abortErr.name = 'AbortError';
            reject(abortErr);
            return;
          }
          const onAbort = () => {
            const abortErr = new Error('Permintaan dibatalkan atau timeout.');
            abortErr.name = 'AbortError';
            reject(abortErr);
          };
          combinedSignal.addEventListener('abort', onAbort, { once: true });
          interactionPromise
            .then((val) => {
              combinedSignal.removeEventListener('abort', onAbort);
              resolve(val);
            })
            .catch((err) => {
              combinedSignal.removeEventListener('abort', onAbort);
              reject(err);
            });
        },
      );

      rawOutputText = interaction.output_text ?? '';
      modelUsed = candidate;
      lastErr = null;
      break;
    } catch (candidateErr) {
      lastErr = candidateErr;
      if (signal.aborted) throw candidateErr;
      const st = extractHttpStatus(candidateErr);
      const retryable = st === 429 || st === 503 || st === 504 || st === 500;
      if (!retryable || idx === candidateModels.length - 1) {
        throw candidateErr;
      }
    }
  }

  if (lastErr && !rawOutputText) {
    throw lastErr;
  }

  return { rawOutputText, modelUsed, usedFallback };
}

export async function generateGrowthStrategistAnalysis({
  ai,
  signal,
  onFallback,
  payload,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  onFallback?: (model: string, attempt: number, total: number) => void;
  payload: GrowthAnalyzeRequestPayload;
}) {
  const safeContext = sanitizeAnalyticsContext(payload.analyticsContext);
  const safeTopics = clampStrArray(payload.materialTopics, 10, 120);
  const safeIdeas = Array.isArray(payload.existingIdeas)
    ? payload.existingIdeas.slice(0, 12).map((i) => ({
        title: clampStr(i.title, 120),
        mainTopic: clampStr(i.mainTopic, 120),
        format: clampStr(i.format, 60),
        status: clampStr(i.status, 30),
      }))
    : [];
  const cleanGoal = clampStr(payload.creatorGoal, 240);

  const systemInstruction = `Anda adalah AI Growth Strategist — analis performa konten & konsultan pertumbuhan akun media sosial edukasi (Instagram Reels, TikTok, YouTube Shorts) untuk EDUCONTENT STUDIO.
Anda menjalankan 5 peran terpadu:
1. Content Performance Analyst
2. Traffic Opportunity Finder
3. Content Doctor
4. Growth Strategy Advisor
5. Next Content Predictor

ATURAN ANALISIS KETAT (WAJIB DIPATUHI):
- Dasarkan SETIAP temuan, perbandingan, diagnosis, dan rekomendasi pada DATA AKTUAL yang dikirimkan. Jangan pernah memberi saran generik tanpa mengutip konten/angka spesifik dari data.
- BEDAKAN TEGAS nilai "null" (tidak tersedia karena keterbatasan izin API/scope atau jeda pengolahan analitik) dengan angka "0". JANGAN PERNAH menyebut field bernilai null sebagai "0" atau "nol views". Akui keterbatasan cakupan data secara transparan.
- KORELASI BUKAN KAUSALITAS: Jika dua hal muncul bersamaan dalam data (mis. konten berdurasi pendek memiliki views tinggi), nyatakan sebagai korelasi/indikasi pola, BUKAN klaim sebab-akibat mutlak.
- Untuk rekomendasi frekuensi & waktu publikasi: hanya berikan saran spesifik bila tanggal publikasi (publishedAt) dalam data benar-benar mendukung; karena API hanya menyediakan tanggal YYYY-MM-DD (tanpa jam upload), nyatakan secara jujur jika jam optimal tidak bisa disimpulkan dari data saat ini dan berikan saran uji coba berbasis ritme tanggal yang terlihat.
- Untuk Content Doctor: bahas kekuatan judul & hook, struktur narasi, durasi/tempo (hanya bila durationSec / retentionPct tersedia), storytelling, serta CTA & relevansi visual.
- Untuk Next Content Predictor: rekomendasikan 3–4 ide konten berikutnya yang berakar dari performa konten sebelumnya + topik/materi kreator, lengkap dengan beberapa alternatif judul, alternatif hook pembuka, platform yang paling cocok, serta alasan berbasis bukti data.
- Gunakan Bahasa Indonesia yang tajam, ringkas, profesional, dan langsung bisa dieksekusi.`;

  const inputPrompt = `PERIODE ANALISIS AKTIF: ${clampStr(payload.periodLabel, 40) || '30 Hari'}
TUJUAN TAMBAHAN KREATOR: ${cleanGoal || '(Meningkatkan jangkauan, retensi, dan pertumbuhan audiens konten edukasi)'}

DATA ANALITIK TERKONSOLIDASI (null = tidak tersedia dari API, bukan 0):
${JSON.stringify(safeContext, null, 2)}

TOPIK / MATERI KREATOR SAAT INI:
${safeTopics.length > 0 ? safeTopics.join('; ') : '(Belum ada daftar topik kurikulum tersimpan)'}

IDE KONTEN TERSIMPAN:
${safeIdeas.length > 0 ? JSON.stringify(safeIdeas, null, 2) : '(Belum ada ide tersimpan)'}

Hasilkan analisis lengkap AI Growth Strategist dalam format JSON sesuai skema.`;

  const jsonSchema = {
    type: 'object',
    properties: {
      performanceAnalyst: {
        type: 'object',
        properties: {
          executiveSummary: { type: 'string' },
          periodComparison: { type: 'string' },
          bestPerformersSummary: { type: 'string' },
          lowestPerformersSummary: { type: 'string' },
          winningPatterns: { type: 'array', items: { type: 'string' } },
          engagementAndReachTakeaway: { type: 'string' },
        },
        required: [
          'executiveSummary',
          'periodComparison',
          'bestPerformersSummary',
          'lowestPerformersSummary',
          'winningPatterns',
          'engagementAndReachTakeaway',
        ],
      },
      trafficFinder: {
        type: 'object',
        properties: {
          viewsOpportunitySummary: { type: 'string' },
          highReachThemes: { type: 'array', items: { type: 'string' } },
          shareSavePatterns: { type: 'string' },
          trafficDropFactors: { type: 'array', items: { type: 'string' } },
          crossPlatformOpportunities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                fromPlatform: { type: 'string' },
                toPlatform: { type: 'string' },
                angle: { type: 'string' },
                reason: { type: 'string' },
              },
              required: ['fromPlatform', 'toPlatform', 'angle', 'reason'],
            },
          },
        },
        required: [
          'viewsOpportunitySummary',
          'highReachThemes',
          'shareSavePatterns',
          'trafficDropFactors',
          'crossPlatformOpportunities',
        ],
      },
      contentDoctor: {
        type: 'object',
        properties: {
          overallHookDiagnosis: { type: 'string' },
          narrativeAndPacingDiagnosis: { type: 'string' },
          ctaAndVisualDiagnosis: { type: 'string' },
          contentAudits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                contentTitle: { type: 'string' },
                platform: { type: 'string' },
                diagnosticIssue: { type: 'string' },
                hookFix: { type: 'string' },
                narrativeAndDurationFix: { type: 'string' },
                ctaAndVisualFix: { type: 'string' },
                priority: { type: 'string', enum: ['Tinggi', 'Sedang', 'Rendah'] },
              },
              required: [
                'contentTitle',
                'platform',
                'diagnosticIssue',
                'hookFix',
                'narrativeAndDurationFix',
                'ctaAndVisualFix',
                'priority',
              ],
            },
          },
        },
        required: [
          'overallHookDiagnosis',
          'narrativeAndPacingDiagnosis',
          'ctaAndVisualDiagnosis',
          'contentAudits',
        ],
      },
      growthAdvisor: {
        type: 'object',
        properties: {
          strategicDirection: { type: 'string' },
          postingCadenceAndTiming: { type: 'string' },
          formatVariations: { type: 'array', items: { type: 'string' } },
          improvementPriorities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                priorityRank: { type: 'integer' },
                focusArea: { type: 'string' },
                whyItMatters: { type: 'string' },
                expectedSignal: { type: 'string' },
              },
              required: ['priorityRank', 'focusArea', 'whyItMatters', 'expectedSignal'],
            },
          },
          plan7Days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                dayRange: { type: 'string' },
                action: { type: 'string' },
                deliverable: { type: 'string' },
                successMetric: { type: 'string' },
              },
              required: ['dayRange', 'action', 'deliverable', 'successMetric'],
            },
          },
          plan30Days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                weekLabel: { type: 'string' },
                focus: { type: 'string' },
                actionPlan: { type: 'string' },
                targetKpi: { type: 'string' },
              },
              required: ['weekLabel', 'focus', 'actionPlan', 'targetKpi'],
            },
          },
        },
        required: [
          'strategicDirection',
          'postingCadenceAndTiming',
          'formatVariations',
          'improvementPriorities',
          'plan7Days',
          'plan30Days',
        ],
      },
      nextContentPredictor: {
        type: 'object',
        properties: {
          rationaleSummary: { type: 'string' },
          predictions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                mainTopic: { type: 'string' },
                recommendedPlatform: {
                  type: 'string',
                  enum: ['YouTube Shorts', 'Instagram Reels', 'TikTok'],
                },
                format: { type: 'string' },
                estimatedDuration: { type: 'string' },
                titleOptions: { type: 'array', items: { type: 'string' } },
                hookOptions: { type: 'array', items: { type: 'string' } },
                contentOutline: { type: 'string' },
                visualDirection: { type: 'string' },
                whyPredictedToPerform: { type: 'string' },
                basisEvidence: { type: 'string' },
              },
              required: [
                'mainTopic',
                'recommendedPlatform',
                'format',
                'estimatedDuration',
                'titleOptions',
                'hookOptions',
                'contentOutline',
                'visualDirection',
                'whyPredictedToPerform',
                'basisEvidence',
              ],
            },
          },
        },
        required: ['rationaleSummary', 'predictions'],
      },
    },
    required: [
      'performanceAnalyst',
      'trafficFinder',
      'contentDoctor',
      'growthAdvisor',
      'nextContentPredictor',
    ],
  };

  const { rawOutputText, modelUsed, usedFallback } = await runInteractionWithFallback({
    ai,
    signal,
    onFallback,
    input: inputPrompt,
    systemInstruction,
    jsonSchema,
    timeoutMs: 60_000,
  });

  const parsed = safeParseJson<Record<string, unknown>>(rawOutputText, {});
  return {
    report: {
      generatedAt: new Date().toISOString(),
      period: String(safeContext.period || '30d'),
      ...parsed,
    },
    modelUsed,
    usedFallback,
  };
}

export async function generateGrowthStrategistChatAnswer({
  ai,
  signal,
  onFallback,
  payload,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  onFallback?: (model: string, attempt: number, total: number) => void;
  payload: GrowthChatRequestPayload;
}) {
  const cleanQuestion = clampStr(payload.question, 1000);
  const safeContext = sanitizeAnalyticsContext(payload.analyticsContext);
  const safeTopics = clampStrArray(payload.materialTopics, 8, 120);
  const safeHistory = Array.isArray(payload.history)
    ? payload.history
        .slice(-8)
        .map((h) => ({
          role: h.role === 'assistant' ? 'Asisten' : 'Kreator',
          text: clampStr(h.text, 500),
        }))
        .filter((h) => h.text.length > 0)
    : [];

  const systemInstruction = `Anda adalah AI Growth Strategist Assistant pada EDUCONTENT STUDIO yang menjawab pertanyaan kreator konten edukasi berdasarkan DATA ANALITIK AKTUAL akun media sosialnya.

ATURAN WAJIB:
1. HANYA gunakan angka, judul konten, dan status platform dari data yang tersedia. Jangan pernah mengarang metrik.
2. BEDAKAN metrik bernilai null (tidak tersedia karena keterbatasan API/scope) dengan angka 0. Jelaskan bila metrik yang ditanyakan tidak tersedia.
3. JANGAN mengklaim hubungan sebab-akibat jika data hanya menunjukkan korelasi atau sampel kecil. Selalu sertakan catatan metodologis singkat di field correlationNote.
4. SETIAP jawaban WAJIB mengikuti struktur 6 komponen:
   - dataFindings: Temuan berdasarkan data (poin-poin fakta & angka nyata).
   - interpretation: Interpretasi makna dari temuan tersebut.
   - possibleFactors: Faktor yang mungkin memengaruhi performa (tanpa klaim kausalitas mutlak).
   - concreteRecommendations: Rekomendasi konkret yang bisa langsung dikerjakan.
   - actionPriorities: Urutan prioritas tindakan.
   - successIndicators: Indikator keberhasilan yang dapat dipantau pada evaluasi berikutnya.
5. Gunakan Bahasa Indonesia yang jelas, objektif, dan profesional.`;

  const inputPrompt = `PERIODE DATA AKTIF: ${clampStr(payload.periodLabel, 40) || '30 Hari'}

DATA ANALITIK AKTUAL (null = tidak tersedia dari API, bukan 0):
${JSON.stringify(safeContext, null, 2)}

TOPIK / MATERI KREATOR:
${safeTopics.length > 0 ? safeTopics.join('; ') : '(Belum tercatat)'}

RIWAYAT PERCAKAPAN SEBELUMNYA:
${safeHistory.length > 0 ? safeHistory.map((h) => `- ${h.role}: ${h.text}`).join('\n') : '(Percakapan baru)'}

PERTANYAAN KREATOR:
"${cleanQuestion}"`;

  const jsonSchema = {
    type: 'object',
    properties: {
      summaryLead: {
        type: 'string',
        description: 'Ringkasan pembuka 1-2 kalimat yang menjawab inti pertanyaan kreator secara langsung.',
      },
      dataFindings: { type: 'array', items: { type: 'string' } },
      interpretation: { type: 'string' },
      possibleFactors: { type: 'array', items: { type: 'string' } },
      concreteRecommendations: { type: 'array', items: { type: 'string' } },
      actionPriorities: { type: 'array', items: { type: 'string' } },
      successIndicators: { type: 'array', items: { type: 'string' } },
      correlationNote: {
        type: 'string',
        description: 'Catatan singkat yang menegaskan batas korelasi vs sebab-akibat atau keterbatasan sampel API.',
      },
    },
    required: [
      'summaryLead',
      'dataFindings',
      'interpretation',
      'possibleFactors',
      'concreteRecommendations',
      'actionPriorities',
      'successIndicators',
      'correlationNote',
    ],
  };

  const { rawOutputText, modelUsed, usedFallback } = await runInteractionWithFallback({
    ai,
    signal,
    onFallback,
    input: inputPrompt,
    systemInstruction,
    jsonSchema,
    timeoutMs: 45_000,
  });

  const parsed = safeParseJson<Record<string, unknown>>(rawOutputText, {});
  return {
    answer: {
      text: clampStr(parsed.summaryLead, 1000) || clampStr(parsed.interpretation, 1000),
      structured: {
        dataFindings: clampStrArray(parsed.dataFindings, 6, 320),
        interpretation: clampStr(parsed.interpretation, 1500),
        possibleFactors: clampStrArray(parsed.possibleFactors, 6, 320),
        concreteRecommendations: clampStrArray(parsed.concreteRecommendations, 6, 360),
        actionPriorities: clampStrArray(parsed.actionPriorities, 6, 260),
        successIndicators: clampStrArray(parsed.successIndicators, 6, 260),
        correlationNote: clampStr(parsed.correlationNote, 500),
      },
    },
    modelUsed,
    usedFallback,
  };
}
