import type { ContentIdea, CurriculumAnalysis, PlannerItem, ScriptProject } from '../types';

export const ENGLISH_LIBRARY_VERSION = '1.0';

export const ENGLISH_LIBRARY_IDENTITY = {
  name: 'English Made Easy – Indonesian Kids',
  audience: 'Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD)',
  instructionLanguage: 'Bahasa Indonesia',
  targetLanguage: 'Bahasa Inggris',
  level: 'Beginner hingga Elementary',
  goal: 'Membantu anak memahami, mengucapkan, dan menggunakan bahasa Inggris dalam kehidupan sehari-hari serta memahami grammar dasar yang dipelajari di sekolah.',
  positioning:
    'Serial edukasi bahasa Inggris yang praktis, sederhana, komunikatif, dan menyenangkan untuk anak Indonesia. Bukan ceramah buku pelajaran — utamakan contoh nyata, kalimat sehari-hari, percakapan, dan penerapan langsung.',
};

export const ENGLISH_CONTEXT_PRESETS = [
  {
    id: 'daily-home',
    label: 'Di Rumah Bersama Keluarga',
    description: 'Situasi sehari-hari di rumah bersama orang tua, kakak, atau adik.',
  },
  {
    id: 'school-canteen',
    label: 'Di Sekolah & Kantin',
    description: 'Interaksi anak di kelas, istirahat, meminjam alat tulis, dan jajan di kantin.',
  },
  {
    id: 'play-friends',
    label: 'Main Bersama Teman',
    description: 'Mengajak bermain, menyapa, bergantian giliran, dan menyemangati teman.',
  },
  {
    id: 'store-order',
    label: 'Belanja & Pesan Makanan',
    description: 'Situasi praktis di toko, minimarket, atau saat memesan makanan/minuman.',
  },
  {
    id: 'school-grammar',
    label: 'Pendamping Pelajaran SD (Kelas 3–6)',
    description: 'Penjelasan grammar dasar sekolah memakai contoh kalimat konkret & mudah dipahami.',
  },
  {
    id: 'casual-media',
    label: 'Ekspresi Santai Film & Internet',
    description: 'Ungkapan informal ramah anak yang aman dipakai beserta batas konteksnya.',
  },
] as const;

export interface EnglishResearchSelection {
  pillarId: EnglishPillar['id'];
  pillarLabel: string;
  subSectionTitle: string;
  topicTitle: string;
  contextId: string;
  contextLabel: string;
  contextDescription: string;
  audience: string;
  level: string;
}

export interface EnglishSubSection {
  id: string;
  title: string;
  topics: string[];
}

export interface EnglishPillar {
  id: 'pilar-1' | 'pilar-2' | 'pilar-3' | 'pilar-4';
  code: string;
  title: string;
  focus: string;
  priorityNote: string;
  accentClass: string;
  badgeClass: string;
  subSections: EnglishSubSection[];
}

