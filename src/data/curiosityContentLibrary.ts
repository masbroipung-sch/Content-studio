import type { ContentIdea, CurriculumAnalysis, PlannerItem, ScriptProject } from '../types';

export const CURIOSITY_LIBRARY_VERSION = '2.1';

export const CURIOSITY_LIBRARY_IDENTITY = {
  name: 'Curiosity & Fun Facts',
  audience: 'Bebas disesuaikan kreator (Pelajar hingga Umum)',
  formatFocus: 'Konten Umum & Fleksibel (YouTube Panjang, Shorts, Reels, TikTok)',
  storytellingStandard: 'Hook Pembuka → Bangun Rasa Penasaran → Penjelasan Akurat → Payoff & Kesimpulan',
  positioning:
    'Perpustakaan luas topik materi umum, pengalaman sehari-hari, hingga hal sepele yang menarik perhatian audiens (tanpa mengunci judul video), sehingga Anda bebas mengeksplorasi berbagai sudut pandang, pertanyaan unik, dan format konten edukasi.',
};

export type CuriosityPillarId =
  | 'pilar-a'
  | 'pilar-b'
  | 'pilar-c'
  | 'pilar-d'
  | 'pilar-e';

export interface CuriositySubSection {
  id: string;
  title: string;
  topics: string[];
}

export interface CuriosityPillar {
  id: CuriosityPillarId;
  code: string;
  title: string;
  focus: string;
  priorityNote: string;
  accentClass: string;
  badgeClass: string;
  subSections: CuriositySubSection[];
}

