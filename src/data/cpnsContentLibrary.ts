import type { ContentIdea, CurriculumAnalysis, PlannerItem, ScriptProject } from '../types';

export const CPNS_LIBRARY_VERSION = '1.0';

export const CPNS_LIBRARY_IDENTITY = {
  name: 'Strategi Konten CPNS & ASN',
  shortName: 'CPNS & ASN',
  audience: 'Pejuang CPNS, Fresh Graduate, & Pekerja Indonesia yang mempersiapkan seleksi ASN',
  language: 'Bahasa Indonesia komunikatif & ringan',
  visualFocus: 'Ilustrasi Kartun 2D, Teks Layar Tegas, & Storytelling Edukasi Ringan',
  formatFocus: 'YouTube Shorts, TikTok, Reels & Video Pembahasan Edukatif',
  positioning:
    'Library 6 pilar materi CPNS (TIU, TWK, TKP, Trik Soal, Persiapan Belajar, & Wawasan ASN) dengan topik materi umum yang bebas dieksplorasi ke berbagai sudut cerita, soal, dan format konten.',
};

export type CpnsPillarId =
  | 'pilar-1'
  | 'pilar-2'
  | 'pilar-3'
  | 'pilar-4'
  | 'pilar-5'
  | 'pilar-6';

export type CpnsVideoFormatId =
  | 'format-a'
  | 'format-b'
  | 'format-c'
  | 'format-d';

export type CpnsIdeationMode =
  | 'brainstorming'
  | 'by_pillar'
  | 'format_focused'
  | 'topic_development'
  | 'content_calendar'
  | 'anti_repetition';

export interface CpnsSubSection {
  id: string;
  title: string;
  topics: string[];
}

export interface CpnsPillar {
  id: CpnsPillarId;
  code: string;
  shortTitle: string;
  title: string;
  mixPercent: number;
  focus: string;
  characterNote: string;
  accentClass: string;
  badgeClass: string;
  subSections: CpnsSubSection[];
}

export interface CpnsVideoFormat {
  id: CpnsVideoFormatId;
  code: string;
  label: string;
  durationRange: string;
  bestFor: string;
  flow: string[];
  description: string;
}

export interface CpnsResearchSelection {
  pillarId: CpnsPillarId;
  pillarLabel: string;
  subSectionTitle: string;
  topicTitle: string;
  mixPercent: number;
  audience: string;
  visualStyle: string;
  recommendedFormat?: string;
}

export interface CustomCpnsTopic {
  id: string;
  pillarId: CpnsPillarId;
  subSectionTitle?: string;
  topic: string;
  suggestedFormat?: string;
  learningTarget?: string;
  hook?: string;
  contentSummary?: string;
  visualPotential?: string;
  accuracyNote?: string;
  createdAt: string;
}

export interface CpnsTopicHandoff {
  pillarId: CpnsPillarId;
  pillarLabel: string;
  subSectionTitle?: string;
  topicTitle: string;
  suggestedFormat?: string;
  learningTarget?: string;
  hook?: string;
  contentSummary?: string;
  visualPotential?: string;
  targetAudience?: string;
  visualStyle?: string;
  storytellingBeats?: {
    hook: string;
    curiosity: string;
    content: string;
    payoff: string;
    ending: string;
  };
}

export interface CpnsIdeaOutput {
  title: string;
  pillarId: CpnsPillarId;
  pillarLabel: string;
  suggestedFormat: string;
  learningTarget: string;
  hook: string;
  contentSummary: string;
  visualPotential: string;
  accuracyNote: string;
  storytellingBeats: {
    hook: string;
    curiosity: string;
    content: string;
    payoff: string;
    ending: string;
  };
  productionConcept?: {
    scenesSummary: string;
    onScreenText: string;
    voiceoverOutline: string;
    illustrationNotes: string;
  };
  calendarSlot?: string;
  uniquenessNote?: string;
}

