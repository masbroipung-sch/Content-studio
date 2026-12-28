import type {
  AudioAsset,
  ContentIdea,
  CurriculumAnalysis,
  IdeaAutoScheduleSuggestion,
  PlatformUploadSchedule,
  PlannerItem,
  PlannerStatus,
  ScriptProject,
  UploadAssistantAdvice,
  UploadReminderItem,
} from '../types';

export const UNSCHEDULED_DATE_SENTINEL = 'BELUM';
export const UNSCHEDULED_MONTH_KEY = 'BELUM';

export function isFixedScheduleDate(value?: string | null): boolean {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()));
}

export function formatPlannerDateLabel(
  value?: string | null,
  fallback = 'Belum ada tanggal',
): string {
  return isFixedScheduleDate(value) ? String(value).trim() : fallback;
}

export function computeWeekLabelFromDate(dateStr: string): string {
  if (!isFixedScheduleDate(dateStr)) return 'Belum Ditanggali';
  const day = Number(dateStr.slice(8, 10)) || 1;
  return `Minggu ${Math.min(4, Math.ceil(day / 7))}`;
}

export function isAutoScheduleNote(notes?: string | null): boolean {
  const n = (notes || '').trim();
  if (!n) return false;
  return (
    n.includes('[Jadwal Otomatis]') ||
    n.includes('Jadwal otomatis asisten:')
  );
}

export function isCaptionOrUploadScheduleNote(notes?: string | null): boolean {
  const n = (notes || '').trim();
  if (!n) return false;
  return (
    n.includes('[Caption') ||
    n.includes('[Diatur via Caption') ||
    n.includes('[Tanggal Upload') ||
    n.includes('[Saran Audiens Ramai]') ||
    n.includes('[TikTok') ||
    n.includes('[Instagram Reels') ||
    n.includes('[YouTube Shorts')
  );
}

export type ContentStatusTone =
  | 'neutral'
  | 'pink'
  | 'sky'
  | 'amber'
  | 'indigo'
  | 'violet'
  | 'emerald';

export const CONTENT_STATUS_TONES: Record<
  ContentStatusTone,
  { textClass: string; dotClass: string; badgeClass: string }