export const CURIOSITY_PILLARS: CuriosityPillar[] = [
  {
    id: 'pilar-a',
    code: 'PILAR A',
    title: 'Tubuh Manusia & Pengalaman Fisik',
    focus: 'Sensasi tubuh sehari-hari, otak, mimpi, indera, hingga hal sepele yang sering dialami manusia.',
    priorityNote: 'Favorit Penonton',
    accentClass: 'glass-sky',
    badgeClass: 'bg-[#0F7682] text-white',
    subSections: [
      {
        id: 'pa-otak',
        title: 'A. Otak, Memori & Tidur',
        topics: [
          'Cara Kerja Memori & Lupa',
          'Masuk Ruangan Lalu Lupa Tujuan',
          'Fenomena Déjà Vu & Jamais Vu',
          'Mimpi, Mimpi Buruk & Fase Tidur REM',
          'Tersentak Kaget Saat Baru Tidur (Hypnic Jerk)',
          'Ketindihan Saat Tidur (Sleep Paralysis)',
          'Otak Saat Mengambil Keputusan',
          'Persepsi Waktu di Otak',
          'Ilusi Optik & Cara Mata Menipu Otak',
          'Fokus, Bosan & Dopamin',
          'Brain Freeze Saat Minum Dingin',
        ],
      },
      {
        id: 'pa-indera',
        title: 'B. Indera, Suara & Sensasi Sehari-hari',
        topics: [
          'Indera Penciuman & Ingatan Masa Lalu',
          'Makanan Terasa Hambar Saat Pilek',
          'Rasa Pedas Cabai vs Sensasi Dingin Mint',
          'Suara Sendiri Terdengar Aneh di Rekaman',
          'Ngilu Mendengar Suara Gesekan Kuku atau Styrofoam',
          'Sensasi Geli Saat Disentuh Orang Lain',
          'Telinga Berdenging Tanpa Sebab',
          'Telinga Tersumbat di Pesawat atau Pegunungan',
          'Bayangan Warna Setelah Melihat Cahaya Terang',
          'Mabuk Perjalanan Saat Membaca di Mobil',
        ],
      },
      {
        id: 'pa-sepele',
        title: 'C. Reaksi Spontan & Hal Sepele Tubuh',
        topics: [
          'Kaki & Tangan Kesemutan',
          'Perut Berbunyi Saat Lapar atau Gugup',
          'Mengantuk Berat Setelah Makan (Food Coma)',
          'Menguap Menular & Mata Berair Saat Menguap',
          'Mata Berair Saat Memotong Bawang',
          'Cegukan, Bersin & Batuk Refleks',
          'Merinding Saat Dingin atau Mendengar Musik',
          'Menggigil Saat Kedinginan atau Demam',
          'Kedipan Mata & Mata Kedutan Sendiri',
          'Luka Kertas (Paper Cut) Terasa Sangat Perih',
          'Nyeri Otot Baru Terasa Keesokan Harinya',
        ],
      },
      {
        id: 'pa-biologi',
        title: 'D. Keunikan Biologis & Pertahanan Tubuh',
        topics: [
          'Kulit Jari Keriput Saat Lama di Air',
          'Sidik Jari, Bentuk Telinga & Keunikan DNA',
          'Sistem Imun & Mekanisme Demam',
          'Memar Berubah Warna Saat Sembuh',
          'Keropeng, Bekas Luka & Regenerasi Kulit',
          'Mikrobioma & Bakteri Baik di Tubuh',
          'Keringat Dingin vs Keringat Panas',
          'Detak Jantung, Adrenalin & Respon Stres',
          'Pertumbuhan Rambut, Kuku & Alis',
        ],
      },
    ],
  },
  {
    id: 'pilar-b',
    code: 'PILAR B',
    title: 'Sains Sehari-hari & Benda Sekitar',
    focus: 'Desain tersembunyi benda harian, fisika di rumah, fenomena dapur, alam sekitar, dan teknologi.',
    priorityNote: 'Dekat Kehidupan',
    accentClass: 'glass-violet',
    badgeClass: 'bg-sky-600 text-white',
    subSections: [
      {
        id: 'pb-desain',
        title: 'A. Hal Sepele & Desain Tersembunyi Benda Harian',
        topics: [
          'Lubang Kecil di Tutup Pulpen',
          'Lubang Kecil di Jendela Pesawat',
          'Kantong Kecil di Celana Jeans',
          'Tonjolan Kecil di Huruf F & J Keyboard',
          'Garis Warna & Kode di Kemasan Sehari-hari',
          'Tekstur Bergerigi di Pinggir Koin',
          'Bentuk Tutup Botol, Sedotan & Kaleng Minuman',
          'Ban Kendaraan Selalu Berwarna Hitam',
          'Pemilihan Warna Lampu Lalu Lintas & Rambu',
          'Susunan Tombol Lift, ATM & Remot',
        ],
      },
      {
        id: 'pb-fisika',
        title: 'B. Fisika di Sekitar Rumah & Jalan',
        topics: [
          'Sengatan Listrik Kecil Saat Menyentuh Benda atau Orang',
          'Suara Kulkas & AC Terdengar Keras di Malam Hari',
          'Gema di Kamar Kosong vs Kamar Berisi Barang',
          'Pantulan Cermin & Sendok Terlihat Bengkok di Air',
          'Es Batu Lengket di Tangan Basah',
          'Embun di Gelas Dingin & Kaca Mobil',
          'Tekanan Ban Saat Cuaca Dingin vs Panas',
          'Debu Menumpuk di Sudut & Baling-baling Kipas',
          'Aerodinamika & Prinsip Pesawat Terbang',
          'Lampu Jalan Terlihat Berpendar Saat Silau',
        ],
      },
      {
        id: 'pb-dapur',
        title: 'C. Dapur, Makanan & Minuman Harian',
        topics: [
          'Biskuit Melempem vs Roti Jadi Keras Saat Terbuka',
          'Makanan Gosong, Karamel & Aroma Masakan (Reaksi Maillard)',
          'Minyak & Air Tidak Bisa Menyatu',
          'Letupan Minyak Panas Saat Menggoreng',
          'Kopi, Teh, Kafein & Proses Fermentasi',
          'Gelembung Soda & Bunyi Desis Minuman',
          'Pembentukan Kristal Garam, Gula & Es',
          'Buah Berubah Cokelat Setelah Dipotong (Oksidasi)',
          'Sabun, Busa & Cara Sabun Mengangkat Lemak',
          'Pengawetan Alami Makanan (Garam, Gula, Asap)',
        ],
      },
      {
        id: 'pb-alam-harian',
        title: 'D. Sains Alam di Sekitar Kita',
        topics: [
          'Bau Tanah Setelah Hujan (Petrichor)',
          'Warna Langit Siang, Senja & Saat Mendung',
          'Pelangi Tunggal vs Pelangi Ganda',
          'Sifat Unik Air & Es Mengapung',
          'Busa Putih di Ombak Pantai & Sungai',
          'Listrik Statis di Rambut & Pakaian',
          'Tekanan Udara & Cara Kerja Sedotan',
          'Magnetisme & Benda Logam di Rumah',
        ],
      },
      {
        id: 'pb-teknologi',
        title: 'E. Teknologi & Gadget Sehari-hari',
        topics: [
          'Sinyal Wi-Fi, Bluetooth & Gelombang Tak Terlihat',
          'Baterai Cepat Drop Saat Suhu Terlalu Panas atau Dingin',
          'Layar Sentuh & Cara Jari Terdeteksi Layar',
          'Kamera Smartphone & Piksel Warna RGB',
          'Cara Kerja GPS, Peta Digital & Satelit',
          'Bunyi "Bip" & Lampu Indikator Elektronik',
          'Penemuan Tidak Sengaja yang Dipakai Setiap Hari',
        ],
      },
    ],
  },
  {
    id: 'pilar-c',
    code: 'PILAR C',
    title: 'Hewan, Tumbuhan & Fakta Unik',
    focus: 'Perilaku hewan di sekitar rumah, kemampuan super fauna, serangga, hingga keunikan tumbuhan.',
    priorityNote: 'Tinggi Penasaran',
    accentClass: 'glass-emerald',
    badgeClass: 'bg-emerald-600 text-white',
    subSections: [
      {
        id: 'pc-sekitar-rumah',
        title: 'A. Hewan di Sekitar Rumah & Kota',
        topics: [
          'Cicak Putus Ekor & Berjalan di Dinding Licin',
          'Nyamuk Memilih Target & Suara Dengungannya',
          'Semut Berbaris Rapi & Mengangkat Beban Berat',
          'Kecoa & Daya Tahan Tubuh Ekstrem',
          'Kucing Suka Kotak Kardus & Menjatuhkan Barang',
          'Dengkuran Kucing (Purring) & Refleks Saat Jatuh',
          'Penciuman Anjing & Kebiasaan Tidur Berputar',
          'Laba-laba Tidak Terjebak di Jaringnya Sendiri',
          'Laron Mengerubungi Lampu di Malam Hari',
        ],
      },
      {
        id: 'pc-hewan-liar',
        title: 'B. Kemampuan Super Hewan Liar',
        topics: [
          'Kecerdasan, Darah Biru & Tiga Jantung Gurita',
          'Navigasi Migrasi Burung, Kupu-kupu & Penyu',
          'Cara Hewan Melihat Dunia & Warna Berbeda',
          'Kamuflase, Mimikri & Bunglon Mengubah Warna',
          'Tidur Setengah Otak Pada Lumba-lumba & Burung',
          'Keseimbangan Flamingo & Hewan Ekstrem',
          'Ekolokasi Kelelawar & Paus di Kegelapan',
          'Pola Tidur Ikan & Makhluk Laut Dalam Bercahaya',
        ],
      },
      {
        id: 'pc-serangga',
        title: 'C. Serangga & Dunia Mikro',
        topics: [
          'Cara Lebah Membuat Madu & Menari untuk Berkomunikasi',
          'Kunang-kunang & Cahaya Tanpa Panas (Bioluminesensi)',
          'Metamorfosis Kupu-kupu & Ulat di Alam',
          'Capung & Kemampuan Manuver Terbang Ekstrem',
          'Tardigrada (Beruang Air) Makhluk Mikro Paling Tangguh',
        ],
      },
      {
        id: 'pc-tumbuhan',
        title: 'D. Tumbuhan, Buah & Dunia Tak Terduga',
        topics: [
          'Klasifikasi Unik Buah & Sayuran di Dapur (Botani)',
          'Tanaman Putri Malu & Gerak Cepat Tumbuhan',
          'Komunikasi Akar Pohon & Jaringan Jamur di Hutan',
          'Aroma Bunga & Strategi Tumbuhan Menarik Penyerbuk',
          'Tumbuhan Karnivora (Kantong Semar & Venus Flytrap)',
          'Lumut, Jamur & Tanaman Tertua di Bumi',
        ],
      },
    ],
  },
  {
    id: 'pilar-d',
    code: 'PILAR D',
    title: 'Psikologi, Kebiasaan & Sosial',
    focus: 'Pengalaman sepele sehari-hari, trik pikiran, emosi, kebiasaan manusia, dan fenomena sosial.',
    priorityNote: 'Sangat Relatable',
    accentClass: 'glass-pink',
    badgeClass: 'bg-cyan-700 text-white',
    subSections: [
      {
        id: 'pd-pengalaman-sepele',
        title: 'A. Pengalaman Sepele & Ilusi Pikiran Sehari-hari',
        topics: [
          'Antrean Sebelah Selalu Terlihat Lebih Cepat',
          'Perjalanan Pulang Terasa Lebih Cepat dari Berangkat',
          'Waktu Terasa Makin Cepat Saat Bertambah Dewasa',
          'Belanja Impulsif Saat Lapar atau Lelah',
          'Lagu Terngiang Terus di Kepala (Earworm)',
          'Efek "Sekadar Lihat-lihat" Saat Masuk Toko',
          'Bingung Memilih Saat Opsi Terlalu Banyak',
          'Bias Estimasi Waktu & Fenomena Jam Karet',
          'Susah Menahan Tawa di Situasi Serius',
        ],
      },
      {
        id: 'pd-pikiran',
        title: 'B. Kebiasaan, Motivasi & Cara Berpikir',
        topics: [
          'Kebiasaan Menunda Pekerjaan (Prokrastinasi)',
          'Tugas Belum Selesai Terus Terpikir (Efek Zeigarnik)',
          'Pembentukan Kebiasaan & Otomatisasi Otak',
          'Multitasking vs Fokus Tunggal',
          'Psikologi Rasa Penasaran & Cerita Menggantung',
          'Efek Placebo & Kekuatan Ekspektasi',
          'Bias Konfirmasi & Jebakan Logika Harian',
        ],
      },
      {
        id: 'pd-emosi',
        title: 'C. Emosi, Musik & Interaksi Manusia',
        topics: [
          'Teringat Kesalahan Lama & Rasa Malu Sebelum Tidur',
          'Mendengar Lagu Sedih Justru Terasa Menenangkan',
          'Nostalgia Lewat Foto, Aroma & Lagu Lama',
          'Tertawa Menular & Bahasa Tubuh Tanpa Kata',
          'Efek Bystander & Perilaku dalam Kerumunan',
          'Kesan Pertama (Halo Effect) & Psikologi Wajah',
          'Ketakutan Umum, Fobia & Rasa Geli Terhadap Pola/Lubang',
          'Efek Spotlight (Merasa Selalu Diperhatikan Orang)',
        ],
      },
      {
        id: 'pd-sosial',
        title: 'D. Psikologi Sehari-hari, Desain & Budaya',
        topics: [
          'Psikologi Warna di Aplikasi, Restoran & Kemasan',
          'Trik Harga Psikologis & Angka Ganjil (Rp9.900)',
          'Efek Kelangkaan & Rasa Takut Ketinggalan (FOMO)',
          'Cara Rumor, Meme & Tren Menyebar Cepat',
          'Kebiasaan Unik & Etiket Berbeda di Berbagai Negara',
          'Mitos Populer Sehari-hari yang Masih Dipercaya',
        ],
      },
    ],
  },
  {
    id: 'pilar-e',
    code: 'PILAR E',
    title: 'Bumi, Cuaca, Sejarah & Kosmos',
    focus: 'Cuaca sekitar kita, keajaiban bumi, luar angkasa, serta asal-usul benda dan sejarah unik.',
    priorityNote: 'Wawasan Luas',
    accentClass: 'glass-sky',
    badgeClass: 'bg-teal-700 text-white',
    subSections: [
      {
        id: 'pe-cuaca',
        title: 'A. Cuaca, Langit & Fenomena Sekitar Kita',
        topics: [
          'Angin Malam, Angin Pantai & Perubahan Cuaca Mendadak',
          'Kilat, Petir & Jarak Bunyi Guntur',
          'Awan Mengambang Padahal Massanya Sangat Berat',
          'Udara Lembap Membuat Panas Terasa Lebih Menyengat',
          'Pasang Surut Air Laut & Pengaruh Bulan',
          'Zona Waktu, Jet Lag & Garis Tanggal Dunia',
          'Gerhana, Supermoon & Ilusi Bulan Besar di Horizon',
        ],
      },
      {
        id: 'pe-bumi',
        title: 'B. Keajaiban Bumi & Lautan',
        topics: [
          'Rotasi Bumi & Mengapa Kita Tidak Terlempar',
          'Gravitasi & Bentuk Bulat Planet',
          'Misteri Laut Dalam & Palung Mariana',
          'Aurora di Kutub & Medan Magnet Bumi',
          'Gunung Berapi, Gempa & Pergeseran Lempeng',
          'Gurun Pasir, Danau Berwarna & Tempat Terunik di Bumi',
          'Gua Bawah Tanah & Pembentukan Stalaktit',
        ],
      },
      {
        id: 'pe-kosmos',
        title: 'C. Luar Angkasa & Kosmos',
        topics: [
          'Keheningan & Suara di Luar Angkasa',
          'Keseharian Astronot (Makan, Tidur, Menangis Tanpa Gravitasi)',
          'Lubang Hitam (Black Hole) & Perbedaan Waktu',
          'Planet Ekstrem (Hujan Berlian, Angin Supersonik)',
          'Bintang Berkedip & Cahaya Masa Lalu di Langit Malam',
          'Sampah Antariksa & Satelit di Orbit Bumi',
          'Jejak Kaki Abadi di Bulan & Eksplorasi Mars',
        ],
      },
      {
        id: 'pe-sejarah',
        title: 'D. Sejarah Unik & Asal-usul Hal Sehari-hari',
        topics: [
          'Asal-usul Benda Harian (Resleting, Sendok, Kancing, Kalender)',
          'Asal-usul Kata & Istilah Populer Sehari-hari',
          'Makanan & Minuman Kuno yang Masih Ada Sekarang',
          'Keseharian Orang di Masa Lalu (Tidur, Mandi, Jam Kerja)',
          'Kebetulan Aneh & Penemuan Lucu dalam Sejarah',
          'Fakta Geografi & Ukuran Peta Dunia yang Menipu',
        ],
      },
    ],
  },
];

