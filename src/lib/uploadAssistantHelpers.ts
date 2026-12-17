import type {
  ContentIdea,
  IdeaAutoScheduleSuggestion,
  PlatformUploadSchedule,
  PlannerItem,
  PlannerStatus,
  ScriptProject,
  UploadAssistantAdvice,
  UploadReminderItem,
} from '../types';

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
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    badgeClass:
      'bg-amber-100/95 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300/90 dark:border-amber-400/30 hover:bg-amber-200/75 dark:hover:bg-amber-500/30',
    triggerClass: 'border-amber-300/80 dark:border-amber-500/30 bg-amber-50/75 dark:bg-amber-900/30',
    filterActiveClass: 'bg-amber-500 text-slate-950 dark:text-slate-950 shadow-sm',
  },
  'Audio Selesai': {
    value: 'Audio Selesai',
    label: 'Audio Selesai',
    dotClass: 'bg-violet-500 dark:bg-violet-400',
    badgeClass:
      'bg-violet-100/95 dark:bg-violet-500/20 text-violet-900 dark:text-violet-200 border border-violet-300/90 dark:border-violet-400/30 hover:bg-violet-200/75 dark:hover:bg-violet-500/30',
    triggerClass: 'border-violet-300/80 dark:border-violet-500/30 bg-violet-50/75 dark:bg-violet-900/30',
    filterActiveClass: 'bg-violet-600 text-white shadow-sm',
  },
  Editing: {
    value: 'Editing',
    label: 'Editing',
    dotClass: 'bg-pink-500 dark:bg-pink-400',
    badgeClass:
      'bg-pink-100/95 dark:bg-pink-500/20 text-pink-900 dark:text-pink-200 border border-pink-300/90 dark:border-pink-400/30 hover:bg-pink-200/75 dark:hover:bg-pink-500/30',
    triggerClass: 'border-pink-300/80 dark:border-pink-500/30 bg-pink-50/75 dark:bg-pink-900/30',
    filterActiveClass: 'bg-pink-500 text-white shadow-sm',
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
  linkedPlan: PlannerItem | null;
  scheduleLabel: string;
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

  const hasScript = scripts.some(
    (s) =>
      s.ideaId === idea.id ||
      (!s.ideaId &&
        normalizedTitle.length > 0 &&
        (s.title || '').trim().toLowerCase() === normalizedTitle),
  );

  if (linkedPlan) {
    const platformLabel = extractPlatformFromNotes(linkedPlan.notes);
    const statusLabel =
      linkedPlan.status === 'Selesai Dipublikasikan' ? 'Done / Finish' : linkedPlan.status;
    return {
      isScheduled: true,
      hasScript,
      linkedPlan,
      scheduleLabel: `${statusLabel} · ${linkedPlan.scheduledDate}`,
      platformLabel,
    };
  }

  if (hasScript || idea.status === 'in_production') {
    return {
      isScheduled: false,
      hasScript,
      linkedPlan: null,
      scheduleLabel: hasScript ? 'Naskah Siap · Belum Terjadwal' : 'Belum Terjadwal',
      platformLabel: '',
    };
  }

  return {
    isScheduled: false,
    hasScript: false,
    linkedPlan: null,
    scheduleLabel: 'Belum Terjadwal',
    platformLabel: '',
  };
}

export function buildIdeaAutoScheduleSuggestions(
  ideas: ContentIdea[],
  plannerItems: PlannerItem[],
  scripts: ScriptProject[] = [],
): IdeaAutoScheduleSuggestion[] {
  const occupiedDates = new Set(plannerItems.map((p) => p.scheduledDate));

  // Only include ideas that are NOT scheduled, linked to any planner item, or entered Studio Naskah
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
  const dueSoon = activeItems.filter((p) => p.deadlineDate <= tomorrowIso);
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