export const CPNS_VIDEO_FORMATS: CpnsVideoFormat[] = [
  {
    id: 'format-a',
    code: 'Format A',
    label: 'Tes Kemampuan',
    durationRange: '25–40 detik',
    bestFor: 'TIU, TWK & latihan cepat interaktif',
    flow: [
      'Hook tantangan langsung',
      'Tampilkan soal singkat',
      'Jeda berpikir 3–5 detik',
      'Jawaban & pembahasan singkat',
      'Ending ringkas',
    ],
    description:
      'Mengajak penonton menebak jawaban lebih dulu sebelum pembahasan muncul agar retensi dan komentar meningkat.',
  },
  {
    id: 'format-b',
    code: 'Format B',
    label: 'Trik Cepat',
    durationRange: '25–45 detik',
    bestFor: 'TIU numerik, logika & strategi eliminasi',
    flow: [
      'Hook masalah / cara lama yang lambat',
      'Cara biasa vs trik cepat',
      'Contoh soal singkat',
      'Kesimpulan praktis',
    ],
    description:
      'Menunjukkan perbandingan cara hitung panjang dengan pola pintas logis yang mudah diingat.',
  },
  {
    id: 'format-c',
    code: 'Format C',
    label: 'Jangan Sampai Terjebak',
    durationRange: '30–45 detik',
    bestFor: 'TWK, TKP & soal jebakan SKD',
    flow: [
      'Hook peringatan jebakan',
      'Kesalahan umum peserta',
      'Alasan kenapa itu jebakan',
      'Cara berpikir yang benar',
    ],
    description:
      'Membongkar kekeliruan yang sering membuat peserta kehilangan poin padahal soal terlihat mudah.',
  },
  {
    id: 'format-d',
    code: 'Format D',
    label: 'Persiapan Pejuang CPNS',
    durationRange: '30–50 detik',
    bestFor: 'Persiapan belajar, TKP & wawasan ASN',
    flow: [
      'Hook kondisi nyata pejuang CPNS',
      'Masalah belajar atau adaptasi',
      'Solusi konkret bertahap',
      'Penutup & penguatan singkat',
    ],
    description:
      'Konten reflektif dan aplikatif yang dekat dengan keseharian pejuang CPNS tanpa menggurui.',
  },
];

