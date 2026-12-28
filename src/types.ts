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
  | 'publishing'
  | 'planner'
  | 'performa'
  | 'growth-strategist'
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

export interface HookOption {
  style: string;
  text: string;
}

export const CONTENT_STYLES: string[] = [
  'Kuis & Tebak Cepat',
  'Tutorial / Whiteboard',
  'Eksperimen / Demo Nyata',
  'Roleplay / Dialog 2 Karakter',
  'Mitos vs Fakta / Komparasi',
  'Listicle / Top 3–5 Poin',
  'Bedah Kasus / Q&A',
  'Infografis Teks + Musik',
  'Lagu / Chant Hafalan',
  'Narasi Cerita Visual',
];

export interface GeneratedIdeaDraft {
  title: string;
  shortTitleOptions?: string[];
  mainTopic: string;
  targetAudience: string;
  hook: string;
  hookType?: string;
  hookOptions?: HookOption[];
  contentStyle?: string;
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

export type GrowthPeriodFilter = '7d' | '30d' | '90d' | 'all';

export interface CrossPlatformOpportunityItem {
  fromPlatform: string;
  toPlatform: string;
  angle: string;
  reason: string;
}

export interface ContentDoctorAuditItem {
  contentTitle: string;
  platform: string;
  diagnosticIssue: string;
  hookFix: string;
  narrativeAndDurationFix: string;
  ctaAndVisualFix: string;
  priority: 'Tinggi' | 'Sedang' | 'Rendah';
}

export interface GrowthPriorityItem {
  priorityRank: number;
  focusArea: string;
  whyItMatters: string;
  expectedSignal: string;
}

export interface GrowthPlan7DayItem {
  dayRange: string;
  action: string;
  deliverable: string;
  successMetric: string;
}

export interface GrowthPlan30DayItem {
  weekLabel: string;
  focus: string;
  actionPlan: string;
  targetKpi: string;
}

export interface NextContentPredictionItem {
  mainTopic: string;
  recommendedPlatform: 'YouTube Shorts' | 'Instagram Reels' | 'TikTok';
  format: string;
  estimatedDuration: string;
  titleOptions: string[];
  hookOptions: string[];
  contentOutline: string;
  visualDirection: string;
  whyPredictedToPerform: string;
  basisEvidence: string;
}

export interface GrowthStrategistReport {
  generatedAt: string;
  period: GrowthPeriodFilter;
  performanceAnalyst: {
    executiveSummary: string;
    periodComparison: string;
    bestPerformersSummary: string;
    lowestPerformersSummary: string;
    winningPatterns: string[];
    engagementAndReachTakeaway: string;
  };
  trafficFinder: {
    viewsOpportunitySummary: string;
    highReachThemes: string[];
    shareSavePatterns: string;
    trafficDropFactors: string[];
    crossPlatformOpportunities: CrossPlatformOpportunityItem[];
  };
  contentDoctor: {
    overallHookDiagnosis: string;
    narrativeAndPacingDiagnosis: string;
    ctaAndVisualDiagnosis: string;
    contentAudits: ContentDoctorAuditItem[];
  };
  growthAdvisor: {
    strategicDirection: string;
    postingCadenceAndTiming: string;
    formatVariations: string[];
    improvementPriorities: GrowthPriorityItem[];
    plan7Days: GrowthPlan7DayItem[];
    plan30Days: GrowthPlan30DayItem[];
  };
  nextContentPredictor: {
    rationaleSummary: string;
    predictions: NextContentPredictionItem[];
  };
}

export interface GrowthChatStructuredAnswer {
  dataFindings: string[];
  interpretation: string;
  possibleFactors: string[];
  concreteRecommendations: string[];
  actionPriorities: string[];
  successIndicators: string[];
  correlationNote: string;
}

export interface GrowthChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  structured?: GrowthChatStructuredAnswer;
}