> = {
  neutral: {
    textClass: 'text-slate-600 dark:text-slate-400',
    dotClass: 'bg-slate-400 dark:bg-slate-500',
    badgeClass:
      'bg-slate-200/85 dark:bg-slate-700/85 text-slate-700 dark:text-slate-200',
  },
  pink: {
    textClass: 'text-sky-700 dark:text-sky-300',
    dotClass: 'bg-sky-500 dark:bg-pink-400',
    badgeClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  sky: {
    textClass: 'text-sky-700 dark:text-sky-300',
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  amber: {
    textClass: 'text-[#0F7682] dark:text-[#57C2CE]',
    dotClass: 'bg-[#0F7682] dark:bg-[#3CC0CE]',
    badgeClass: 'bg-[#0F7682]/12 text-[#0B5C66] dark:text-[#7CD8E1]',
  },
  indigo: {
    textClass: 'text-blue-700 dark:text-sky-300',
    dotClass: 'bg-blue-500 dark:bg-indigo-400',
    badgeClass: 'bg-blue-500/15 text-blue-800 dark:text-sky-200',
  },
  violet: {
    textClass: 'text-blue-700 dark:text-sky-300',
    dotClass: 'bg-blue-500 dark:bg-violet-400',
    badgeClass: 'bg-blue-500/15 text-blue-800 dark:text-sky-200',
  },
  emerald: {
    textClass: 'text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  },
};

export function plannerStatusToTone(status: PlannerStatus): ContentStatusTone {
  switch (status) {
    case 'Selesai Dipublikasikan':
      return 'emerald';
    case 'Editing':
      return 'pink';
    case 'Audio Selesai':
      return 'violet';
    case 'Penulisan Naskah':
      return 'amber';
    case 'Terjadwal':
      return 'sky';
    case 'Backlog':
    default:
      return 'neutral';
  }
}

export interface PlannerStatusMeta {
  value: PlannerStatus;
  label: string;
  dotClass: string;
  badgeClass: string;
  triggerClass: string;
  filterActiveClass: string;
  isDarkBadge?: boolean;
}

export const PLANNER_STATUS_META: Record<PlannerStatus, PlannerStatusMeta> = {
  Backlog: {
    value: 'Backlog',
    label: 'Backlog',
    dotClass: 'bg-slate-500 dark:bg-slate-400',
    badgeClass:
      'bg-slate-100/95 dark:bg-slate-700/75 text-slate-800 dark:text-slate-200 border border-slate-300/90 dark:border-slate-500/40 hover:bg-slate-200/80 dark:hover:bg-slate-700',
    triggerClass: 'border-slate-300/80 dark:border-slate-600/50 bg-slate-50/75 dark:bg-slate-800/70',
    filterActiveClass: 'bg-slate-700 dark:bg-slate-600 text-white shadow-sm',
  },
  Terjadwal: {
    value: 'Terjadwal',
    label: 'Terjadwal',
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    badgeClass:
      'bg-sky-100/95 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200 border border-sky-300/90 dark:border-sky-400/30 hover:bg-sky-200/75 dark:hover:bg-sky-500/30',
    triggerClass: 'border-sky-300/80 dark:border-sky-500/30 bg-sky-50/75 dark:bg-sky-900/30',
    filterActiveClass: 'bg-sky-600 text-white shadow-sm',
  },
  'Penulisan Naskah': {
    value: 'Penulisan Naskah',
    label: 'Penulisan Naskah',
    dotClass: 'bg-[#0F7682] dark:bg-[#3CC0CE]',
    badgeClass:
      'bg-[#E6F4F5] dark:bg-[#0F7682]/20 text-[#0B5C66] dark:text-[#7CD8E1] border border-[#B4DCE0] dark:border-[#25A4B2]/35 hover:bg-[#D5ECEE] dark:hover:bg-[#0F7682]/30',
    triggerClass: 'border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#EDF7F8] dark:bg-[#0F7682]/20',
    filterActiveClass: 'bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#0E1619] shadow-sm',
  },
  'Audio Selesai': {
    value: 'Audio Selesai',
    label: 'Audio Selesai',
    dotClass: 'bg-blue-500 dark:bg-violet-400',
    badgeClass:
      'bg-blue-100/95 dark:bg-blue-500/15 text-blue-900 dark:text-sky-200 border border-blue-300/90 dark:border-sky-400/30 hover:bg-violet-200/75 dark:hover:bg-[#0F7682]/30',
    triggerClass: 'border-blue-300/80 dark:border-violet-500/30 bg-blue-50/75 dark:bg-violet-900/30',
    filterActiveClass: 'bg-blue-600 text-white shadow-sm',
  },
  Editing: {
    value: 'Editing',
    label: 'Editing',
    dotClass: 'bg-sky-500 dark:bg-pink-400',
    badgeClass:
      'bg-sky-100/95 dark:bg-sky-500/15 text-sky-900 dark:text-sky-200 border border-sky-300/90 dark:border-sky-400/30 hover:bg-pink-200/75 dark:hover:bg-[#0B606B]/30',
    triggerClass: 'border-sky-300/80 dark:border-pink-500/30 bg-sky-50/75 dark:bg-pink-900/30',
    filterActiveClass: 'bg-sky-500 text-white shadow-sm',
  },
  'Selesai Dipublikasikan': {
    value: 'Selesai Dipublikasikan',
    label: 'Done / Finish',
    dotClass: 'bg-emerald-500',
    badgeClass:
      'bg-emerald-500 dark:bg-emerald-600 hover:bg-emerald-600 dark:hover:bg-emerald-500 text-white border border-emerald-600/30 shadow-xs shadow-emerald-500/20',
    triggerClass: 'border-emerald-300/90 dark:border-emerald-500/35 bg-emerald-50/85 dark:bg-emerald-900/35',
    filterActiveClass: 'bg-emerald-600 text-white shadow-sm',
    isDarkBadge: true,
  },
};

export function getPlannerStatusMeta(status: PlannerStatus): PlannerStatusMeta {
  return PLANNER_STATUS_META[status] || PLANNER_STATUS_META.Backlog;
}

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function getIndonesianDayName(date = new Date()): string {
  return INDONESIAN_DAYS[date.getDay()] || 'Hari ini';
}

export function getFormattedClockWib(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} WIB`;
}

function addDaysIso(baseDate: Date, days: number): string {
  const next = new Date(baseDate);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

const PLATFORM_PREFERRED_DAYS: Record<
  'TikTok' | 'Instagram Reels' | 'YouTube Shorts',
  { days: number[]; weekdayTime: string; weekendTime: string }
> = {
  TikTok: {
    days: [1, 3, 5, 6], // Senin, Rabu, Jumat, Sabtu
    weekdayTime: '16.30 WIB (Sepulang sekolah & sore)',
    weekendTime: '09.30 WIB (Santai pagi akhir pekan)',
  },
  'Instagram Reels': {
    days: [2, 4, 6, 0], // Selasa, Kamis, Sabtu, Minggu
    weekdayTime: '19.30 WIB (Orang tua & anak di rumah)',
    weekendTime: '09.00 WIB (Pagi akhir pekan)',
  },
  'YouTube Shorts': {
    days: [1, 4, 5, 0], // Senin, Kamis, Jumat, Minggu
    weekdayTime: '16.00 WIB (Waktu nonton sore)',
    weekendTime: '10.00 WIB (Pagi hingga menjelang siang)',
  },
};

function pickPlatformForIdea(
  idea: ContentIdea,
  idx: number,
): 'TikTok' | 'Instagram Reels' | 'YouTube Shorts' {
  const fmt = (idea.format || '').toLowerCase();
  const dur = (idea.estimatedDuration || '').toLowerCase();

  if (fmt.includes('storytelling') || fmt.includes('animasi')) {
    return idx % 2 === 0 ? 'Instagram Reels' : 'TikTok';
  }
  if (fmt.includes('panjang') || fmt.includes('konsep')) {
    return idx % 2 === 0 ? 'YouTube Shorts' : 'Instagram Reels';
  }
  if (dur.includes('detik') || fmt.includes('fakta') || fmt.includes('singkat')) {
    const cycle: ('TikTok' | 'YouTube Shorts' | 'Instagram Reels')[] = [
      'TikTok',
      'YouTube Shorts',
      'Instagram Reels',
    ];
    return cycle[idx % cycle.length];
  }
  const fallbackCycle: ('TikTok' | 'Instagram Reels' | 'YouTube Shorts')[] = [
    'TikTok',
    'Instagram Reels',
    'YouTube Shorts',
  ];
  return fallbackCycle[idx % fallbackCycle.length];
}

export interface IdeaScheduleInfo {
  isScheduled: boolean;
  hasScript: boolean;
  hasAudio: boolean;
  linkedPlan: PlannerItem | null;
  scheduleLabel: string;
  shortLabel: string;
  statusTone: ContentStatusTone;
  platformLabel: string;
}

function extractPlatformFromNotes(notes?: string): string {
  if (!notes) return '';
  const match = notes.match(/^\[([^\]]+)\]/);
  return match ? match[1].trim() : '';
}

export function getIdeaScheduleInfo(
  idea: ContentIdea,
  plannerItems: PlannerItem[],
  scripts: ScriptProject[] = [],
  audios: AudioAsset[] = [],
): IdeaScheduleInfo {
  const normalizedTitle = (idea.title || '').trim().toLowerCase();
  const linkedPlan =
    plannerItems.find((p) => p.ideaId === idea.id) ||
    plannerItems.find(
      (p) =>
        !p.ideaId &&
        normalizedTitle.length > 0 &&
        (p.title || '').trim().toLowerCase() === normalizedTitle,
    ) ||
    null;

  const matchingScripts = scripts.filter(
    (s) =>
      s.ideaId === idea.id ||
      (!s.ideaId &&
        normalizedTitle.length > 0 &&
        (s.title || '').trim().toLowerCase() === normalizedTitle),
  );
  const hasScript = matchingScripts.length > 0;
  const matchingScriptIds = new Set(matchingScripts.map((s) => s.id));

  const hasAudio = audios.some(
    (au) =>
      au.ideaId === idea.id ||
      (au.scriptId && matchingScriptIds.has(au.scriptId)) ||
      (!au.ideaId &&
        !au.scriptId &&
        normalizedTitle.length > 0 &&
        (au.title || '').trim().toLowerCase() === normalizedTitle),
  );

  if (linkedPlan) {
    const platformLabel = extractPlatformFromNotes(linkedPlan.notes);
    const meta = getPlannerStatusMeta(linkedPlan.status);
    const hasFixedDate = isFixedScheduleDate(linkedPlan.scheduledDate);
    return {
      isScheduled: true,
      hasScript,
      hasAudio,
      linkedPlan,
      scheduleLabel: hasFixedDate
        ? `${meta.label} · ${linkedPlan.scheduledDate}`
        : 'Tersedia di Jadwal · Belum bertanggal',
      shortLabel: hasFixedDate ? meta.label : 'Di Jadwal (Tanpa Tgl)',
      statusTone: plannerStatusToTone(linkedPlan.status),
      platformLabel,
    };
  }

  if (idea.status === 'completed') {
    return {
      isScheduled: false,
      hasScript,
      hasAudio,
      linkedPlan: null,
      scheduleLabel: 'Done / Finish',
      shortLabel: 'Done / Finish',
      statusTone: 'emerald',
      platformLabel: '',
    };
  }

  if (hasAudio) {
    return {
      isScheduled: false,
      hasScript: true,
      hasAudio: true,
      linkedPlan: null,
      scheduleLabel: 'Suara AI Siap · Belum Terjadwal',
      shortLabel: 'Suara Siap',
      statusTone: 'indigo',
      platformLabel: '',
    };
  }

  if (hasScript) {
    return {
      isScheduled: false,
      hasScript: true,
      hasAudio: false,
      linkedPlan: null,
      scheduleLabel: 'Naskah Siap · Belum Terjadwal',
      shortLabel: 'Naskah Siap',
      statusTone: 'sky',
      platformLabel: '',
    };
  }

  if (idea.status === 'in_production') {
    return {
      isScheduled: false,
      hasScript: false,
      hasAudio: false,
      linkedPlan: null,
      scheduleLabel: 'Dalam Proses · Belum Terjadwal',
      shortLabel: 'Dalam Proses',
      statusTone: 'amber',
      platformLabel: '',
    };
  }

  return {
    isScheduled: false,
    hasScript: false,
    hasAudio: false,
    linkedPlan: null,
    scheduleLabel: 'Belum Dikerjakan',
    shortLabel: 'Belum Dikerjakan',
    statusTone: 'neutral',
    platformLabel: '',
  };
}

export interface ContentStatusSummary {
  label: string;
  shortLabel: string;
  detail: string;
  tone: ContentStatusTone;
}

export interface AnalysisContentStatus extends ContentStatusSummary {
  hasBeenUsed: boolean;
  ideaCount: number;
  scriptCount: number;
  audioCount: number;
  scheduledCount: number;
  completedCount: number;
}

export function getAnalysisContentStatus(
  analysis: CurriculumAnalysis,
  ideas: ContentIdea[],
  plannerItems: PlannerItem[],
  scripts: ScriptProject[],
  audios: AudioAsset[],
): AnalysisContentStatus {
  const linkedIdeas = ideas.filter((i) => i.analysisId === analysis.id);
  const linkedIdeaIds = new Set(linkedIdeas.map((i) => i.id));

  const linkedPlans = plannerItems.filter(
    (p) => p.analysisId === analysis.id || (p.ideaId && linkedIdeaIds.has(p.ideaId)),
  );
  const linkedScripts = scripts.filter(
    (s) => s.analysisId === analysis.id || (s.ideaId && linkedIdeaIds.has(s.ideaId)),
  );
  const linkedScriptIds = new Set(linkedScripts.map((s) => s.id));
  const linkedAudios = audios.filter(
    (au) =>
      (au.scriptId && linkedScriptIds.has(au.scriptId)) ||
      (au.ideaId && linkedIdeaIds.has(au.ideaId)),
  );

  const completedCount = linkedPlans.filter(
    (p) => p.status === 'Selesai Dipublikasikan',
  ).length;
  const scheduledCount = linkedPlans.length;
  const scriptCount = linkedScripts.length;
  const audioCount = linkedAudios.length;
  const ideaCount = linkedIdeas.length;

  const countsParts = [
    ideaCount > 0 ? `${ideaCount} ide` : '',
    scriptCount > 0 ? `${scriptCount} naskah` : '',
    audioCount > 0 ? `${audioCount} audio` : '',
    scheduledCount > 0 ? `${scheduledCount} jadwal` : '',
  ].filter(Boolean);
  const detail = countsParts.length > 0 ? countsParts.join(' · ') : 'Belum diturunkan ke Bank Ide';

  if (completedCount > 0) {
    const label =
      completedCount >= Math.max(scheduledCount, ideaCount)
        ? `Done / Finish (${completedCount} selesai)`
        : `Sudah Dipakai · ${completedCount} Selesai`;
    return {
      label,
      shortLabel: 'Done / Finish',
      detail,
      tone: 'emerald',
      hasBeenUsed: true,
      ideaCount,
      scriptCount,
      audioCount,
      scheduledCount,
      completedCount,
    };
  }

  if (scheduledCount > 0) {
    return {
      label: `Sudah Terjadwal (${scheduledCount} jadwal)`,
      shortLabel: `${scheduledCount} Terjadwal`,
      detail,
      tone: 'violet',
      hasBeenUsed: true,
      ideaCount,
      scriptCount,
      audioCount,
      scheduledCount,
      completedCount,
    };
  }

  if (audioCount > 0) {
    return {
      label: `Suara AI Siap (${audioCount})`,
      shortLabel: `${audioCount} Suara Siap`,
      detail,
      tone: 'indigo',
      hasBeenUsed: true,
      ideaCount,
      scriptCount,
      audioCount,
      scheduledCount,
      completedCount,
    };
  }

  if (scriptCount > 0) {
    return {
      label: `Sudah Ada ${scriptCount} Naskah`,
      shortLabel: `${scriptCount} Naskah`,
      detail,
      tone: 'sky',
      hasBeenUsed: true,
      ideaCount,
      scriptCount,
      audioCount,
      scheduledCount,
      completedCount,
    };
  }

  if (ideaCount > 0) {
    return {
      label: `Sudah Ada ${ideaCount} Ide`,
      shortLabel: `${ideaCount} Ide`,
      detail,
      tone: 'pink',
      hasBeenUsed: true,
      ideaCount,
      scriptCount,
      audioCount,
      scheduledCount,
      completedCount,
    };
  }

  return {
    label: 'Belum Dipakai',
    shortLabel: 'Belum Dipakai',
    detail,
    tone: 'neutral',
    hasBeenUsed: false,
    ideaCount: 0,
    scriptCount: 0,
    audioCount: 0,
    scheduledCount: 0,
    completedCount: 0,
  };
}

export interface ScriptContentStatus extends ContentStatusSummary {
  hasAudio: boolean;
  audioCount: number;
  linkedPlan: PlannerItem | null;
}

export function getScriptContentStatus(
  script: ScriptProject,
  plannerItems: PlannerItem[],
  audios: AudioAsset[],
): ScriptContentStatus {
  const normalizedTitle = (script.title || '').trim().toLowerCase();
  const linkedPlan =
    plannerItems.find(
      (p) =>
        (script.plannerId && p.id === script.plannerId) ||
        (script.ideaId && p.ideaId === script.ideaId) ||
        (normalizedTitle.length > 0 &&
          (p.title || '').trim().toLowerCase() === normalizedTitle),
    ) || null;

  const linkedAudios = audios.filter(
    (au) =>
      au.scriptId === script.id ||
      (script.ideaId && au.ideaId === script.ideaId) ||
      (!au.scriptId &&
        normalizedTitle.length > 0 &&
        (au.title || '').trim().toLowerCase() === normalizedTitle),
  );
  const audioCount = linkedAudios.length;
  const hasAudio = audioCount > 0;
  const hasNarration = script.narrationText.trim().length > 0;

  if (linkedPlan) {
    const meta = getPlannerStatusMeta(linkedPlan.status);
    const tone = plannerStatusToTone(linkedPlan.status);
    const dateLabel = formatPlannerDateLabel(linkedPlan.scheduledDate, 'Belum bertanggal');
    if (linkedPlan.status === 'Selesai Dipublikasikan') {
      return {
        label: isFixedScheduleDate(linkedPlan.scheduledDate)
          ? `Done / Finish · ${linkedPlan.scheduledDate}`
          : 'Done / Finish',
        shortLabel: 'Done / Finish',
        detail: hasAudio ? `Suara AI ✓ (${audioCount})` : 'Terpublikasi',
        tone,
        hasAudio,
        audioCount,
        linkedPlan,
      };
    }
    return {
      label: hasAudio
        ? `${meta.label} · Suara AI ✓ · ${dateLabel}`
        : `${meta.label} · ${dateLabel}`,
      shortLabel: hasAudio ? `${meta.label} · Suara ✓` : meta.label,
      detail: dateLabel,
      tone,
      hasAudio,
      audioCount,
      linkedPlan,
    };
  }

  if (hasAudio) {
    return {
      label: `Suara AI Siap (${audioCount}) · Belum Terjadwal`,
      shortLabel: 'Suara AI Siap',
      detail: `${audioCount} rekaman suara tersimpan`,
      tone: 'indigo',
      hasAudio: true,
      audioCount,
      linkedPlan: null,
    };
  }

  if (hasNarration) {
    return {
      label: 'Naskah Siap · Belum Ada Suara',
      shortLabel: 'Belum Ada Suara',
      detail: 'Belum dibuatkan suara AI',
      tone: 'sky',
      hasAudio: false,
      audioCount: 0,
      linkedPlan: null,
    };
  }

  return {
    label: 'Draf Naskah · Belum Lengkap',
    shortLabel: 'Draf Naskah',
    detail: 'Narasi belum ditulis',
    tone: 'amber',
    hasAudio: false,
    audioCount: 0,
    linkedPlan: null,
  };
}

export interface AudioContentStatus extends ContentStatusSummary {
  linkedPlan: PlannerItem | null;
}

export function getAudioContentStatus(
  audio: AudioAsset,
  plannerItems: PlannerItem[],
  scripts: ScriptProject[],
): AudioContentStatus {
  const normalizedTitle = (audio.title || '').trim().toLowerCase();
  const linkedScript = audio.scriptId
    ? scripts.find((s) => s.id === audio.scriptId)
    : undefined;
  const targetIdeaId = audio.ideaId || linkedScript?.ideaId || '';
  const targetPlannerId = audio.plannerId || linkedScript?.plannerId || '';

  const linkedPlan =
    plannerItems.find(
      (p) =>
        (targetPlannerId && p.id === targetPlannerId) ||
        (targetIdeaId && p.ideaId === targetIdeaId) ||
        (normalizedTitle.length > 0 &&
          (p.title || '').trim().toLowerCase() === normalizedTitle),
    ) || null;

  if (linkedPlan) {
    const meta = getPlannerStatusMeta(linkedPlan.status);
    const dateLabel = formatPlannerDateLabel(linkedPlan.scheduledDate, 'Belum bertanggal');
    return {
      label: `${meta.label} · ${dateLabel}`,
      shortLabel: meta.label,
      detail: dateLabel,
      tone: plannerStatusToTone(linkedPlan.status),
      linkedPlan,
    };
  }

  return {
    label: 'Suara AI Siap · Belum Terjadwal',
    shortLabel: 'Audio Siap',
    detail: 'Siap masuk Caption & Jadwal Upload',
    tone: 'indigo',
    linkedPlan: null,
  };
}

export interface PlannerProductionSummary {
  hasScript: boolean;
  hasAudio: boolean;
  label: string;
  tone: ContentStatusTone;
}

export function findLinkedScriptForPlannerItem(
  plan: PlannerItem,
  scripts: ScriptProject[],
): ScriptProject | null {
  const byPlannerId = scripts.find((s) => s.plannerId && s.plannerId === plan.id);
  if (byPlannerId) return byPlannerId;
  if (plan.ideaId) {
    const byIdeaId = scripts.find((s) => s.ideaId && s.ideaId === plan.ideaId);
    if (byIdeaId) return byIdeaId;
  }
  const normalizedTitle = normalizeScheduleTitle(plan.title);
  if (!normalizedTitle) return null;
  return (
    scripts.find((s) => normalizeScheduleTitle(s.title) === normalizedTitle) || null
  );
}

export function findLinkedScriptForPost(
  post:
    | {
        title?: string;
        linkedScriptId?: string;
        linkedPlannerId?: string;
        linkedIdeaId?: string;
      }
    | undefined,
  plannerItems: PlannerItem[],
  scripts: ScriptProject[],
): ScriptProject | null {
  if (!post) return null;
  if (post.linkedScriptId) {
    const byId = scripts.find((s) => s.id === post.linkedScriptId);
    if (byId) return byId;
  }
  if (post.linkedPlannerId) {
    const plan = plannerItems.find((p) => p.id === post.linkedPlannerId);
    if (plan) {
      const fromPlan = findLinkedScriptForPlannerItem(plan, scripts);
      if (fromPlan) return fromPlan;
    }
    const byPlannerId = scripts.find((s) => s.plannerId === post.linkedPlannerId);
    if (byPlannerId) return byPlannerId;
  }
  if (post.linkedIdeaId) {
    const byIdeaId = scripts.find((s) => s.ideaId === post.linkedIdeaId);
    if (byIdeaId) return byIdeaId;
  }
  const normalizedTitle = normalizeScheduleTitle(post.title);
  if (!normalizedTitle) return null;
  return (
    scripts.find((s) => normalizeScheduleTitle(s.title) === normalizedTitle) || null
  );
}

export function getPlannerProductionSummary(
  plan: PlannerItem,
  scripts: ScriptProject[],
  audios: AudioAsset[],
): PlannerProductionSummary {
  const normalizedTitle = (plan.title || '').trim().toLowerCase();
  const linkedScript = findLinkedScriptForPlannerItem(plan, scripts);
  const linkedAudio = audios.find(
    (au) =>
      au.plannerId === plan.id ||
      (linkedScript && au.scriptId === linkedScript.id) ||
      (plan.ideaId && au.ideaId === plan.ideaId) ||
      (normalizedTitle.length > 0 &&
        (au.title || '').trim().toLowerCase() === normalizedTitle),
  );

  const hasScript = Boolean(linkedScript && linkedScript.narrationText.trim().length > 0);
  const hasAudio = Boolean(linkedAudio);

  if (plan.status === 'Selesai Dipublikasikan') {
    return {
      hasScript,
      hasAudio,
      label: hasScript && hasAudio ? 'Naskah ✓ · Suara ✓' : 'Selesai dipublikasikan',
      tone: 'emerald',
    };
  }
  if (hasScript && hasAudio) {
    return { hasScript: true, hasAudio: true, label: 'Naskah ✓ · Suara ✓', tone: 'indigo' };
  }
  if (hasScript) {
    return { hasScript: true, hasAudio: false, label: 'Naskah ✓ · Belum ada suara', tone: 'sky' };
  }
  if (hasAudio) {
    return { hasScript: false, hasAudio: true, label: 'Suara ✓', tone: 'violet' };
  }
  return { hasScript: false, hasAudio: false, label: 'Belum ada naskah', tone: 'neutral' };
}

export function getTitleQuickStatus(
  rawTitle: string,
  plannerItems: PlannerItem[],
  scripts: ScriptProject[],
  audios: AudioAsset[],
  ideas: ContentIdea[] = [],
): ContentStatusSummary | null {
  const normalizedTitle = rawTitle.trim().toLowerCase();
  if (!normalizedTitle) return null;

  const matchedPlan = plannerItems.find(
    (p) => (p.title || '').trim().toLowerCase() === normalizedTitle,
  );
  if (matchedPlan) {
    const meta = getPlannerStatusMeta(matchedPlan.status);
    const dateLabel = formatPlannerDateLabel(matchedPlan.scheduledDate, 'Belum bertanggal');
    return {
      label: `${meta.label} · ${dateLabel}`,
      shortLabel: meta.label,
      detail: dateLabel,
      tone: plannerStatusToTone(matchedPlan.status),
    };
  }

  const matchedAudio = audios.find(
    (au) => (au.title || '').trim().toLowerCase() === normalizedTitle,
  );
  if (matchedAudio) {
    return {
      label: 'Suara AI Siap · Belum Terjadwal',
      shortLabel: 'Suara Siap',
      detail: `${matchedAudio.voiceName} · ${matchedAudio.durationSec}s`,
      tone: 'indigo',
    };
  }

  const matchedScript = scripts.find(
    (s) => (s.title || '').trim().toLowerCase() === normalizedTitle,
  );
  if (matchedScript) {
    return getScriptContentStatus(matchedScript, plannerItems, audios);
  }

  const matchedIdea = ideas.find(
    (i) => (i.title || '').trim().toLowerCase() === normalizedTitle,
  );
  if (matchedIdea) {
    const info = getIdeaScheduleInfo(matchedIdea, plannerItems, scripts, audios);
    return {
      label: info.scheduleLabel,
      shortLabel: info.shortLabel,
      detail: matchedIdea.format,
      tone: info.statusTone,
    };
  }

  return null;
}

export function buildIdeaAutoScheduleSuggestions(
  ideas: ContentIdea[],
  plannerItems: PlannerItem[],
  scripts: ScriptProject[] = [],
): IdeaAutoScheduleSuggestion[] {
  const occupiedDates = new Set(
    plannerItems.map((p) => p.scheduledDate).filter((d) => isFixedScheduleDate(d)),
  );

  // Only include ideas that are NOT yet in plannerItems
  const unscheduledIdeas = ideas.filter(
    (idea) => !getIdeaScheduleInfo(idea, plannerItems, scripts).isScheduled,
  );

  const today = new Date();
  let searchOffset = 0;

  return unscheduledIdeas.map((idea, idx) => {
    const recommendedPlatform = pickPlatformForIdea(idea, idx);
    const pref = PLATFORM_PREFERRED_DAYS[recommendedPlatform];

    let chosenDate = addDaysIso(today, searchOffset);
    let chosenDayIdx = today.getDay();

    // Find next conflict-free slot matching preferred days (or any free day within 30 days)
    for (let step = searchOffset; step < searchOffset + 35; step++) {
      const candidate = new Date(today);
      candidate.setDate(candidate.getDate() + step);
      const iso = candidate.toISOString().slice(0, 10);
      const dayOfWeek = candidate.getDay();

      if (!occupiedDates.has(iso) && (pref.days.includes(dayOfWeek) || step >= searchOffset + 10)) {
        chosenDate = iso;
        chosenDayIdx = dayOfWeek;
        occupiedDates.add(iso);
        searchOffset = step + 1;
        break;
      }
    }

    const isWeekend = chosenDayIdx === 0 || chosenDayIdx === 6;
    const suggestedTimeWib = isWeekend ? pref.weekendTime : pref.weekdayTime;
    const dayName = INDONESIAN_DAYS[chosenDayIdx] || 'Hari ini';

    const dayNum = Number(chosenDate.slice(8, 10)) || 1;
    const weekLabel = `Minggu ${Math.min(4, Math.ceil(dayNum / 7))}`;
    const monthKey = chosenDate.slice(0, 7);

    // Production deadline 1 day prior (or same day if scheduled today)
    const todayIso = today.toISOString().slice(0, 10);
    let suggestedDeadlineDate = chosenDate;
    if (chosenDate > todayIso) {
      const d = new Date(`${chosenDate}T00:00:00`);
      d.setDate(d.getDate() - 1);
      suggestedDeadlineDate = d.toISOString().slice(0, 10);
    }

    return {
      idea,
      recommendedPlatform,
      suggestedDate: chosenDate,
      suggestedDeadlineDate,
      suggestedTimeWib,
      weekLabel,
      monthKey,
      reason: `Disarankan tayang ${dayName} (${suggestedTimeWib}) di ${recommendedPlatform} karena format "${idea.format}" cocok menjangkau audiens aktif tanpa bentrok jadwal lain.`,
    };
  });
}

export function buildLocalAssistantAdvice(
  displayName: string,
  plannerItems: PlannerItem[],
  weeklyTarget: number,
): UploadAssistantAdvice {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const tomorrowIso = addDaysIso(now, 1);
  const dayIdx = now.getDay();
  const isWeekend = dayIdx === 0 || dayIdx === 6;
  const dayName = getIndonesianDayName(now);

  const activeItems = plannerItems.filter((p) => p.status !== 'Selesai Dipublikasikan');
  const dueSoon = activeItems.filter(
    (p) => isFixedScheduleDate(p.deadlineDate) && p.deadlineDate <= tomorrowIso,
  );
  const readyToEditOrPost = activeItems.filter(
    (p) => p.status === 'Audio Selesai' || p.status === 'Editing',
  );

  const currentMonth = todayIso.slice(0, 7);
  const monthActiveCount = plannerItems.filter((p) => p.monthKey === currentMonth).length;

  const reminders: UploadReminderItem[] = [];

  if (dueSoon.length > 0) {
    reminders.push({
      urgency: 'penting',
      message: `Pengingat batas waktu: "${dueSoon[0].title}" jatuh tempo pada ${dueSoon[0].deadlineDate}. Yuk selesaikan sebelum jam tayang utama!`,
      actionHint: `${dueSoon.length} konten mendekati deadline`,
    });
  }

  if (readyToEditOrPost.length > 0) {
    reminders.push({
      urgency: 'saran',
      message: `Ada ${readyToEditOrPost.length} konten berstatus "${readyToEditOrPost[0].status}" (${readyToEditOrPost[0].title}). Cocok langsung dipersiapkan untuk slot upload hari ini!`,
      actionHint: 'Siap finishing & upload',
    });
  }

  if (monthActiveCount < weeklyTarget) {
    reminders.push({
      urgency: 'saran',
      message: `Jadwal bulan ini baru ${monthActiveCount} item dari target mingguan ${weeklyTarget} video. Tambahkan minimal 1 jadwal untuk TikTok, IG Reels, atau Shorts minggu ini.`,
      actionHint: 'Slot mingguan masih longgar',
    });
  } else {
    reminders.push({
      urgency: 'aman',
      message: `Target produksi kamu berada di jalur yang baik (${monthActiveCount} item bulan ini). Pertahankan konsistensi jam tayang agar algoritma terus mendorong kontenmu.`,
      actionHint: 'Ritme upload terjaga',
    });
  }

  reminders.push({
    urgency: 'saran',
    message: isWeekend
      ? `Hari ${dayName} adalah akhir pekan: orang tua dan siswa SD aktif menonton di pagi hari (08.30–10.30 WIB) dan malam (19.00–21.00 WIB).`
      : `Hari ${dayName} adalah hari sekolah: waktu emas audiens SD & orang tua adalah sepulang sekolah (16.00–17.30 WIB) serta waktu belajar santai malam (19.30–21.00 WIB).`,
    actionHint: `Prime time ${dayName}`,
  });

  const assistantGreeting =
    dueSoon.length > 0
      ? `Halo ${displayName}, ini pengingat asistenmu untuk hari ${dayName}: ada ${dueSoon.length} konten yang batas waktunya sudah dekat (${dueSoon[0].title}). Utamakan finishing hari ini supaya bisa tayang di jam ramai!`
      : `Halo ${displayName}! Hari ${dayName} siap untuk menjadwalkan konten edukasi terbaikmu. Berikut saran jadwal tayang TikTok, Instagram Reels, dan YouTube Shorts agar jangkauan penonton makin maksimal.`;

  const platformSchedules: PlatformUploadSchedule[] = [
    {
      platform: 'TikTok',
      bestDays: 'Senin, Rabu, Jumat, Sabtu',
      bestTimes: isWeekend ? '09.00–10.30 & 19.30–21.00 WIB' : '16.00–17.30 & 19.30–21.00 WIB',
      frequency: '4–5x per minggu',
      assistantTip:
        'Pasang judul singkat ber-hook kuat di 2 detik pertama pada sampul teks, lalu balas komentar penonton dengan video lanjutan untuk mendongkrak FYP.',
      suggestedNextSlotDate: todayIso,
      suggestedTitle: 'Ternyata Cara Hitung Ini Kebalik?!',
    },
    {
      platform: 'Instagram Reels',
      bestDays: 'Selasa, Kamis, Sabtu, Minggu',
      bestTimes: isWeekend ? '08.30–10.00 & 19.00–20.30 WIB' : '12.00–13.00 & 19.00–20.30 WIB',
      frequency: '3–4x per minggu',
      assistantTip:
        'Orang tua sering mencari materi belajar di IG Reels untuk disimpan (Save). Buat judul singkat yang jelas keunikannya lalu ajak share ke grup orang tua.',
      suggestedNextSlotDate: tomorrowIso,
      suggestedTitle: 'Coba Trik 10 Detik Ini ke Anak!',
    },
    {
      platform: 'YouTube Shorts',
      bestDays: 'Senin, Kamis, Jumat, Minggu',
      bestTimes: isWeekend ? '09.00–11.00 & 18.30–20.30 WIB' : '15.30–17.00 & 19.00–21.00 WIB',
      frequency: '3–5x per minggu',
      assistantTip:
        'Gunakan judul singkat yang memancing rasa penasaran + kata kunci pencarian (maks 5–7 kata) agar ramai ditonton berminggu-minggu lewat YouTube Search.',
      suggestedNextSlotDate: addDaysIso(now, 2),
      suggestedTitle: 'Kok Bisa Hujan Naik ke Langit?',
    },
  ];

  return {
    assistantGreeting,
    reminders,
    platformSchedules,
  };
}

export function normalizeScheduleTitle(title: string | undefined | null): string {
  return String(title || '')
    .toLowerCase()
    .replace(/['"`“”’!?,.:;()[\]{}\-—–/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findDuplicatePlannerItems(
  plannerItems: PlannerItem[],
  candidate: { ideaId?: string; title?: string },
): PlannerItem[] {
  const cleanIdeaId = (candidate.ideaId || '').trim();
  const normalizedTitle = normalizeScheduleTitle(candidate.title);
  if (!cleanIdeaId && !normalizedTitle) return [];

  return plannerItems.filter((item) => {
    if (cleanIdeaId && item.ideaId && item.ideaId === cleanIdeaId) {
      return true;
    }
    if (normalizedTitle && normalizeScheduleTitle(item.title) === normalizedTitle) {
      return true;
    }
    return false;
  });
}

export function findLinkedPlannerItemsForScript(
  plannerItems: PlannerItem[],
  params: {
    plannerId?: string;
    previousPlannerId?: string;
    ideaId?: string;
    previousScriptTitle?: string;
    linkedIdeaTitle?: string;
  },
): PlannerItem[] {
  const targetPlannerId = (params.plannerId || params.previousPlannerId || '').trim();
  const targetIdeaId = (params.ideaId || '').trim();
  const prevScriptTitleNorm = normalizeScheduleTitle(params.previousScriptTitle);
  const linkedIdeaTitleNorm = normalizeScheduleTitle(params.linkedIdeaTitle);

  return plannerItems.filter((p) => {
    if (targetPlannerId && p.id === targetPlannerId) return true;
    if (targetIdeaId && p.ideaId === targetIdeaId) return true;
    if (!p.ideaId) {
      const pTitleNorm = normalizeScheduleTitle(p.title);
      if (pTitleNorm && prevScriptTitleNorm && pTitleNorm === prevScriptTitleNorm) return true;
      if (pTitleNorm && linkedIdeaTitleNorm && pTitleNorm === linkedIdeaTitleNorm) return true;
    }
    return false;
  });
}

const PLANNER_STATUS_RANK: Record<PlannerStatus, number> = {
  Backlog: 1,
  Terjadwal: 2,
  'Penulisan Naskah': 3,
  'Audio Selesai': 4,
  Editing: 5,
  'Selesai Dipublikasikan': 6,
};

export function pickHigherPlannerStatus(statuses: PlannerStatus[]): PlannerStatus {
  let best: PlannerStatus = statuses[0] || 'Terjadwal';
  let bestRank = PLANNER_STATUS_RANK[best] || 0;
  for (const st of statuses) {
    const rank = PLANNER_STATUS_RANK[st] || 0;
    if (rank > bestRank) {
      best = st;
      bestRank = rank;
    }
  }
  return best;
}

export function groupDuplicatePlannerItems(plannerItems: PlannerItem[]): PlannerItem[][] {
  if (plannerItems.length < 2) return [];
  const visited = new Set<number>();
  const groups: PlannerItem[][] = [];

  for (let i = 0; i < plannerItems.length; i++) {
    if (visited.has(i)) continue;
    const queue = [i];
    visited.add(i);
    const group: PlannerItem[] = [];

    while (queue.length > 0) {
      const idx = queue.shift()!;
      const cur = plannerItems[idx];
      group.push(cur);

      const curIdeaId = (cur.ideaId || '').trim();
      const curTitle = normalizeScheduleTitle(cur.title);

      for (let j = 0; j < plannerItems.length; j++) {
        if (visited.has(j)) continue;
        const other = plannerItems[j];
        const otherIdeaId = (other.ideaId || '').trim();
        const otherTitle = normalizeScheduleTitle(other.title);

        const sameIdea = Boolean(curIdeaId && otherIdeaId && curIdeaId === otherIdeaId);
        const sameTitle = Boolean(curTitle && otherTitle && curTitle === otherTitle);
        if (sameIdea || sameTitle) {
          visited.add(j);
          queue.push(j);
        }
      }
    }

    if (group.length > 1) {
      groups.push(group);
    }
  }

  return groups;
}

function getPlannerTimestampMs(item: PlannerItem): number {
  const raw = item.updatedAt || item.createdAt;
  if (!raw) return 0;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof raw === 'object' && raw !== null) {
    const rec = raw as { seconds?: number; toMillis?: () => number };
    if (typeof rec.toMillis === 'function') return rec.toMillis();
    if (typeof rec.seconds === 'number') return rec.seconds * 1000;
  }
  return 0;
}

export function scorePlannerAuthority(
  item: PlannerItem,
  uploadDateByPlannerId?: Map<string, string>,
): number {
  const hasUploadOverride = Boolean(
    uploadDateByPlannerId && isFixedScheduleDate(uploadDateByPlannerId.get(item.id)),
  );
  const hasFixed = isFixedScheduleDate(item.scheduledDate);
  if (hasUploadOverride) return 5;
  if (hasFixed && isCaptionOrUploadScheduleNote(item.notes)) return 4;
  if (hasFixed && !isAutoScheduleNote(item.notes)) return 3;
  if (hasFixed) return 2;
  return 1;
}

export function resolveDuplicateScheduleGroup(
  group: PlannerItem[],
  options?: {
    uploadDateByPlannerId?: Map<string, string>;
    uploadDateByIdeaId?: Map<string, string>;
    uploadDateByTitle?: Map<string, string>;
    referencedPlannerIds?: Set<string>;
  },
): {
  survivor: PlannerItem;
  duplicatesToRemove: PlannerItem[];
  resolvedDate: string;
  resolvedDeadline: string;
  resolvedWeekLabel: string;
  resolvedMonthKey: string;
  resolvedStatus: PlannerStatus;
  resolvedIdeaId: string;
  resolvedAnalysisId: string;
  resolvedNotes: string;
} {
  const ranked = [...group].sort((a, b) => {
    const diff =
      scorePlannerAuthority(b, options?.uploadDateByPlannerId) -
      scorePlannerAuthority(a, options?.uploadDateByPlannerId);
    if (diff !== 0) return diff;
    return getPlannerTimestampMs(b) - getPlannerTimestampMs(a);
  });

  const authoritativeItem = ranked[0];

  // Prefer keeping the doc ID referenced by scripts/audios/publishing posts so links stay intact
  const survivor =
    group.find((item) => options?.referencedPlannerIds?.has(item.id)) || authoritativeItem;
  const duplicatesToRemove = group.filter((item) => item.id !== survivor.id);

  // Check if Publishing Post/Job has an explicit fixed upload date
  let explicitUploadDate = '';
  for (const item of group) {
    const d = options?.uploadDateByPlannerId?.get(item.id);
    if (isFixedScheduleDate(d)) {
      explicitUploadDate = d!;
      break;
    }
  }
  if (!explicitUploadDate) {
    const ideaKey = group.map((g) => g.ideaId).find(Boolean) || '';
    const d = ideaKey ? options?.uploadDateByIdeaId?.get(ideaKey) : '';
    if (isFixedScheduleDate(d)) explicitUploadDate = d!;
  }
  if (!explicitUploadDate) {
    const titleKey = normalizeScheduleTitle(authoritativeItem.title);
    const d = titleKey ? options?.uploadDateByTitle?.get(titleKey) : '';
    if (isFixedScheduleDate(d)) explicitUploadDate = d!;
  }

  const resolvedDate = explicitUploadDate || authoritativeItem.scheduledDate || UNSCHEDULED_DATE_SENTINEL;
  const resolvedDeadline = isFixedScheduleDate(resolvedDate)
    ? resolvedDate
    : UNSCHEDULED_DATE_SENTINEL;
  const resolvedWeekLabel = isFixedScheduleDate(resolvedDate)
    ? computeWeekLabelFromDate(resolvedDate)
    : 'Belum Ditanggali';
  const resolvedMonthKey = isFixedScheduleDate(resolvedDate)
    ? resolvedDate.slice(0, 7)
    : UNSCHEDULED_MONTH_KEY;

  const resolvedStatus = pickHigherPlannerStatus(group.map((g) => g.status));
  const resolvedIdeaId = group.map((g) => g.ideaId).find(Boolean) || '';
  const resolvedAnalysisId = group.map((g) => g.analysisId).find(Boolean) || '';

  const noteCandidates = ranked
    .map((g) => (g.notes || '').trim())
    .filter((n) => n.length > 0 && !(isFixedScheduleDate(resolvedDate) && isAutoScheduleNote(n)));
  const resolvedNotes = Array.from(new Set(noteCandidates)).join('\n').slice(0, 1500);

  return {
    survivor,
    duplicatesToRemove,
    resolvedDate,
    resolvedDeadline,
    resolvedWeekLabel,
    resolvedMonthKey,
    resolvedStatus,
    resolvedIdeaId,
    resolvedAnalysisId,
    resolvedNotes,
  };
}



