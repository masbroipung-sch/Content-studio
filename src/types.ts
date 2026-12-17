export type IdeaFormat =
  | 'Video edukasi singkat'
  | 'Storytelling'
  | 'Fakta menarik'
  | 'Penjelasan konsep'
  | 'Tips pembelajaran'
  | 'Animasi edukatif'
  | 'Video edukasi berdurasi panjang';

export const IDEA_FORMATS: IdeaFormat[] = [
  'Video edukasi singkat',
  'Storytelling',
  'Fakta menarik',
  'Penjelasan konsep',
  'Tips pembelajaran',
  'Animasi edukatif',
  'Video edukasi berdurasi panjang',
];

export type IdeaStatus = 'draft' | 'planned' | 'in_production' | 'completed';

export type PlannerStatus =
  | 'Backlog'
  | 'Terjadwal'
  | 'Penulisan Naskah'
  | 'Audio Selesai'
  | 'Editing'
  | 'Selesai Dipublikasikan';

export const PLANNER_STATUSES: PlannerStatus[] = [
  'Backlog',
  'Terjadwal',
  'Penulisan Naskah',
  'Audio Selesai',
  'Editing',
  'Selesai Dipublikasikan',
];

export type ModuleKey =
  | 'dashboard'
  | 'analisis'
  | 'bank-ide'
  | 'caption'
  | 'planner'
  | 'naskah'
  | 'voice'
  | 'library'
  | 'pengaturan';

export interface UserWorkspace {
  uid: string;
  displayName: string;
  email: string;
  appName: string;
  languagePref: 'id' | 'en';
  defaultCurriculum: string;
  academicYear: string;
  monthlyTarget: number;
  weeklyTarget: number;
  aiModelText: string;
  aiModelTts: string;
  defaultVoice: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CurriculumAnalysis {
  id: string;
  ownerId: string;
  title: string;
  curriculum: string;
  academicYear: string;
  gradeLevel: number;
  phase: 'Fase A' | 'Fase B' | 'Fase C';
  subject: string;
  topic: string;
  referenceDocName: string;
  hasReferenceDoc: boolean;
  isVerifiedAgainstDoc: boolean;
  verificationNote: string;
  relevantMaterials: string[];
  learningOutcomes: string;
  learningObjectives: string[];
  conceptMap: string[];
  studentDifficulties: string[];
  dailyLifeConnections: string[];
  crossCurricularLinks: string[];
  videoOpportunities: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContentIdea {
  id: string;
  ownerId: string;
  analysisId: string;
  title: string;
  mainTopic: string;
  targetAudience: string;
  hook: string;
  angle: string;
  summary: string;
  keyMessage: string;
  format: IdeaFormat;
  estimatedDuration: string;
  visualSuggestions: string;
  whyWorthCreating: string;
  status: IdeaStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlannerItem {
  id: string;
  ownerId: string;
  ideaId: string;
  analysisId: string;
  title: string;
  format: string;
  scheduledDate: string;
  deadlineDate: string;
  weekLabel: string;
  monthKey: string;
  status: PlannerStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScriptProject {
  id: string;
  ownerId: string;
  ideaId: string;
  analysisId: string;
  plannerId: string;
  title: string;
  targetAudience: string;
  platform: string;
  duration: string;
  languageStyle: string;
  narratorCharacter: string;
  deliveryStyle: string;
  keyMessage: string;
  generatedPrompt: string;
  narrationText: string;
  visualDirections: string;
  latestVersionNumber: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScriptVersion {
  id: string;
  ownerId: string;
  versionNumber: number;
  label: string;
  narrationText: string;
  visualDirections: string;
  generatedPrompt: string;
  createdAt?: unknown;
}

export interface AudioAsset {
  id: string;
  ownerId: string;
  scriptId: string;
  ideaId: string;
  plannerId: string;
  title: string;
  spokenText: string;
  language: string;
  model: string;
  voiceName: string;
  speakingStyle: string;
  intonation: string;
  speakingRate: string;
  emotion: string;
  storageUrl: string;
  storagePath: string;
  durationSec: number;
  sizeBytes: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedAnalysisDraft {
  title: string;
  isVerifiedAgainstDoc: boolean;
  verificationNote: string;
  relevantMaterials: string[];
  learningOutcomes: string;
  learningObjectives: string[];
  conceptMap: string[];
  studentDifficulties: string[];
  dailyLifeConnections: string[];
  crossCurricularLinks: string[];
  videoOpportunities: string[];
}

export interface GeneratedIdeaDraft {
  title: string;
  shortTitleOptions?: string[];
  mainTopic: string;
  targetAudience: string;
  hook: string;
  angle: string;
  summary: string;
  keyMessage: string;
  format: IdeaFormat;
  estimatedDuration: string;
  visualSuggestions: string;
  whyWorthCreating: string;
}

export interface ShortTitleSuggestion {
  title: string;
  hookType?: string;
  reason: string;
}

export interface UploadReminderItem {
  urgency: 'penting' | 'saran' | 'aman';
  message: string;
  actionHint: string;
}

export interface PlatformUploadSchedule {
  platform: 'TikTok' | 'Instagram Reels' | 'YouTube Shorts';
  bestDays: string;
  bestTimes: string;
  frequency: string;
  assistantTip: string;
  suggestedNextSlotDate: string;
  suggestedTitle: string;
}

export interface UploadAssistantAdvice {
  assistantGreeting: string;
  reminders: UploadReminderItem[];
  platformSchedules: PlatformUploadSchedule[];
}

export interface CaptionSuggestionItem {
  platform: string;
  hookType: string;
  openingHook: string;
  fullCaption: string;
  ctaPrompt: string;
  hashtags: string[];
  whyItWorks: string;
}

export interface BestAudienceWindowItem {
  platform: string;
  peakDays: string;
  peakHoursWib: string;
  audienceBehavior: string;
  expectedReachTip: string;
}

export interface HighDemandContentAngle {
  titleIdea: string;
  format: string;
  whyHighAudience: string;
  hookAngle: string;
}

export interface CaptionUploadAdvice {
  captions: CaptionSuggestionItem[];
  highAudienceUploadAdvice: {
    bestAudienceWindows: BestAudienceWindowItem[];
    highDemandContentAngles: HighDemandContentAngle[];
    uploadChecklist: string[];
  };
}

export interface IdeaAutoScheduleSuggestion {
  idea: ContentIdea;
  recommendedPlatform: 'TikTok' | 'Instagram Reels' | 'YouTube Shorts';
  suggestedDate: string;
  suggestedDeadlineDate: string;
  suggestedTimeWib: string;
  weekLabel: string;
  monthKey: string;
  reason: string;
}