export const CPNS_PILLARS: CpnsPillar[] = [
  {
    id: 'pilar-1',
    code: 'PILAR 1',
    shortTitle: 'TIU',
    title: 'TIU: Tes Intelegensia Umum',
    mixPercent: 30,
    focus: 'Kemampuan verbal, numerik, figural, serta penalaran logis dan analitis.',
    characterNote: 'Menantang berpikir, soal singkat terukur, alur penyelesaian jelas, dan trik logis.',
    accentClass: 'glass-sky',
    badgeClass: 'bg-sky-600 text-white',
    subSections: [
      {
        id: 'cpns-p1-a',
        title: 'A. Kemampuan Verbal',
        topics: [
          'Analogi Kata & Hubungan Makna',
          'Sinonim & Padanan Kata Baku',
          'Antonim & Lawan Makna',
          'Silogisme & Penarikan Kesimpulan',
          'Penalaran Analitis & Posisi Urutan',
          'Hubungan Sebab Akibat & Kategorisasi Kata',
        ],
      },
      {
        id: 'cpns-p1-b',
        title: 'B. Kemampuan Numerik',
        topics: [
          'Deret Angka & Pola Bilangan Bertingkat',
          'Deret Larik Ganda & Fibonacci',
          'Aritmetika Dasar & Trik Hitung Cepat',
          'Pecahan, Desimal & Persentase Praktis',
          'Perbandingan Senilai & Berbalik Nilai',
          'Soal Cerita Kecepatan, Jarak & Waktu',
          'Soal Cerita Untung, Rugi & Diskon',
          'Soal Cerita Kerja Bersama & Peluang',
        ],
      },
      {
        id: 'cpns-p1-c',
        title: 'C. Kemampuan Figural',
        topics: [
          'Pola Perubahan Gambar Berurutan',
          'Ketidaksamaan Bentuk & Elemen Figural',
          'Rotasi Bangun Datar & Simbol',
          'Pencerminan & Lipatan Visual',
          'Hubungan Analogi Antar Gambar',
        ],
      },
      {
        id: 'cpns-p1-d',
        title: 'D. Penalaran Logis & Analitis',
        topics: [
          'Logika Proposisi & Implikasi (Jika–Maka)',
          'Pernyataan Ekuivalen & Negasi Kalimat',
          'Penalaran Kuantor (Semua–Sebagian)',
          'Analisis Jadwal, Meja & Syarat Logis',
          'Kombinasi Pola Huruf & Angka',
        ],
      },
    ],
  },
  {
    id: 'pilar-2',
    code: 'PILAR 2',
    shortTitle: 'TWK',
    title: 'TWK: Tes Wawasan Kebangsaan',
    mixPercent: 20,
    focus: 'Pengetahuan kebangsaan, konstitusi, sejarah perjuangan, dan nilai-nilai nasional.',
    characterNote: 'Meluruskan konsep yang sering tertukar dengan cerita, ilustrasi peristiwa, dan pembahasan.',
    accentClass: 'glass-violet',
    badgeClass: 'bg-blue-600 text-white',
    subSections: [
      {
        id: 'cpns-p2-a',
        title: 'A. Pancasila & UUD 1945',
        topics: [
          'Pancasila sebagai Dasar & Ideologi Negara',
          'Pengamalan Nilai Sila ke-1 sampai ke-5',
          'Makna Pembukaan UUD 1945 per Alinea',
          'Pasal Kunci & Amandemen UUD 1945',
          'Kedudukan Lembaga Tinggi Negara',
        ],
      },
      {
        id: 'cpns-p2-b',
        title: 'B. NKRI, Bhinneka & Bela Negara',
        topics: [
          'Perbedaan Negara Kesatuan (NKRI) & Negara Federal',
          'Otonomi Daerah & Asas Desentralisasi',
          'Makna Bhinneka Tunggal Ika dalam Keberagaman',
          'Nasionalisme, Patriotisme & Bela Negara',
          'Ancaman Integrasi Bangsa & Ketahanan Nasional',
          'Penggunaan Bahasa Indonesia & Ejaan dalam TWK',
        ],
      },
      {
        id: 'cpns-p2-c',
        title: 'C. Sejarah & Tata Negara',
        topics: [
          'Pergerakan Nasional & Sumpah Pemuda',
          'Sidang BPUPKI, PPKI & Perumusan Pancasila',
          'Detik Proklamasi & Diplomasi Kemerdekaan',
          'Peran Tokoh Pendiri Bangsa',
          'Hierarki Peraturan Perundang-undangan Indonesia',
          'Implementasi Integritas & Anti-Korupsi dalam TWK',
        ],
      },
    ],
  },
  {
    id: 'pilar-3',
    code: 'PILAR 3',
    shortTitle: 'TKP',
    title: 'TKP: Tes Karakteristik Pribadi',
    mixPercent: 20,
    focus: 'Penilaian respons terhadap situasi kerja, dilema pelayanan, dan perilaku profesional.',
    characterNote: 'Berbasis studi kasus nyata dan logika poin nilai tertinggi—tanpa memanipulasi jawaban.',
    accentClass: 'glass-emerald',
    badgeClass: 'bg-emerald-600 text-white',
    subSections: [
      {
        id: 'cpns-p3-a',
        title: 'A. Pelayanan Publik & Sosial Budaya',
        topics: [
          'Orientasi Pelayanan Publik yang Prima & Cepat',
          'Menangani Warga atau Pemohon yang Emosi',
          'Empati & Pelayanan Ramah bagi Kelompok Rentan',
          'Kepekaan Sosial Budaya di Wilayah Beragam',
          'Toleransi & Netralitas dalam Pelayanan',
        ],
      },
      {
        id: 'cpns-p3-b',
        title: 'B. Profesionalisme, Integritas & Keputusan',
        topics: [
          'Integritas & Sikap Tegas Menolak Gratifikasi',
          'Sikap Saat Atasan Memberi Tugas Mendadak',
          'Menyusun Skala Prioritas di Bawah Tenggat Waktu',
          'Tanggung Jawab Saat Terjadi Kesalahan Kerja',
          'Pengambilan Keputusan yang Objektif & Adil',
        ],
      },
      {
        id: 'cpns-p3-c',
        title: 'C. Jejaring Kerja, Adaptasi & TIK',
        topics: [
          'Jejaring Kerja & Kolaborasi Lintas Bagian',
          'Menyikapi Rekan Kerja yang Melakukan Kesalahan',
          'Adaptasi di Lingkungan Kerja & Mutasi Baru',
          'Pemanfaatan TIK & Digitalisasi Pelayanan',
          'Etika Komunikasi Digital & Kerahasiaan Data',
        ],
      },
    ],
  },
  {
    id: 'pilar-4',
    code: 'PILAR 4',
    shortTitle: 'Trik & Strategi',
    title: 'Trik & Strategi Mengerjakan Soal',
    mixPercent: 15,
    focus: 'Teknik membaca soal, manajemen waktu, pola jebakan, dan strategi eliminasi.',
    characterNote: 'Praktis dan bisa langsung dicoba peserta saat simulasi maupun ujian CAT.',
    accentClass: 'glass-cyan',
    badgeClass: 'bg-[#0F7682] text-white',
    subSections: [
      {
        id: 'cpns-p4-a',
        title: 'A. Manajemen Waktu & Urutan Ujian',
        topics: [
          'Pembagian Waktu Efektif 100 Menit Ujian SKD',
          'Mengatur Urutan Pengerjaan TKP, TWK & TIU',
          'Aturan 60 Detik: Kapan Lanjut & Kapan Lewati Soal',
          'Strategi Mengejar Passing Grade & Ranking SKD',
        ],
      },
      {
        id: 'cpns-p4-b',
        title: 'B. Pola Soal & Teknik Eliminasi',
        topics: [
          'Teknik Skimming & Membaca Kata Kunci Soal Panjang',
          'Menghindari Jebakan Kata Negatif (Kecuali / Bukan)',
          'Strategi Eliminasi Pilihan Jawaban Mirip',
          'Trik Estimasi & Angka Ekor untuk Hitungan Cepat',
          'Cara Membedakan Opsi Poin 4 dan Poin 5 di TKP',
        ],
      },
    ],
  },
  {
    id: 'pilar-5',
    code: 'PILAR 5',
    shortTitle: 'Persiapan CPNS',
    title: 'Persiapan Menghadapi CPNS',
    mixPercent: 10,
    focus: 'Kebiasaan belajar, kesiapan pemula, evaluasi latihan, simulasi CAT, dan mental.',
    characterNote: 'Solutif, realistis untuk pemula maupun pekerja sibuk, tidak menggurui.',
    accentClass: 'glass-pink',
    badgeClass: 'bg-sky-700 text-white',
    subSections: [
      {
        id: 'cpns-p5-a',
        title: 'A. Rencana & Kebiasaan Belajar',
        topics: [
          'Peta Belajar CPNS dari Nol untuk Pemula',
          'Jadwal Belajar CPNS bagi Pekerja Sibuk',
          'Mengoptimalkan Waktu Belajar 30 Menit per Hari',
          'Menjaga Konsistensi Belajar Tanpa Burnout',
          'Belajar Berbasis Pemahaman Konsep vs Hafalan',
        ],
      },
      {
        id: 'cpns-p5-b',
        title: 'B. Evaluasi, Simulasi & Mental',
        topics: [
          'Metode Evaluasi Salah Soal & Catatan Kelemahan',
          'Simulasi CAT Mandiri & Adaptasi Antarmuka Ujian',
          'Persiapan Fisik & Dokumen Menjelang Hari Ujian',
          'Manajemen Stres & Kecemasan Saat Memulai SKD',
        ],
      },
    ],
  },
  {
    id: 'pilar-6',
    code: 'PILAR 6',
    shortTitle: 'Wawasan ASN',
    title: 'Informasi & Wawasan ASN',
    mixPercent: 5,
    focus: 'Pengetahuan dasar dunia ASN, perbedaan PNS–PPPK, hak–kewajiban, dan alur seleksi.',
    characterNote: 'Informatif dan akurat: memisahkan konsep umum ASN dari pengumuman resmi instansi/BKN.',
    accentClass: 'glass-indigo',
    badgeClass: 'bg-indigo-600 text-white',
    subSections: [
      {
        id: 'cpns-p6-a',
        title: 'A. Konsep & Etika Dunia ASN',
        topics: [
          'Pengertian, Kedudukan & Nilai Dasar BerAKHLAK ASN',
          'Perbedaan PNS dan PPPK dalam Sistem ASN',
          'Tugas, Fungsi & Peran ASN sebagai Perekat Bangsa',
          'Hak, Kewajiban & Netralitas ASN',
          'Etika & Kode Perilaku Aparatur Sipil Negara',
        ],
      },
      {
        id: 'cpns-p6-b',
        title: 'B. Alur Seleksi & Istilah Kepegawaian',
        topics: [
          'Gambaran Umum Tahapan Seleksi CPNS',
          'Perbedaan SKD dan SKB dalam Penentuan Kelulusan',
          'Istilah Administrasi Kepegawaian (NIP, TMT, Pangkat, Formasi)',
          'Cara Memverifikasi Informasi Resmi Melalui Portal Pemerintah',
        ],
      },
    ],
  },
];