export type CuriosityIdeationMode =
  | 'brainstorming'
  | 'by_pillar'
  | 'viral_potential'
  | 'topic_development'
  | 'content_calendar'
  | 'anti_repetition';

export interface CuriosityModeOption {
  id: CuriosityIdeationMode;
  code: string;
  label: string;
  description: string;
}

export const CURIOSITY_IDEATION_MODES: CuriosityModeOption[] = [
  {
    id: 'brainstorming',
    code: 'Mode 1',
    label: 'Brainstorming',
    description: 'Menghasilkan daftar ide segar lintas pilar dengan hook penasaran.',
  },
  {
    id: 'by_pillar',
    code: 'Mode 2',
    label: 'Ide Berdasarkan Pilar',
    description: 'Fokus menggali ide baru di satu pilar pilihan Anda (A–E).',
  },
  {
    id: 'viral_potential',
    code: 'Mode 3',
    label: 'Ide Viral Potential',
    description: 'Menonjolkan hook kuat, kejutan, dan daya retensi tanpa janji palsu.',
  },
  {
    id: 'topic_development',
    code: 'Mode 4',
    label: 'Pengembangan Topik',
    description: 'Mengembangkan 1 topik materi menjadi konsep, judul menarik & alur cerita siap produksi.',
  },
  {
    id: 'content_calendar',
    code: 'Mode 5',
    label: 'Content Calendar',
    description: 'Menyusun jadwal publikasi harian/mingguan dengan variasi pilar agar tidak monoton.',
  },
  {
    id: 'anti_repetition',
    code: 'Mode 6',
    label: 'Anti-Repetition',
    description: 'Mengecek riwayat konten & meracik sudut baru agar tidak mengulang topik sama.',
  },
];

