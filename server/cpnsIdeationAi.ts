import type { GoogleGenAI } from '@google/genai';
import { extractHttpStatus } from './geminiResilience.ts';

export type CpnsIdeationMode =
  | 'brainstorming'
  | 'by_pillar'
  | 'format_focused'
  | 'topic_development'
  | 'content_calendar'
  | 'anti_repetition';

export type CpnsPillarId =
  | 'pilar-1'
  | 'pilar-2'
  | 'pilar-3'
  | 'pilar-4'
  | 'pilar-5'
  | 'pilar-6';

export type CpnsVideoFormatId =
  | 'auto'
  | 'format-a'
  | 'format-b'
  | 'format-c'
  | 'format-d';

export interface CpnsIdeationPayload {
  mode: CpnsIdeationMode;
  pillarId?: CpnsPillarId;
  formatId?: CpnsVideoFormatId;
  topicFocus?: string;
  targetAudience?: string;
  visualStyle?: string;
  contentFormat?: string;
  count?: number;
  calendarHorizon?: string;
  existingTopics?: string[];
  mixProgressSummary?: string;
  analyticsPerformanceHint?: string;
  model?: string;
}

const PILLAR_METADATA: Record<
  CpnsPillarId,
  { code: string; title: string; mixPercent: number; focus: string }
> = {
  'pilar-1': {
    code: 'PILAR 1',
    title: 'TIU: Tes Intelegensia Umum',
    mixPercent: 30,
    focus:
      'Kemampuan verbal (analogi, sinonim, antonim, silogisme, analisis), numerik (deret angka, aritmetika, perbandingan, persentase, soal cerita), figural (pola gambar, rotasi, pencerminan, hubungan gambar), serta penalaran logis & analitis.',
  },
  'pilar-2': {
    code: 'PILAR 2',
    title: 'TWK: Tes Wawasan Kebangsaan',
    mixPercent: 20,
    focus:
      'Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika, nasionalisme & bela negara, sejarah perjuangan bangsa, serta tata negara & konstitusi.',
  },
  'pilar-3': {
    code: 'PILAR 3',
    title: 'TKP: Tes Karakteristik Pribadi',
    mixPercent: 20,
    focus:
      'Pelayanan publik, jejaring kerja, sosial budaya, TIK, profesionalisme, integritas, pengambilan keputusan, serta kerja sama & adaptasi.',
  },
  'pilar-4': {
    code: 'PILAR 4',
    title: 'Trik & Strategi Mengerjakan Soal',
    mixPercent: 15,
    focus:
      'Teknik membaca soal, manajemen waktu, mengenali pola pertanyaan, menghindari jebakan soal, strategi eliminasi pilihan jawaban, soal sulit, dan urutan pengerjaan.',
  },
  'pilar-5': {
    code: 'PILAR 5',
    title: 'Persiapan Menghadapi CPNS',
    mixPercent: 10,
    focus:
      'Jadwal belajar CPNS, persiapan pemula, latihan soal mandiri, evaluasi hasil latihan, simulasi CAT, konsistensi belajar, serta persiapan mental & manajemen stres.',
  },
  'pilar-6': {
    code: 'PILAR 6',
    title: 'Informasi & Wawasan ASN',
    mixPercent: 5,
    focus:
      'Pengertian & kedudukan ASN, perbedaan PNS dan PPPK, hak & kewajiban ASN, etika & kode perilaku, tugas & fungsi ASN, tahapan seleksi CPNS, serta istilah administrasi kepegawaian.',
  },
};