export const CPNS_IDEATION_MODES: {
  id: CpnsIdeationMode;
  code: string;
  label: string;
  description: string;
}[] = [
  {
    id: 'brainstorming',
    code: 'Mode 1',
    label: 'Brainstorming Seimbang (Mix)',
    description:
      'Merancang variasi ide baru yang menjaga keseimbangan porsi pilar (TIU 30%, TWK 20%, TKP 20%, Trik 15%, Persiapan 10%, ASN 5%).',
  },
  {
    id: 'by_pillar',
    code: 'Mode 2',
    label: 'Fokus per Pilar (1–6)',
    description:
      'Menggali ide mendalam khusus pada salah satu pilar materi CPNS dengan sudut pandang kartun 2D yang segar.',
  },
  {
    id: 'format_focused',
    code: 'Mode 3',
    label: 'Variasi Format Video (A–D)',
    description:
      'Menyesuaikan ide dengan Format A (Tes Kemampuan), B (Trik Cepat), C (Jangan Sampai Terjebak), atau D (Persiapan Pejuang).',
  },
  {
    id: 'topic_development',
    code: 'Mode 4',
    label: 'Pengembangan Konsep Topik',
    description:
      'Mengubah 1 topik umum menjadi alur 5 tahap (Hook–Curiosity–Content–Payoff–Ending) plus opsi breakdown adegan kartun.',
  },
  {
    id: 'content_calendar',
    code: 'Mode 5',
    label: 'Kalender Konten Mingguan/Bulanan',
    description:
      'Menyusun rotasi jadwal tayang seimbang sesuai proporsi 6 pilar agar channel konsisten dan tidak berat sebelah.',
  },
  {
    id: 'anti_repetition',
    code: 'Mode 6',
    label: 'Anti-Pengulangan Soal & Sudut',
    description:
      'Menghasilkan topik & tipe soal yang benar-benar baru dibandingkan riwayat konten CPNS yang sudah ada.',
  },
];

