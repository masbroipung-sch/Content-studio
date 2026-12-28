import type { GoogleGenAI } from '@google/genai';
import { extractHttpStatus } from './geminiResilience.ts';

export type CuriosityIdeationMode =
  | 'brainstorming'
  | 'by_pillar'
  | 'viral_potential'
  | 'topic_development'
  | 'content_calendar'
  | 'anti_repetition';

export type CuriosityPillarId =
  | 'pilar-a'
  | 'pilar-b'
  | 'pilar-c'
  | 'pilar-d'
  | 'pilar-e';

export interface CuriosityIdeationPayload {
  mode: CuriosityIdeationMode;
  pillarId?: CuriosityPillarId;
  topicFocus?: string;
  targetAudience?: string;
  visualStyle?: string;
  contentFormat?: string;
  count?: number;
  calendarHorizon?: string;
  existingTopics?: string[];
  model?: string;
}

const PILLAR_METADATA: Record<
  CuriosityPillarId,
  { code: string; title: string; focus: string }
> = {
  'pilar-a': {
    code: 'PILAR A',
    title: 'Tubuh Manusia & Pengalaman Fisik',
    focus: 'Sensasi tubuh sehari-hari, otak, mimpi, indera, hingga hal sepele yang sering dialami manusia.',
  },
  'pilar-b': {
    code: 'PILAR B',
    title: 'Sains Sehari-hari & Benda Sekitar',
    focus: 'Desain tersembunyi benda harian, fisika di rumah, fenomena dapur, alam sekitar, dan teknologi.',
  },
  'pilar-c': {
    code: 'PILAR C',
    title: 'Hewan, Tumbuhan & Fakta Unik',
    focus: 'Perilaku hewan di sekitar rumah, kemampuan super fauna, serangga, hingga keunikan tumbuhan.',
  },
  'pilar-d': {
    code: 'PILAR D',
    title: 'Psikologi, Kebiasaan & Sosial',
    focus: 'Pengalaman sepele sehari-hari, trik pikiran, emosi, kebiasaan manusia, dan fenomena sosial.',
  },
  'pilar-e': {
    code: 'PILAR E',
    title: 'Bumi, Cuaca, Sejarah & Kosmos',
    focus: 'Cuaca sekitar kita, keajaiban bumi, luar angkasa, serta asal-usul benda dan sejarah unik.',
  },
};

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeParseJson<T extends Record<string, unknown>>(
  rawText: string | undefined,
  fallback: T,
): T {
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

function sanitizePillarId(raw: unknown, fallback: CuriosityPillarId = 'pilar-a'): CuriosityPillarId {
  if (
    raw === 'pilar-a' ||
    raw === 'pilar-b' ||
    raw === 'pilar-c' ||
    raw === 'pilar-d' ||
    raw === 'pilar-e'
  ) {
    return raw;
  }
  const str = String(raw || '').toLowerCase();
  if (str.includes('tubuh') || str.includes('pilar a')) return 'pilar-a';
  if (str.includes('sains') || str.includes('pilar b')) return 'pilar-b';
  if (str.includes('unik') || str.includes('aneh') || str.includes('pilar c')) return 'pilar-c';
  if (str.includes('psikologi') || str.includes('perilaku') || str.includes('pilar d')) return 'pilar-d';
  if (str.includes('bumi') || str.includes('alam semesta') || str.includes('pilar e')) return 'pilar-e';
  return fallback;
}

const CURIOSITY_SYSTEM_INSTRUCTION = `Anda adalah Content Ideation Assistant untuk konten edukasi berbasis pengetahuan menarik (Curiosity & Fun Facts) dalam Bahasa Indonesia yang fleksibel untuk berbagai platform & durasi (video pendek seperti Shorts/Reels/TikTok maupun video YouTube berdurasi panjang).

PRINSIP UTAMA:
1. Buat setiap ide membuat penonton berpikir: "Sebentar, memangnya kenapa bisa begitu?"
2. Ini murni tahap IDEASI dan PERENCANAAN KONTEN. JANGAN membuat naskah voice-over lengkap, prompt gambar AI panjang, atau mengklaim nama channel/brand tertentu secara permanen.
3. JANGAN mengarang fakta atau membuat klaim sensasional palsu. Bedakan dengan jelas antara fakta ilmiah teruji, teori/hipotesis ilmiah yang masih diteliti, dan mitos populer. Jika topik memiliki aspek yang masih berupa hipotesis atau perlu verifikasi lanjut, tulis catatan jujur di "accuracyNote".
4. Topik yang diberikan pengguna bisa berupa tema materi umum (mis. "Cara Kerja Memori & Lupa" atau "Misteri Laut Dalam"). Eksplorasi sudut pandang segar yang dekat dengan keseharian menjadi judul-judul menarik yang memancing rasa penasaran, bukan judul kaku buku pelajaran.
5. Sesuaikan potensi visual dengan gaya penyajian & format yang dipilih kreator (ilustrasi kartun 2D, diagram metafora, demo sederhana, atau visual naratif yang jelas dan mudah diproduksi).
6. Dilarang mengulang fakta yang sama dengan ide pada daftar riwayat pengguna hanya dengan mengganti susunan kata.`;

const CURIOSITY_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    modeSummary: {
      type: 'string',
      description:
        'Ringkasan singkat strategi ideasi sesuai mode yang dipilih pengguna (tanpa mengklaim pasti viral).',
    },
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Judul konten singkat, menarik, dan memancing rasa penasaran (3–9 kata, tidak kaku/akademis).',
          },
          pillarId: {
            type: 'string',
            enum: ['pilar-a', 'pilar-b', 'pilar-c', 'pilar-d', 'pilar-e'],
          },
          pillarLabel: {
            type: 'string',
            description: 'Contoh: PILAR A – Tubuh Manusia',
          },
          mainQuestion: {
            type: 'string',
            description: 'Satu pertanyaan utama yang akan dijawab dalam konten ini.',
          },
          storyAngle: {
            type: 'string',
            description: 'Sudut cerita unik / pendekatan segar terhadap fenomena yang familiar.',
          },
          answerSummary: {
            type: 'string',
            description: 'Ringkasan jawaban inti yang akurat secara ilmiah dan mudah dipahami.',
          },
          visualPotential: {
            type: 'string',
            description: 'Gambaran visual / adegan yang mendukung penyampaian materi (ilustrasi, karakter ekspresif, metafora visual, demo, atau teks layar) sesuai format pilihan.',
          },
          hook: {
            type: 'string',
            description: 'Kalimat pembuka yang tajam memicu rasa penasaran sejak detik pertama (bukan salam klise).',
          },
          accuracyNote: {
            type: 'string',
            description: 'Status akurasi (mis. Fakta ilmiah terkonfirmasi / Hipotesis ilmiah yang masih diteliti / Perlu pemeriksaan fakta pada bagian tertentu).',
          },
          storytellingBeats: {
            type: 'object',
            properties: {
              hook0to3s: { type: 'string' },
              curiosityBuildUp3to10s: { type: 'string' },
              explanation10to30s: { type: 'string' },
              payoff30to45s: { type: 'string' },
            },
            required: [
              'hook0to3s',
              'curiosityBuildUp3to10s',
              'explanation10to30s',
              'payoff30to45s',
            ],
          },
          calendarSlot: {
            type: 'string',
            description: 'Slot hari/minggu publikasi (wajib diisi pada Mode Content Calendar, misalnya Hari 1 · Senin).',
          },
          uniquenessNote: {
            type: 'string',
            description: 'Alasan keunikan sudut pandang dibandingkan riwayat konten yang sudah ada.',
          },
        },
        required: [
          'title',
          'pillarId',
          'pillarLabel',
          'mainQuestion',
          'storyAngle',
          'answerSummary',
          'visualPotential',
          'hook',
          'accuracyNote',
          'storytellingBeats',
        ],
      },
    },
  },
  required: ['modeSummary', 'ideas'],
};