const FORMAT_METADATA: Record<Exclude<CpnsVideoFormatId, 'auto'>, string> = {
  'format-a':
    'Format A – Tes Kemampuan (25–40 detik): Hook tantangan -> Tampilkan soal singkat -> Jeda berpikir 3–5 detik -> Jawaban & pembahasan singkat -> Ending',
  'format-b':
    'Format B – Trik Cepat (25–45 detik): Hook masalah -> Cara biasa vs trik cepat -> Contoh singkat -> Kesimpulan',
  'format-c':
    'Format C – Jangan Sampai Terjebak (30–45 detik): Hook peringatan -> Kesalahan umum -> Alasan jebakan -> Cara benar',
  'format-d':
    'Format D – Persiapan Pejuang CPNS (30–50 detik): Hook kondisi pejuang -> Masalah belajar -> Solusi praktis -> Motivasi singkat',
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

function sanitizePillarId(raw: unknown, fallback: CpnsPillarId = 'pilar-1'): CpnsPillarId {
  if (
    raw === 'pilar-1' ||
    raw === 'pilar-2' ||
    raw === 'pilar-3' ||
    raw === 'pilar-4' ||
    raw === 'pilar-5' ||
    raw === 'pilar-6'
  ) {
    return raw;
  }
  const str = String(raw || '').toLowerCase();
  if (str.includes('tiu') || str.includes('pilar 1')) return 'pilar-1';
  if (str.includes('twk') || str.includes('pilar 2')) return 'pilar-2';
  if (str.includes('tkp') || str.includes('pilar 3')) return 'pilar-3';
  if (str.includes('trik') || str.includes('strategi') || str.includes('pilar 4')) return 'pilar-4';
  if (str.includes('persiapan') || str.includes('pilar 5')) return 'pilar-5';
  if (str.includes('asn') || str.includes('wawasan') || str.includes('pilar 6')) return 'pilar-6';
  return fallback;
}

const CPNS_SYSTEM_INSTRUCTION = `Anda adalah Content Strategist untuk konten edukasi persiapan seleksi CPNS & dunia ASN dalam Bahasa Indonesia yang komunikatif, storytelling ringan, ilustrasi kartun 2D, dan ramah ditonton di YouTube Shorts maupun video edukasi reguler.

ATURAN STANDAR STORYTELLING:
- Gunakan alur: Hook (1–3 detik) -> Curiosity -> Content -> Payoff -> Ending.
- Jangan pakai sapaan panjang ("Halo teman-teman...", "Selamat datang...") atau istilah akademis yang terlalu kaku.
- Satu ide fokus pada satu pertanyaan/masalah jelas; hindari CTA wajib di setiap akhir jika tidak natural.

ATURAN AKURASI CPNS & ANTI-HOAKS (WAJIB DIPATUHI):
1. Soal TIU (angka, logika, deret, verbal, figural) WAJIB memiliki pola & jawaban yang benar-benar terverifikasi secara logis/matematis sebelum ditulis.
2. Materi TWK (Pancasila, UUD 1945, NKRI, sejarah) WAJIB sesuai fakta konstitusional & konsensus sejarah Indonesia yang akurat.
3. Materi TKP menjelaskan pertimbangan nilai etis/profesionalitas (pelayanan publik, integritas, kolaborasi) — JANGAN mengajarkan manipulasi jawaban atau sekadar pilih yang terdengar manis.
4. Informasi ASN/seleksi CPNS: bedakan jelas antara latihan soal persiapan vs regulasi/jadwal resmi; DILARANG mengklaim "bocoran soal asli", DILARANG mengarang peraturan baru, dan sarankan verifikasi info resmi BKN/PANRB/SSCASN bila menyangkut aturan formasi/jadwal terkini.
5. Tahap ini adalah IDEASI & PERENCANAAN KONTEN: JANGAN langsung membuat naskah voice-over penuh, dialog siap rekam, atau prompt animasi detail di field ideasi utama.`;

const CPNS_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    modeSummary: {
      type: 'string',
      description:
        'Ringkasan strategi ideasi CPNS & proporsi pilar sesuai konteks yang diminta pengguna.',
    },
    ideas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description:
              'Judul konten singkat, memancing penasaran atau menantang (3–9 kata, komunikatif).',
          },
          pillarId: {
            type: 'string',
            enum: ['pilar-1', 'pilar-2', 'pilar-3', 'pilar-4', 'pilar-5', 'pilar-6'],
          },
          pillarLabel: {
            type: 'string',
            description: 'Contoh: PILAR 1 – TIU: Tes Intelegensia Umum',
          },
          suggestedFormat: {
            type: 'string',
            description:
              'Salah satu dari: Format A – Tes Kemampuan | Format B – Trik Cepat | Format C – Jangan Sampai Terjebak | Format D – Persiapan Pejuang CPNS',
          },
          learningTarget: {
            type: 'string',
            description: 'Target pembelajaran / manfaat konkret bagi penonton pejuang CPNS.',
          },
          hook: {
            type: 'string',
            description:
              'Opening hook 1–3 detik yang tajam, bebas sapaan panjang, langsung masuk tantangan atau jebakan.',
          },
          contentSummary: {
            type: 'string',
            description:
              'Ringkasan isi konten beserta logika pembahasan singkat yang sudah terverifikasi akurat.',
          },
          visualPotential: {
            type: 'string',
            description:
              'Gambaran potensi visual kartun 2D (ekspresi karakter, papan soal, panah pola, perbandingan split-screen, atau teks layar).',
          },
          accuracyNote: {
            type: 'string',
            description:
              'Catatan verifikasi akurasi TIU/TWK/TKP/ASN atau pengingat sumber resmi BKN/PANRB jika relevan.',
          },
          storytellingBeats: {
            type: 'object',
            properties: {
              hook: { type: 'string' },
              curiosity: { type: 'string' },
              content: { type: 'string' },
              payoff: { type: 'string' },
              ending: { type: 'string' },
            },
            required: ['hook', 'curiosity', 'content', 'payoff', 'ending'],
          },
          productionConcept: {
            type: 'object',
            description:
              'Rencana konsep produksi lanjutan (isi hanya jika mode adalah topic_development atau diminta pengembangan konsep).',
            properties: {
              scenesSummary: { type: 'string' },
              onScreenText: { type: 'string' },
              voiceoverOutline: { type: 'string' },
              illustrationNotes: { type: 'string' },
            },
          },
          calendarSlot: {
            type: 'string',
            description:
              'Slot hari/minggu (wajib diisi pada Mode Content Calendar, misalnya Hari 1 · Senin).',
          },
          uniquenessNote: {
            type: 'string',
            description:
              'Penjelasan pembeda soal/sudut pembahasan dibandingkan riwayat konten yang sudah ada.',
          },
        },
        required: [
          'title',
          'pillarId',
          'pillarLabel',
          'suggestedFormat',
          'learningTarget',
          'hook',
          'contentSummary',
          'visualPotential',
          'accuracyNote',
          'storytellingBeats',
        ],
      },
    },
  },
  required: ['modeSummary', 'ideas'],
};