const CUSTOM_CPNS_STORAGE_PREFIX = 'educontent_cpns_custom_topics_v1_';

export function getCustomCpnsStorageKey(uid?: string): string {
  return `${CUSTOM_CPNS_STORAGE_PREFIX}${uid || 'guest'}`;
}

export function loadCustomCpnsTopics(uid?: string): CustomCpnsTopic[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getCustomCpnsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomCpnsTopic[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomCpnsTopics(uid: string | undefined, topics: CustomCpnsTopic[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCustomCpnsStorageKey(uid), JSON.stringify(topics));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeCpnsTopicKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTopicDuplicateInCpnsLibrary(
  candidate: string,
  customTopics: CustomCpnsTopic[],
): boolean {
  const normCandidate = normalizeCpnsTopicKey(candidate);
  if (!normCandidate) return false;

  for (const pillar of CPNS_PILLARS) {
    for (const sub of pillar.subSections) {
      for (const topic of sub.topics) {
        if (normalizeCpnsTopicKey(topic) === normCandidate) return true;
      }
    }
  }

  for (const c of customTopics) {
    if (normalizeCpnsTopicKey(c.topic) === normCandidate) return true;
  }

  return false;
}

export interface CpnsTopicProductionStatus {
  label: string;
  isProduced: boolean;
  isScheduled: boolean;
  isCompleted: boolean;
}

function isCpnsTitleMatch(normTopic: string, candidateTitle: string): boolean {
  const normCandidate = normalizeCpnsTopicKey(candidateTitle);
  if (!normTopic || !normCandidate) return false;
  if (normCandidate === normTopic) return true;
  if (normTopic.length >= 10 && normCandidate.includes(normTopic)) return true;
  if (normCandidate.length >= 10 && normTopic.includes(normCandidate)) return true;
  return false;
}

export function getCpnsTopicProductionStatus(
  topicTitle: string,
  collections: {
    plannerItems: PlannerItem[];
    scripts: ScriptProject[];
    ideas: ContentIdea[];
    analyses?: CurriculumAnalysis[];
  },
): CpnsTopicProductionStatus {
  const norm = normalizeCpnsTopicKey(topicTitle);

  const matchingPlan = collections.plannerItems.find(
    (p) =>
      isCpnsTitleMatch(norm, p.title) ||
      (p.notes && p.notes.includes('[Strategi CPNS') && isCpnsTitleMatch(norm, p.notes)),
  );
  if (matchingPlan) {
    const completed = matchingPlan.status === 'Selesai Dipublikasikan';
    return {
      label: completed ? 'Selesai Tayang' : matchingPlan.status || 'Terjadwal',
      isProduced: true,
      isScheduled: true,
      isCompleted: completed,
    };
  }

  const matchingScript = collections.scripts.find((s) => isCpnsTitleMatch(norm, s.title));
  if (matchingScript) {
    return {
      label: 'Sudah Ada Naskah',
      isProduced: true,
      isScheduled: false,
      isCompleted: false,
    };
  }

  const matchingIdea = collections.ideas.find(
    (i) => isCpnsTitleMatch(norm, i.title) || isCpnsTitleMatch(norm, i.mainTopic || ''),
  );
  if (matchingIdea) {
    return {
      label: 'Ada di Bank Ide',
      isProduced: true,
      isScheduled: false,
      isCompleted: false,
    };
  }

  const matchingAnalysis = collections.analyses?.find(
    (a) => isCpnsTitleMatch(norm, a.topic || '') || isCpnsTitleMatch(norm, a.title),
  );
  if (matchingAnalysis) {
    return {
      label: 'Sudah Diriset',
      isProduced: true,
      isScheduled: false,
      isCompleted: false,
    };
  }

  return {
    label: 'Tersedia',
    isProduced: false,
    isScheduled: false,
    isCompleted: false,
  };
}

export function collectExistingCpnsHistory(collections: {
  ideas: ContentIdea[];
  plannerItems: PlannerItem[];
  scripts: ScriptProject[];
  analyses: CurriculumAnalysis[];
  customTopics: CustomCpnsTopic[];
}): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  const pushUnique = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = normalizeCpnsTopicKey(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push(clean);
  };

  collections.customTopics.forEach((c) => pushUnique(c.topic));
  collections.plannerItems.forEach((p) => {
    if (p.notes?.includes('CPNS') || p.notes?.includes('TIU') || p.notes?.includes('TWK') || p.notes?.includes('TKP')) {
      pushUnique(p.title);
    }
  });
  collections.ideas.forEach((i) => {
    if (
      i.angle?.includes('PILAR') ||
      /cpns|tiu|twk|tkp|asn|pppk|skd/i.test(`${i.title} ${i.mainTopic} ${i.angle}`)
    ) {
      pushUnique(i.title);
      if (i.mainTopic) pushUnique(i.mainTopic);
    }
  });
  collections.scripts.forEach((s) => {
    if (/cpns|tiu|twk|tkp|asn|pppk|skd/i.test(`${s.title} ${s.keyMessage}`)) {
      pushUnique(s.title);
    }
  });
  collections.analyses.forEach((a) => {
    if (/cpns|tiu|twk|tkp|asn|pppk|skd/i.test(`${a.title} ${a.topic}`)) {
      pushUnique(a.topic || a.title);
    }
  });

  return results.slice(0, 70);
}

/** Hitung proporsi produksi per pilar CPNS vs target mix 30/20/20/15/10/5 */
export function computeCpnsMixDistribution(
  perPillarStats: Record<string, { total: number; produced: number }>,
): {
  totalProduced: number;
  items: {
    pillarId: CpnsPillarId;
    code: string;
    shortTitle: string;
    targetPercent: number;
    actualPercent: number;
    produced: number;
    deltaPercent: number;
  }[];
  underRepresentedPillar: CpnsPillar | null;
} {
  const totalProduced = Object.values(perPillarStats).reduce(
    (sum, item) => sum + (item.produced || 0),
    0,
  );

  let worstPillar: CpnsPillar | null = null;
  let maxGap = -Infinity;

  const items = CPNS_PILLARS.map((pillar) => {
    const produced = perPillarStats[pillar.id]?.produced || 0;
    const actualPercent =
      totalProduced > 0 ? Math.round((produced / totalProduced) * 100) : 0;
    const deltaPercent = actualPercent - pillar.mixPercent;
    const gap = pillar.mixPercent - actualPercent;
    if (gap > maxGap) {
      maxGap = gap;
      worstPillar = pillar;
    }
    return {
      pillarId: pillar.id,
      code: pillar.code,
      shortTitle: pillar.shortTitle,
      targetPercent: pillar.mixPercent,
      actualPercent,
      produced,
      deltaPercent,
    };
  });

  return {
    totalProduced,
    items,
    underRepresentedPillar: worstPillar,
  };
}