async function runCuriosityInteraction({
  ai,
  signal,
  preferredModel,
  onFallback,
  input,
  timeoutMs = 50_000,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  preferredModel?: string;
  onFallback?: (model: string, attempt: number, total: number) => void;
  input: string;
  timeoutMs?: number;
}): Promise<{ rawOutputText: string; modelUsed: string; usedFallback: boolean }> {
  const candidates =
    preferredModel === 'gemini-helium'
      ? ['gemini-helium', 'gemini-4-hydrogen']
      : ['gemini-4-hydrogen', 'gemini-helium'];

  let rawOutputText = '';
  let modelUsed = candidates[0];
  let usedFallback = false;
  let lastErr: unknown = null;

  for (let idx = 0; idx < candidates.length; idx++) {
    const candidate = candidates[idx];
    if (idx > 0) {
      usedFallback = true;
      onFallback?.(candidate, idx + 1, candidates.length);
    }

    try {
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      const combinedSignal = AbortSignal.any
        ? AbortSignal.any([signal, timeoutSignal])
        : timeoutSignal;

      const interactionPromise = ai.interactions.create({
        model: candidate,
        input,
        system_instruction: CURIOSITY_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CURIOSITY_OUTPUT_SCHEMA,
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
      if (!retryable || idx === candidates.length - 1) {
        throw candidateErr;
      }
    }
  }

  if (lastErr && !rawOutputText) {
    throw lastErr;
  }

  return { rawOutputText, modelUsed, usedFallback };
}

export async function generateCuriosityIdeation({
  ai,
  signal,
  onFallback,
  payload,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  onFallback?: (model: string, attempt: number, total: number) => void;
  payload: CuriosityIdeationPayload;
}) {
  const mode = payload.mode || 'brainstorming';
  const pillarId = sanitizePillarId(payload.pillarId, 'pilar-a');
  const pillarInfo = PILLAR_METADATA[pillarId];
  const topicFocus = clampStr(payload.topicFocus, 300);
  const audience = clampStr(payload.targetAudience, 160) || 'Penonton umum Indonesia yang suka fakta menarik & rasa penasaran';
  const visualStyle = clampStr(payload.visualStyle, 160) || 'Visual edukatif / ilustrasi kartun 2D fleksibel (sesuai format pilihan)';
  const contentFormat = clampStr(payload.contentFormat, 120) || 'Konten umum fleksibel (Video Pendek Shorts/Reels/TikTok maupun YouTube Panjang)';
  const requestedCount =
    mode === 'topic_development'
      ? 1
      : Math.min(Math.max(Math.round(Number(payload.count) || 5), 1), 10);
  const calendarHorizon = clampStr(payload.calendarHorizon, 60) || 'Mingguan (7 Hari)';

  const existingTopics = Array.isArray(payload.existingTopics)
    ? payload.existingTopics
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 180))
        .slice(0, 70)
    : [];

  const pillarListText = Object.entries(PILLAR_METADATA)
    .map(([id, meta]) => `- ${id} (${meta.code} – ${meta.title}): ${meta.focus}`)
    .join('\n');

  let modeDirective = '';
  if (mode === 'brainstorming') {
    modeDirective = `MODE 1 – BRAINSTORMING:
- Hasilkan TEPAT ${requestedCount} ide konten baru dari lima pilar di bawah (tidak harus memaksakan kelima pilar muncul sekaligus bila jumlah ide < 5, tapi pastikan variasinya beragam dan tidak monoton).
- Hindari mengulang topik pada daftar riwayat konten yang sudah ada.${topicFocus ? `\n- Perhatikan konteks tambahan dari pengguna: "${topicFocus}".` : ''}`;
  } else if (mode === 'by_pillar') {
    modeDirective = `MODE 2 – IDE BERDASARKAN PILAR:
- Hasilkan TEPAT ${requestedCount} ide KHUSUS untuk ${pillarInfo.code} – ${pillarInfo.title} (pillarId wajib "${pillarId}").
- Jangan mencampur dengan pilar lain.${topicFocus ? `\n- Fokus sub-tema tambahan dari pengguna: "${topicFocus}".` : ''}`;
  } else if (mode === 'viral_potential') {
    modeDirective = `MODE 3 – IDE VIRAL POTENTIAL:
- Hasilkan TEPAT ${requestedCount} ide dengan hook 0–3 detik paling tajam, unsur kejutan tinggi, sangat dekat dengan keseharian, dan alur retensi kuat agar penonton betah sampai payoff.
- PENTING: Jangan pernah menjanjikan atau mengklaim bahwa sebuah ide pasti viral; jelaskan alasan mekanisme rasa penasarannya secara objektif.${topicFocus ? `\n- Konteks atau tema dari pengguna: "${topicFocus}".` : ''}`;
  } else if (mode === 'topic_development') {
    modeDirective = `MODE 4 – PENGEMBANGAN TOPIK:
- Pengguna memberikan topik materi umum: "${topicFocus || 'Cara Kerja Memori & Lupa'}".
- WAJIB kembangkan HANYA dari topik tersebut menjadi TEPAT 1 konsep cerita detail & usulan judul menarik TANPA mengalihkan ke topik lain.
- Uraikan secara mendalam pola storytelling 4 tahap di "storytellingBeats" (sesuaikan kedalaman dan ritmenya dengan format "${contentFormat}"):
  1. hook0to3s (Tahap Hook Pembuka): kalimat & visual pembuka memancing penasaran
  2. curiosityBuildUp3to10s (Tahap Bangun Penasaran): ilustrasi / pertanyaan lanjutan / situasi tak biasa
  3. explanation10to30s (Tahap Penjelasan Inti): penjelasan penyebab/fakta inti yang sederhana & akurat
  4. payoff30to45s (Tahap Payoff & Kesimpulan): jawaban memuaskan sesuai pertanyaan awal.
- Tetap sebagai konsep ideasi & rencana adegan (JANGAN menulis naskah voice-over panjang lengkap).`;
  } else if (mode === 'content_calendar') {
    modeDirective = `MODE 5 – CONTENT CALENDAR (${calendarHorizon}):
- Susun TEPAT ${requestedCount} slot jadwal publikasi berurutan (isi field "calendarSlot", misalnya "Hari 1 · Senin", "Hari 2 · Selasa", dst. atau "Slot 1 – Senin" dst.).
- Rotasikan 5 pilar secara seimbang agar jadwal tidak monoton.
- Pastikan tidak duplikat dengan riwayat konten yang sudah ada.${topicFocus ? `\n- Catatan fokus kalender dari pengguna: "${topicFocus}".` : ''}`;
  } else {
    modeDirective = `MODE 6 – ANTI-REPETITION:
- Tugas Anda membandingkan daftar riwayat ide/topik yang sudah dimiliki pengguna${topicFocus ? ` serta usulan topik baru "${topicFocus}"` : ''}, lalu menghasilkan TEPAT ${requestedCount} ide BARU yang benar-benar berbeda fakta intinya (bukan sekadar mengganti kata dari topik yang sudah ada).
- Pada setiap ide, WAJIB isi field "uniquenessNote" yang menjelaskan secara konkret bagaimana topik & sudut fakta ini berbeda dari daftar konten yang sudah pernah dibuat.`;
  }

  const prompt = `Laksanakan permintaan ideasi konten Curiosity & Fun Facts:

${modeDirective}

DAFTAR 5 PILAR KONTEN UTAMA:
${pillarListText}

PREFERENSI PENGGUNA (Fleksibel sesuai pilihan kreator):
- Format & Platform Konten: ${contentFormat}
- Target Penonton: ${audience}
- Gaya Visual / Penyajian: ${visualStyle}

${
  existingTopics.length > 0
    ? `DAFTAR TOPIK / RIWAYAT KONTEN YANG SUDAH ADA (WAJIB DIHINDARI DUPLIKASINYA, KECUALI JIKA MODE 4 MEMINTA PENGEMBANGAN TOPIK SPESIFIK TERSEBUT):
${existingTopics.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
    : 'Belum ada riwayat konten sebelumnya.'
}

INGAT:
- Utamakan satu pertanyaan utama per konten yang dekat dengan keseharian, sudut cerita tidak biasa, akurasi fakta terjaga, dan penyajian visual yang selaras dengan format pilihan (${contentFormat}).`;

  const { rawOutputText, modelUsed, usedFallback } = await runCuriosityInteraction({
    ai,
    signal,
    preferredModel: payload.model,
    onFallback,
    input: prompt,
  });

  const parsed = safeParseJson<{ modeSummary?: string; ideas?: Record<string, unknown>[] }>(
    rawOutputText,
    { modeSummary: '', ideas: [] },
  );

  const normalizedIdeas = (Array.isArray(parsed.ideas) ? parsed.ideas : [])
    .slice(0, 10)
    .map((raw) => {
      const pId = sanitizePillarId(raw.pillarId, mode === 'by_pillar' ? pillarId : 'pilar-a');
      const pMeta = PILLAR_METADATA[pId];
      const beatsRaw =
        raw.storytellingBeats && typeof raw.storytellingBeats === 'object'
          ? (raw.storytellingBeats as Record<string, unknown>)
          : {};
      return {
        title: clampStr(raw.title, 140) || 'Fakta Menarik Baru',
        pillarId: pId,
        pillarLabel: clampStr(raw.pillarLabel, 80) || `${pMeta.code} – ${pMeta.title}`,
        mainQuestion: clampStr(raw.mainQuestion, 240),
        storyAngle: clampStr(raw.storyAngle, 350),
        answerSummary: clampStr(raw.answerSummary, 600),
        visualPotential: clampStr(raw.visualPotential, 500),
        hook: clampStr(raw.hook, 240),
        accuracyNote:
          clampStr(raw.accuracyNote, 300) ||
          'Fakta ilmiah populer — disarankan memeriksa ulang detail angka bila ingin menampilkan data spesifik.',
        storytellingBeats: {
          hook0to3s: clampStr(beatsRaw.hook0to3s, 300),
          curiosityBuildUp3to10s: clampStr(beatsRaw.curiosityBuildUp3to10s, 350),
          explanation10to30s: clampStr(beatsRaw.explanation10to30s, 450),
          payoff30to45s: clampStr(beatsRaw.payoff30to45s, 350),
        },
        calendarSlot: clampStr(raw.calendarSlot, 80) || undefined,
        uniquenessNote: clampStr(raw.uniquenessNote, 300) || undefined,
      };
    });

  return {
    mode,
    modeSummary:
      clampStr(parsed.modeSummary, 600) ||
      'Ide konten disusun dengan fokus rasa penasaran, akurasi fakta, dan fleksibilitas format konten edukasi.',
    ideas: normalizedIdeas,
    modelUsed,
    usedFallback,
  };
}