export const ENGLISH_PILLARS: EnglishPillar[] = [
  {
    id: 'pilar-1',
    code: 'PILAR 1',
    title: 'Daily English',
    focus: 'Ungkapan dan kalimat bahasa Inggris yang digunakan sehari-hari.',
    priorityNote: 'Prioritas Utama',
    accentClass: 'glass-sky',
    badgeClass: 'bg-sky-500 text-white',
    subSections: [
      {
        id: 'p1-a',
        title: 'A. Common Expressions',
        topics: [
          'Ways to Say Hello',
          'Different Ways to Say Goodbye',
          'Ways to Say Thank You',
          'Different Ways to Say Sorry',
          'Asking for Help',
          'Asking for Permission',
          "Saying You Don't Understand",
          "Saying You Don't Know",
          'Saying Wait a Minute',
          'Saying Be Careful',
          "Saying That's Enough",
          'Saying Never Mind',
          "Saying It's Okay",
          'Saying Good Job',
          'Encouraging Your Friends',
        ],
      },
      {
        id: 'p1-b',
        title: 'B. Everyday Sentences',
        topics: [
          "I'm Hungry",
          "I'm Thirsty",
          "I'm Tired",
          "I'm Sleepy",
          "I'm Ready",
          "I'm Busy",
          "I'm Bored",
          "I'm Excited",
          "I Don't Know",
          "I Don't Understand",
          'I Forgot',
          'I Remember',
          'I Agree',
          'I Disagree',
          'I Think So',
          "I Don't Think So",
          'Let Me Try',
          "It's My Turn",
          "That's Mine",
          'Here You Are',
        ],
      },
      {
        id: 'p1-c',
        title: 'C. Everyday Conversation',
        topics: [
          'Talking to Your Best Friend',
          "Asking Someone's Name",
          "Asking Someone's Age",
          'Asking About Hobbies',
          'Talking About Your Family',
          'Talking About Favorite Food',
          'Talking About Your Weekend',
          'Inviting a Friend to Play',
          'Asking What Someone Is Doing',
          'Asking the Time',
          'Talking About the Weather',
          'Asking for Directions',
          'At the School Canteen',
          'At the Store',
          'Before Going to Bed',
        ],
      },
      {
        id: 'p1-d',
        title: 'D. Useful English Phrases',
        topics: [
          'What Are You Up To?',
          "What's Going On?",
          "What's Wrong?",
          'Are You Serious?',
          'No Problem!',
          "Don't Worry!",
          'Sounds Good!',
          "That's Great!",
          'Here We Go!',
          'Come On!',
          'Hurry Up!',
          'Take Your Time!',
          'Watch Out!',
          'Calm Down!',
          'Keep Going!',
          'Just a Moment!',
          'I Got It!',
          "That's Right!",
          'See You Later!',
          'Have a Nice Day!',
        ],
      },
    ],
  },
  {
    id: 'pilar-2',
    code: 'PILAR 2',
    title: 'Speak Naturally',
    focus: 'Percakapan praktis, kemampuan bertanya dan menjawab, serta penggunaan ungkapan sesuai situasi.',
    priorityNote: 'Prioritas Utama',
    accentClass: 'glass-pink',
    badgeClass: 'bg-pink-500 text-white',
    subSections: [
      {
        id: 'p2-main',
        title: 'Situasi Percakapan Praktis',
        topics: [
          'Introducing Yourself',
          'Greeting Friends',
          "Asking Someone's Name",
          "Asking Someone's Age",
          'Talking About Hobbies',
          'Talking About Family',
          'Talking About Favorite Food',
          'Asking About the Weather',
          'Asking for Help',
          'Asking for Permission',
          'Saying Thank You and Sorry',
          'Talking About Pets',
          'Talking About School',
          'Making New Friends',
          'Inviting Friends to Play',
          'At the School Canteen',
          'At the Supermarket',
          'At the Restaurant',
          'At the Library',
          'Asking for Directions',
          'Ordering Food and Drinks',
          'Borrowing School Supplies',
          'Talking to Teachers',
          'Making Simple Phone Conversations',
        ],
      },
    ],
  },
  {
    id: 'pilar-3',
    code: 'PILAR 3',
    title: 'Grammar Made Easy',
    focus: 'Grammar dasar yang dipelajari siswa SD, disampaikan menggunakan contoh konkret dan kalimat sederhana.',
    priorityNote: 'Pendamping Sekolah',
    accentClass: 'glass-amber',
    badgeClass: 'bg-amber-500 text-slate-950',
    subSections: [
      {
        id: 'p3-a',
        title: 'A. Basic Grammar',
        topics: [
          'Subject Pronouns: I, You, We, They, He, She, It',
          'To Be: Am, Is, Are',
          'A and An',
          'This and That',
          'These and Those',
          'Singular and Plural',
          'Regular and Irregular Plurals',
          'Has and Have',
          'Do and Does',
          'Was and Were',
        ],
      },
      {
        id: 'p3-b',
        title: 'B. Tenses',
        topics: [
          'Simple Present Tense',
          'Present Continuous Tense',
          'Simple Past Tense',
          'Simple Future Tense',
          'Present Simple vs Present Continuous',
          'Regular and Irregular Verbs',
          'Introduction to Verb 1, Verb 2, Verb 3',
        ],
      },
      {
        id: 'p3-c',
        title: 'C. Sentence Building',
        topics: [
          'Positive and Negative Sentences',
          'Making Questions with Do and Does',
          'Question Words: What, Who, Where',
          'When, Why, Which, and How',
          'Questions with Am, Is, Are',
          'Subject and Predicate',
          'Basic Sentence Structure',
          'There Is and There Are',
          'Imperative Sentences',
          'Can and Cannot',
          "Must and Mustn't",
        ],
      },
      {
        id: 'p3-d',
        title: 'D. Parts of Speech',
        topics: [
          'Nouns',
          'Verbs',
          'Adjectives',
          'Adverbs',
          'Pronouns',
          'Prepositions',
          'Conjunctions',
        ],
      },
      {
        id: 'p3-e',
        title: 'E. Grammar in Context',
        topics: [
          'In, On, Under, Behind',
          'My and Mine',
          'Your and Yours',
          'His and Her',
          'Some and Any',
          'Much and Many',
          'Countable and Uncountable Nouns',
          'Like and Likes',
          "Don't and Doesn't",
          'Comparative and Superlative',
        ],
      },
    ],
  },
  {
    id: 'pilar-4',
    code: 'PILAR 4',
    title: 'Everyday Informal English',
    focus: 'Bahasa informal, ekspresi populer, dan singkatan yang sering ditemui anak melalui film, percakapan, dan internet.',
    priorityNote: 'Variasi Konten',
    accentClass: 'glass-violet',
    badgeClass: 'bg-violet-500 text-white',
    subSections: [
      {
        id: 'p4-a',
        title: 'A. Informal Expressions',
        topics: [
          'Cool',
          'Awesome',
          'Great',
          'Amazing',
          'No Way!',
          'Really?',
          'My Bad!',
          "What's Up?",
          'Hang Out',
          'Chill',
          'Buddy',
          'Yep and Yes',
          'Nope and No',
          'See Ya!',
          'Gotta Go!',
          'Good for You!',
          'You Rock!',
          "That's Awesome!",
          "I'm Down!",
        ],
      },
      {
        id: 'p4-b',
        title: 'B. Common Abbreviations',
        topics: [
          'LOL – Laughing Out Loud',
          'OMG – Oh My God',
          'BTW – By The Way',
          'IDK – I Don\'t Know',
          'BRB – Be Right Back',
          'ASAP – As Soon As Possible',
          'FYI – For Your Information',
          'TMI – Too Much Information',
        ],
      },
      {
        id: 'p4-c',
        title: 'C. Formal vs Informal',
        topics: [
          'Hello vs Hey',
          'Goodbye vs Bye',
          'Thank You vs Thanks',
          "I Am Going To vs I'm Gonna",
          'I Want To vs I Wanna',
          "Do Not vs Don't",
          "Cannot vs Can't",
          "How Are You vs How's It Going",
          'I Am Sorry vs My Bad',
        ],
      },
    ],
  },
];