async function runCpnsInteraction({
  ai,
  signal,
  preferredModel,
  onFallback,
  input,
  timeoutMs = 55_000,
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
        system_instruction: CPNS_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CPNS_OUTPUT_SCHEMA,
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

export async function generateCpnsIdeation({
  ai,
  signal,
  onFallback,
  payload,
}: {
  ai: GoogleGenAI;
  signal: AbortSignal;
  onFallback?: (model: string, attempt: number, total: number) => void;
  payload: CpnsIdeationPayload;
}) {
  const mode = payload.mode || 'brainstorming';
  const pillarId = sanitizePillarId(payload.pillarId, 'pilar-1');
  const pillarInfo = PILLAR_METADATA[pillarId];
  const formatId = payload.formatId && payload.formatId !== 'auto' ? payload.formatId : 'auto';
  const topicFocus = clampStr(payload.topicFocus, 300);
  const audience =
    clampStr(payload.targetAudience, 180) ||
    'Pejuang CPNS Indonesia (pemula, fresh graduate, dan pekerja sibuk)';
  const visualStyle =
    clampStr(payload.visualStyle, 180) ||
    'Ilustrasi kartun 2D ekspresif + teks layar jelas & papan pembahasan';
  const contentFormat =
    clampStr(payload.contentFormat, 120) ||
    'YouTube Shorts (25–50 detik) & adaptif konten edukasi';
  const requestedCount =
    mode === 'topic_development'
      ? 1
      : Math.min(Math.max(Math.round(Number(payload.count) || 5), 1), 10);
  const calendarHorizon = clampStr(payload.calendarHorizon, 60) || 'Mingguan (7 Slot)';
  const mixProgressSummary = clampStr(payload.mixProgressSummary, 500);
  const analyticsPerformanceHint = clampStr(payload.analyticsPerformanceHint, 400);

  const existingTopics = Array.isArray(payload.existingTopics)
    ? payload.existingTopics
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 180))
        .slice(0, 70)
    : [];

  const pillarListText = Object.entries(PILLAR_METADATA)
    .map(
      ([id, meta]) =>
        `- ${id} (${meta.code} – ${meta.title} | Target Mix ${meta.mixPercent}%): ${meta.focus}`,
    )
    .join('\n');

  const formatConstraint =
    formatId !== 'auto'
      ? `WAJIB fokus menggunakan ${FORMAT_METADATA[formatId]} pada field "suggestedFormat" & alur ceritanya.`
      : 'Kombinasikan 4 format secara variatif sesuai kecocokan materi (Format A – Tes Kemampuan, Format B – Trik Cepat, Format C – Jangan Sampai Terjebak, Format D – Persiapan Pejuang CPNS).';

  let modeDirective = '';
  if (mode === 'brainstorming') {
    modeDirective = `MODE 1 – BRAINSTORMING SEIMBANG SESUAI CONTENT MIX:
- Hasilkan TEPAT ${requestedCount} ide konten CPNS baru dengan komposisi proporsional mengikuti target mix (TIU 30%, TWK 20%, TKP 20%, Trik 15%, Persiapan 10%, Wawasan ASN 5%).
${mixProgressSummary ? `- Kondisi distribusi produksi kreator saat ini: ${mixProgressSummary} -> prioritaskan pilar yang porsinya masih kurang.\n` : ''}${formatConstraint}
${topicFocus ? `- Fokus tema tambahan pengguna: "${topicFocus}".` : ''}`;
  } else if (mode === 'by_pillar') {
    modeDirective = `MODE 2 – IDE SPESIFIK BERDASARKAN PILAR:
- Hasilkan TEPAT ${requestedCount} ide KHUSUS untuk ${pillarInfo.code} – ${pillarInfo.title} (pillarId WAJIB "${pillarId}").
- Jangan mencampur dengan pilar lain, namun tetap variasikan sub-topik & sudut soalnya.
- ${formatConstraint}
${topicFocus ? `- Fokus sub-materi tambahan pengguna: "${topicFocus}".` : ''}`;
  } else if (mode === 'format_focused') {
    modeDirective = `MODE 3 – IDE BERDASARKAN FORMAT VIDEO (A–D):
- Hasilkan TEPAT ${requestedCount} ide dengan penekanan kuat pada struktur format dan daya tahan hook 1–3 detik.
- ${formatConstraint}
${topicFocus ? `- Tema materi yang diinginkan: "${topicFocus}".` : ''}`;
  } else if (mode === 'topic_development') {
    modeDirective = `MODE 4 – PENGEMBANGAN KONSEP TOPIK:
- Pengguna memilih topik materi umum CPNS: "${topicFocus || 'Deret Angka & Pola Bilangan'}".
- WAJIB kembangkan topik tersebut menjadi TEPAT 1 konsep ideasi terperinci dengan:
  1. Alur 5 tahap lengkap pada "storytellingBeats" (hook, curiosity, content, payoff, ending).
  2. Rencana konsep produksi singkat pada "productionConcept" (scenesSummary, onScreenText, voiceoverOutline berupa garis besar pesan — BUKAN naskah dialog final kata-per-kata, dan illustrationNotes untuk karakter kartun 2D).
- ${formatConstraint}`;
  } else if (mode === 'content_calendar') {
    modeDirective = `MODE 5 – KALENDER KONTEN CPNS (${calendarHorizon}):
- Susun TEPAT ${requestedCount} slot jadwal tayang berurutan (wajib isi "calendarSlot", contoh: "Hari 1 · Senin", "Hari 2 · Selasa").
- Rotasikan 6 pilar mengikuti target mix (TIU paling sering ~30%, TWK & TKP masing-masing ~20%, Trik ~15%, Persiapan ~10%, ASN ~5%) dan variasikan Format A–D agar penonton tidak bosan.
${topicFocus ? `- Fokus tambahan kalender: "${topicFocus}".` : ''}`;
  } else {
    modeDirective = `MODE 6 – ANTI-PENGULANGAN SOAL & SUDUT PEMBAHASAN:
- Analisis daftar riwayat topik/ide CPNS pengguna di bawah${topicFocus ? ` serta usulan topik "${topicFocus}"` : ''}.
- Hasilkan TEPAT ${requestedCount} ide BARU yang soal, kasus, atau sudut penjelasannya benar-benar berbeda dari riwayat (jangan hanya mengganti angka/nama tokoh dari soal lama).
- Pada setiap ide, WAJIB isi "uniquenessNote" yang menjelaskan apa pembedanya dari konten sebelumnya.`;
  }

  const prompt = `Susun strategi & ide konten CPNS berdasarkan instruksi berikut:

${modeDirective}

6 PILAR KONTEN & TARGET CONTENT MIX:
${pillarListText}

4 FORMAT VIDEO RUJUKAN:
- ${FORMAT_METADATA['format-a']}
- ${FORMAT_METADATA['format-b']}
- ${FORMAT_METADATA['format-c']}
- ${FORMAT_METADATA['format-d']}

KONTEKS KREATOR:
- Platform & Durasi Sasaran: ${contentFormat}
- Target Audiens: ${audience}
- Gaya Visual: ${visualStyle}
${analyticsPerformanceHint ? `- Catatan Performa Terakhir: ${analyticsPerformanceHint}\n` : ''}
${
  existingTopics.length > 0
    ? `RIWAYAT KONTEN CPNS YANG SUDAH ADA (HINDARI DUPLIKASI SOAL/SUDUT YANG SAMA):
${existingTopics.map((t, i) => `${i + 1}. ${t}`).join('\n')}`
    : 'Belum ada riwayat konten CPNS sebelumnya.'
}

PENTING:
- Verifikasi ulang logika hitungan/kesimpulan TIU, akurasi konstitusi/sejarah TWK, dan etika jawaban TKP.
- Jangan menulis naskah voice-over panjang di mode selain topic_development (pada topic_development pun cukup outline ringkas di productionConcept).`;

  const { rawOutputText, modelUsed, usedFallback } = await runCpnsInteraction({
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
      const pId = sanitizePillarId(raw.pillarId, mode === 'by_pillar' ? pillarId : 'pilar-1');
      const pMeta = PILLAR_METADATA[pId];
      const beatsRaw =
        raw.storytellingBeats && typeof raw.storytellingBeats === 'object'
          ? (raw.storytellingBeats as Record<string, unknown>)
          : {};
      const prodRaw =
        raw.productionConcept && typeof raw.productionConcept === 'object'
          ? (raw.productionConcept as Record<string, unknown>)
          : null;

      const productionConcept =
        mode === 'topic_development' && prodRaw
          ? {
              scenesSummary: clampStr(prodRaw.scenesSummary, 600),
              onScreenText: clampStr(prodRaw.onScreenText, 400),
              voiceoverOutline: clampStr(prodRaw.voiceoverOutline, 500),
              illustrationNotes: clampStr(prodRaw.illustrationNotes, 500),
            }
          : undefined;

      return {
        title: clampStr(raw.title, 150) || 'Latihan Cerdas Pejuang CPNS',
        pillarId: pId,
        pillarLabel: clampStr(raw.pillarLabel, 100) || `${pMeta.code} – ${pMeta.title}`,
        suggestedFormat:
          clampStr(raw.suggestedFormat, 100) || 'Format A – Tes Kemampuan (25–40 detik)',
        learningTarget: clampStr(raw.learningTarget, 300),
        hook: clampStr(raw.hook, 260),
        contentSummary: clampStr(raw.contentSummary, 700),
        visualPotential: clampStr(raw.visualPotential, 550),
        accuracyNote:
          clampStr(raw.accuracyNote, 320) ||
          'Pembahasan latihan disusun berdasarkan penalaran standar SKD; pastikan rujuk pengumuman resmi BKN/SSCASN untuk aturan instansi terbaru.',
        storytellingBeats: {
          hook: clampStr(beatsRaw.hook, 260),
          curiosity: clampStr(beatsRaw.curiosity, 300),
          content: clampStr(beatsRaw.content, 450),
          payoff: clampStr(beatsRaw.payoff, 300),
          ending: clampStr(beatsRaw.ending, 240),
        },
        ...(productionConcept ? { productionConcept } : {}),
        calendarSlot: clampStr(raw.calendarSlot, 80) || undefined,
        uniquenessNote: clampStr(raw.uniquenessNote, 320) || undefined,
      };
    });

  return {
    mode,
    modeSummary:
      clampStr(parsed.modeSummary, 650) ||
      'Ide konten CPNS disusun mengikuti 6 pilar materi, proporsi Content Mix (30/20/20/15/10/5), alur 5 tahap storytelling, dan standar akurasi SKD.',
    ideas: normalizedIdeas,
    modelUsed,
    usedFallback,
  };
}