export interface CuriosityStorytellingBeats {
  hook0to3s: string;
  curiosityBuildUp3to10s: string;
  explanation10to30s: string;
  payoff30to45s: string;
}

export interface CuriosityIdeaOutput {
  title: string;
  pillarId: CuriosityPillarId;
  pillarLabel: string;
  mainQuestion: string;
  storyAngle: string;
  answerSummary: string;
  visualPotential: string;
  hook: string;
  accuracyNote: string;
  storytellingBeats?: CuriosityStorytellingBeats;
  calendarSlot?: string;
  uniquenessNote?: string;
}

export interface CuriosityResearchSelection {
  pillarId: CuriosityPillarId;
  pillarLabel: string;
  subSectionTitle?: string;
  topicTitle: string;
  audience: string;
  visualStyle: string;
  contentFormat?: string;
}

export interface CuriosityTopicHandoff {
  pillarId: CuriosityPillarId;
  pillarLabel: string;
  subSectionTitle?: string;
  topicTitle: string;
  mainQuestion?: string;
  hook?: string;
  storyAngle?: string;
  answerSummary?: string;
  visualPotential?: string;
  targetAudience?: string;
  visualStyle?: string;
  storytellingBeats?: CuriosityStorytellingBeats;
}

export interface CustomCuriosityTopic {
  id: string;
  pillarId: CuriosityPillarId;
  subSectionTitle?: string;
  topic: string;
  hook?: string;
  storyAngle?: string;
  answerSummary?: string;
  visualPotential?: string;
  accuracyNote?: string;
  createdAt: string;
}