export interface CustomEnglishTopic {
  id: string;
  pillarId: EnglishPillar['id'];
  subSectionTitle: string;
  topic: string;
  createdAt: string;
}

export interface EnglishTopicHandoff {
  pillarId: EnglishPillar['id'];
  pillarLabel: string;
  subSectionTitle: string;
  topicTitle: string;
}

export interface EnglishTopicProductionStatus {
  isProduced: boolean;
  isScheduled: boolean;
  isCompleted: boolean;
  hasScript: boolean;
  label: 'Terpublish' | 'Terjadwal' | 'Naskah Siap' | 'Sudah Dipakai' | 'Tersedia';
}

const CUSTOM_TOPICS_KEY_PREFIX = 'educontent_english_custom_topics_v1';

function getStorageKey(uid?: string): string {
  return `${CUSTOM_TOPICS_KEY_PREFIX}_${uid || 'guest'}`;
}

export function loadCustomEnglishTopics(uid?: string): CustomEnglishTopic[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomEnglishTopic =>
        Boolean(item && typeof item.id === 'string' && typeof item.topic === 'string' && typeof item.pillarId === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveCustomEnglishTopics(uid: string | undefined, items: CustomEnglishTopic[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isTopicDuplicateInEnglishLibrary(
  topicTitle: string,
  customTopics: CustomEnglishTopic[],
): boolean {
  const target = normalizeText(topicTitle);
  if (!target) return false;

  for (const pillar of ENGLISH_PILLARS) {
    for (const sub of pillar.subSections) {
      if (sub.topics.some((t) => normalizeText(t) === target)) {
        return true;
      }
    }
  }
  return customTopics.some((c) => normalizeText(c.topic) === target);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTopicPhrase(text: string | undefined, normalizedTopic: string): boolean {
  const t = normalizeText(text || '');
  if (!t || !normalizedTopic) return false;
  if (t === normalizedTopic) return true;
  const boundaryRegex = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegex(normalizedTopic)}(?:$|[^a-z0-9])`,
  );
  return boundaryRegex.test(t);
}

export function getEnglishTopicProductionStatus(
  topicTitle: string,
  data: {
    plannerItems: PlannerItem[];
    scripts: ScriptProject[];
    ideas: ContentIdea[];
    analyses?: CurriculumAnalysis[];
  },
): EnglishTopicProductionStatus {
  const norm = normalizeText(topicTitle);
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
    (s) =>
      matchesTopicPhrase(s.title, norm) ||
      matchesTopicPhrase(s.keyMessage, norm),
  );
  const matchedIdea = data.ideas.find(
    (i) => matchesTopicPhrase(i.mainTopic, norm) || matchesTopicPhrase(i.title, norm),
  );
  const matchedAnalysis = (data.analyses || []).find(
    (a) => matchesTopicPhrase(a.topic, norm) || matchesTopicPhrase(a.title, norm),
  );

  const isCompleted =
    matchedPlan?.status === 'Selesai Dipublikasikan' ||
    matchedIdea?.status === 'completed';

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