export interface CuriosityTopicProductionStatus {
  isProduced: boolean;
  isScheduled: boolean;
  isCompleted: boolean;
  hasScript: boolean;
  label: 'Terpublish' | 'Terjadwal' | 'Naskah Siap' | 'Sudah Dipakai' | 'Tersedia';
}

const CUSTOM_CURIOSITY_TOPICS_KEY_PREFIX = 'educontent_curiosity_custom_topics_v1_';

function getStorageKey(uid?: string): string {
  return `${CUSTOM_CURIOSITY_TOPICS_KEY_PREFIX}_${uid || 'guest'}`;
}

export function normalizeCuriosityText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCustomCuriosityTopics(uid?: string): CustomCuriosityTopic[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomCuriosityTopic =>
        Boolean(item && typeof item.id === 'string' && typeof item.topic === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveCustomCuriosityTopics(
  uid: string | undefined,
  topics: CustomCuriosityTopic[],
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(topics));
  } catch {
    // Ignore storage quota error
  }
}

export function isTopicDuplicateInCuriosityLibrary(
  topicTitle: string,
  customTopics: CustomCuriosityTopic[] = [],
): boolean {
  const norm = normalizeCuriosityText(topicTitle);
  if (!norm) return false;
  for (const pillar of CURIOSITY_PILLARS) {
    for (const sub of pillar.subSections) {
      if (sub.topics.some((t) => normalizeCuriosityText(t) === norm)) return true;
    }
  }
  return customTopics.some((c) => normalizeCuriosityText(c.topic) === norm);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTopicPhrase(text: string | undefined, normalizedTopic: string): boolean {
  const t = normalizeCuriosityText(text || '');
  if (!t || !normalizedTopic) return false;
  if (t === normalizedTopic) return true;
  const boundaryRegex = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegex(normalizedTopic)}(?:$|[^a-z0-9])`,
  );
  return boundaryRegex.test(t);
}

export function getCuriosityTopicProductionStatus(
  topicTitle: string,
  data: {
    plannerItems: PlannerItem[];
    scripts: ScriptProject[];
    ideas: ContentIdea[];
    analyses?: CurriculumAnalysis[];
  },
): CuriosityTopicProductionStatus {
  const norm = normalizeCuriosityText(topicTitle);
  if (!norm) {
    return {
      isProduced: false,
      isScheduled: false,
      isCompleted: false,
      hasScript: false,
      label: 'Tersedia',
    };
  }

  const matchedPlan = data.plannerItems.find(
    (p) => matchesTopicPhrase(p.title, norm) || matchesTopicPhrase(p.notes, norm),
  );
  const matchedScript = data.scripts.find(
    (s) => matchesTopicPhrase(s.title, norm) || matchesTopicPhrase(s.keyMessage, norm),
  );
  const matchedIdea = data.ideas.find(
    (i) => matchesTopicPhrase(i.mainTopic, norm) || matchesTopicPhrase(i.title, norm),
  );
  const matchedAnalysis = (data.analyses || []).find(
    (a) => matchesTopicPhrase(a.topic, norm) || matchesTopicPhrase(a.title, norm),
  );

  const isCompleted =
    matchedPlan?.status === 'Selesai Dipublikasikan' || matchedIdea?.status === 'completed';

  if (isCompleted) {
    return {
      isProduced: true,
      isScheduled: true,
      isCompleted: true,
      hasScript: Boolean(matchedScript),
      label: 'Terpublish',
    };
  }

  if (matchedPlan || matchedIdea?.status === 'planned') {
    return {
      isProduced: true,
      isScheduled: true,
      isCompleted: false,
      hasScript: Boolean(matchedScript),
      label: 'Terjadwal',
    };
  }

  if (matchedScript) {
    return {
      isProduced: true,
      isScheduled: false,
      isCompleted: false,
      hasScript: true,
      label: 'Naskah Siap',
    };
  }

  if (matchedIdea || matchedAnalysis) {
    return {
      isProduced: true,
      isScheduled: false,
      isCompleted: false,
      hasScript: false,
      label: 'Sudah Dipakai',
    };
  }

  return {
    isProduced: false,
    isScheduled: false,
    isCompleted: false,
    hasScript: false,
    label: 'Tersedia',
  };
}

export function collectExistingCuriosityHistory(data: {
  ideas: ContentIdea[];
  plannerItems: PlannerItem[];
  scripts: ScriptProject[];
  analyses: CurriculumAnalysis[];
  customTopics: CustomCuriosityTopic[];
}): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  const pushUnique = (raw: string | undefined) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return;
    const norm = normalizeCuriosityText(trimmed);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    results.push(trimmed);
  };

  data.customTopics.forEach((c) => pushUnique(c.topic));
  data.ideas.forEach((i) => {
    pushUnique(i.mainTopic);
    pushUnique(i.title);
  });
  data.plannerItems.forEach((p) => pushUnique(p.title));
  data.scripts.forEach((s) => pushUnique(s.title));
  data.analyses.forEach((a) => pushUnique(a.topic));

  return results.slice(0, 80);
}
