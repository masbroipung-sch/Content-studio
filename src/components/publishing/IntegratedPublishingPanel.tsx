import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  History,
  LayoutGrid,
  ListTodo,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { extractLocalVideoMetadata } from '../../lib/localVideoManager';
import {
  fetchPublishingCapabilities,
  type PublishingCapabilitiesResponse,
} from '../../lib/publishingCapabilitiesClient';
import {
  cacheMediaMetaLocal,
  readCachedMediaMetaLocal,
  syncMediaMetaCacheLocal,
} from '../../lib/publishingLocalQueue';
import {
  appendPublicationHistory,
  createPublishingMedia,
  listPublicationHistory,
  listPublicationJobs,
  listPublishingMedia,
  listPublishingPosts,
  updatePublicationJob,
  updatePublishingMediaStatus,
} from '../../lib/publishingStore';
import {
  findLinkedScriptForPlannerItem,
  findLinkedScriptForPost,
  formatPlannerDateLabel,
  isFixedScheduleDate,
} from '../../lib/uploadAssistantHelpers';
import type { PlannerItem, ScriptProject } from '../../types';
import {
  PUBLISHING_PLATFORM_LABELS,
  PUBLISHING_PLATFORM_SHORT_LABELS,
  PUBLISHING_PLATFORMS,
  PUBLISHING_TIMEZONE,
  type LocalVideoAsset,
  type PublicationHistoryEntry,
  type PublicationJob,
  type PublishingPlatform,
  type PublishingPost,
} from '../../types/publishing';
import { PublishingHistoryTab } from './PublishingHistoryTab';
import { ScheduleScriptDetailModal } from './ScheduleScriptDetailModal';

export type IntegratedPublishingTabKey = 'overview' | 'calendar' | 'queue' | 'history';

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const PLATFORM_INDICATOR_COLORS: Record<PublishingPlatform, string> = {
  instagram_reels: 'bg-pink-500',
  tiktok: 'bg-[#34415F] dark:bg-[#EAF2F4]',
  youtube_shorts: 'bg-rose-500',
};

const OUTCOME_LABELS: Record<PublicationHistoryEntry['outcome'], string> = {
  published: 'Tayang Otomatis',
  manual_confirmed: 'Konfirmasi Manual',
  failed: 'Gagal',
  simulated_success: 'Simulasi Berhasil',
  simulated_error: 'Simulasi Gagal',
};

const JOB_STATUS_LABELS: Record<PublicationJob['status'], string> = {
  draft: 'Draft',
  waiting_for_file: 'Perlu Pilih File',
  ready: 'Siap Tayang',
  uploading: 'Mengunggah',
  published: 'Berhasil',
  manual_confirmed: 'Berhasil',
  failed: 'Gagal',
  cancelled: 'Dibatalkan',
};

function getTodayWib(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatMonthTitleId(year: number, monthIndex: number): string {
  const date = new Date(Date.UTC(year, monthIndex, 15));
  try {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  }
}

function formatShortDateTimeWib(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(d);
  } catch {
    return iso;
  }
}

function buildCalendarCells(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const mondayOffset = (firstDay + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const cells: Array<string | null> = [];
  for (let i = 0; i < mondayOffset; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(
      `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    );
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function isTerminalJob(status: PublicationJob['status']): boolean {
  return status === 'published' || status === 'manual_confirmed' || status === 'cancelled';
}

function guessPlatformsFromPlanner(item: PlannerItem): PublishingPlatform[] {
  const hay = `${item.notes || ''} ${item.format || ''}`.toLowerCase();
  const matched: PublishingPlatform[] = [];
  if (hay.includes('instagram') || hay.includes('ig') || hay.includes('reels')) {
    matched.push('instagram_reels');
  }
  if (hay.includes('tiktok')) matched.push('tiktok');
  if (hay.includes('youtube') || hay.includes('shorts') || hay.includes('yt')) {
    matched.push('youtube_shorts');
  }
  return matched.length > 0 ? matched : ['instagram_reels', 'tiktok', 'youtube_shorts'];
}

export function IntegratedPublishingPanel({
  activeView,
  onChangeView,
  onOpenPlannerAddModal,
}: {
  activeView: IntegratedPublishingTabKey;
  onChangeView: (view: IntegratedPublishingTabKey) => void;
  onOpenPlannerAddModal: () => void;
}) {
  const {
    user,
    plannerItems,
    scripts,
    audios,
    updatePlannerItem,
    setSelectedScriptToEdit,
    setActiveModule,
  } = useWorkspace();
  const uid = user?.uid || '';

  const todayWib = useMemo(() => getTodayWib(), []);
  const initialYear = Number(todayWib.slice(0, 4)) || 2026;
  const initialMonth = (Number(todayWib.slice(5, 7)) || 1) - 1;

  const [mediaAssets, setMediaAssets] = useState<LocalVideoAsset[]>([]);
  const [posts, setPosts] = useState<PublishingPost[]>([]);
  const [jobs, setJobs] = useState<PublicationJob[]>([]);
  const [history, setHistory] = useState<PublicationHistoryEntry[]>([]);
  const [activeLocalFiles, setActiveLocalFiles] = useState<Map<string, File>>(() => new Map());
  const [loadingData, setLoadingData] = useState(false);

  const [capabilities, setCapabilities] = useState<PublishingCapabilitiesResponse | null>(null);
  const [loadingCapabilities, setLoadingCapabilities] = useState(false);
  const [capabilitiesError, setCapabilitiesError] = useState<string | null>(null);

  // Calendar state
  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState(todayWib);
  const [platformFilter, setPlatformFilter] = useState<'all' | PublishingPlatform>('all');
  const [calendarSearch, setCalendarSearch] = useState('');

  // Queue state
  const [queueSearch, setQueueSearch] = useState('');
  const [showOverdue, setShowOverdue] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<{
    title: string;
    subtitle?: string;
    statusLabel: string;
    scheduledDate?: string;
    weekLabel?: string;
    notes?: string;
    linkedScript: ScriptProject | null;
    hasAudio: boolean;
    plannerItem?: PlannerItem;
  } | null>(null);

  const handleOpenScript = useCallback(
    (script: ScriptProject) => {
      setSelectedScriptToEdit(script);
      setActiveModule('naskah');
    },
    [setSelectedScriptToEdit, setActiveModule],
  );

  const hasLinkedAudio = useCallback(
    (linkedScript: ScriptProject | null, plan?: PlannerItem, titleFallback?: string) => {
      const normTitle = (titleFallback || plan?.title || '').trim().toLowerCase();
      return audios.some(
        (au) =>
          (plan && au.plannerId === plan.id) ||
          (linkedScript && au.scriptId === linkedScript.id) ||
          (plan?.ideaId && au.ideaId === plan.ideaId) ||
          (normTitle.length > 0 && (au.title || '').trim().toLowerCase() === normTitle),
      );
    },
    [audios],
  );

  const loadCapabilities = useCallback(async () => {
    if (!uid) return;
    setLoadingCapabilities(true);
    setCapabilitiesError(null);
    try {
      const res = await fetchPublishingCapabilities();
      setCapabilities(res);
    } catch (err) {
      setCapabilitiesError(
        err instanceof Error ? err.message : 'Status koneksi platform belum dapat diperiksa.',
      );
    } finally {
      setLoadingCapabilities(false);
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    void loadCapabilities();
  }, [uid, loadCapabilities]);

  useEffect(() => {
    let cancelled = false;
    if (!uid) return;

    const loadAll = async () => {
      setLoadingData(true);
      try {
        const [remoteMedia, remotePosts, remoteJobs, remoteHistory] = await Promise.all([
          listPublishingMedia(uid),
          listPublishingPosts(uid),
          listPublicationJobs(uid),
          listPublicationHistory(uid),
        ]);
        if (cancelled) return;
        setMediaAssets(remoteMedia);
        setPosts(remotePosts);
        setJobs(remoteJobs);
        setHistory(remoteHistory);
        void syncMediaMetaCacheLocal(uid, remoteMedia);
      } catch {
        const cached = await readCachedMediaMetaLocal(uid);
        if (cancelled) return;
        setMediaAssets(cached);
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const handlePickNewLocalFile = useCallback(
    async (file: File) => {
      if (!uid) return;
      setNotice(null);
      try {
        const meta = await extractLocalVideoMetadata(file);
        const payload = {
          fileName: meta.fileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          lastModified: meta.lastModified,
          fingerprint: meta.fingerprint,
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
          aspectRatio: meta.aspectRatio,
          status: 'ready' as const,
        };
        let saved: LocalVideoAsset;
        try {
          saved = await createPublishingMedia(uid, payload);
        } catch {
          saved = {
            id: `local_${Date.now()}`,
            ownerId: uid,
            ...payload,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }
        await cacheMediaMetaLocal(saved);
        setMediaAssets((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
        setActiveLocalFiles((prev) => {
          const next = new Map(prev);
          next.set(saved.id, file);
          return next;
        });
        setNotice({ kind: 'ok', text: `File "${file.name}" siap dipakai pada sesi ini.` });
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'File video tidak dapat dibaca.',
        });
      }
    },
    [uid],
  );

  const handleReattachFileForJob = useCallback(
    async (mediaId: string, file: File) => {
      if (!mediaId) {
        await handlePickNewLocalFile(file);
        return;
      }
      setActiveLocalFiles((prev) => {
        const next = new Map(prev);
        next.set(mediaId, file);
        return next;
      });
      setMediaAssets((prev) =>
        prev.map((m) => (m.id === mediaId ? { ...m, status: 'ready' } : m)),
      );
      if (uid && !mediaId.startsWith('local_')) {
        try {
          await updatePublishingMediaStatus(uid, mediaId, 'ready');
        } catch {
          // keep active in-session
        }
      }
      const waiting = jobs.filter(
        (j) => j.mediaId === mediaId && j.status === 'waiting_for_file',
      );
      if (waiting.length > 0 && uid) {
        const nowIso = new Date().toISOString();
        for (const wj of waiting) {
          try {
            await updatePublicationJob(uid, wj.id, { status: 'ready' });
          } catch {
            // keep UI responsive
          }
        }
        setJobs((prev) =>
          prev.map((j) =>
            j.mediaId === mediaId && j.status === 'waiting_for_file'
              ? { ...j, status: 'ready', updatedAt: nowIso }
              : j,
          ),
        );
      }
      setNotice({ kind: 'ok', text: `File "${file.name}" berhasil dihubungkan kembali.` });
    },
    [uid, jobs, handlePickNewLocalFile],
  );


  const handleMarkJobPublished = useCallback(
    async (job: PublicationJob) => {
      if (!uid || isTerminalJob(job.status)) return;
      setBusyId(job.id);
      setNotice(null);
      try {
        const nowIso = new Date().toISOString();
        const post = posts.find((p) => p.id === job.postId);
        await updatePublicationJob(uid, job.id, { status: 'manual_confirmed', errorMessage: '' });
        setJobs((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? { ...j, status: 'manual_confirmed', errorMessage: '', updatedAt: nowIso }
              : j,
          ),
        );
        const entry = await appendPublicationHistory(uid, {
          jobId: job.id,
          postId: job.postId,
          platform: job.platform,
          mode: 'manual_handoff',
          outcome: 'manual_confirmed',
          title: post?.title || 'Konten Publikasi',
          externalUrl: job.externalUrl || '',
          note: 'Ditandai berhasil tayang dari Daftar Antrean.',
          executedAt: nowIso,
        });
        setHistory((prev) => [entry, ...prev]);
        setNotice({ kind: 'ok', text: `Ditandai berhasil tayang di ${PUBLISHING_PLATFORM_LABELS[job.platform]}.` });
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Gagal memperbarui status publikasi.',
        });
      } finally {
        setBusyId(null);
      }
    },
    [uid, posts],
  );

  const handleCancelJob = useCallback(
    async (jobId: string) => {
      if (!uid) return;
      setBusyId(jobId);
      setNotice(null);
      try {
        await updatePublicationJob(uid, jobId, { status: 'cancelled' });
        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId ? { ...j, status: 'cancelled', updatedAt: new Date().toISOString() } : j,
          ),
        );
        setConfirmCancelId(null);
        setNotice({ kind: 'ok', text: 'Antrean publikasi dibatalkan.' });
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Gagal membatalkan antrean.',
        });
      } finally {
        setBusyId(null);
      }
    },
    [uid],
  );

  const handleMarkPlannerPublished = useCallback(
    async (item: PlannerItem) => {
      setBusyId(item.id);
      setNotice(null);
      try {
        await updatePlannerItem(item.id, { status: 'Selesai Dipublikasikan' });
        setNotice({
          kind: 'ok',
          text: `"${item.title}" ditandai Selesai Dipublikasikan.`,
        });
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Gagal memperbarui status jadwal.',
        });
      } finally {
        setBusyId(null);
      }
    },
    [updatePlannerItem],
  );

  // Lookups & derived KPIs
  const postMap = useMemo(() => {
    const map = new Map<string, PublishingPost>();
    for (const p of posts) map.set(p.id, p);
    return map;
  }, [posts]);

  const mediaMap = useMemo(() => {
    const map = new Map<string, LocalVideoAsset>();
    for (const m of mediaAssets) map.set(m.id, m);
    return map;
  }, [mediaAssets]);

  const linkedPlannerIds = useMemo(
    () => new Set(posts.map((p) => p.linkedPlannerId).filter(Boolean)),
    [posts],
  );

  const activeJobs = useMemo(
    () => jobs.filter((j) => !isTerminalJob(j.status)),
    [jobs],
  );

  const jobsNeedingFile = useMemo(
    () =>
      activeJobs.filter(
        (j) => j.status === 'waiting_for_file' || Boolean(j.mediaId && !activeLocalFiles.has(j.mediaId)),
      ),
    [activeJobs, activeLocalFiles],
  );

  const activePlannerUpcoming = useMemo(
    () =>
      plannerItems
        .filter(
          (p) =>
            p.status !== 'Selesai Dipublikasikan' &&
            isFixedScheduleDate(p.scheduledDate) &&
            p.scheduledDate >= todayWib &&
            !linkedPlannerIds.has(p.id),
        )
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [plannerItems, todayWib, linkedPlannerIds],
  );

  const activePlannerUndated = useMemo(
    () =>
      plannerItems.filter(
        (p) =>
          p.status !== 'Selesai Dipublikasikan' &&
          !isFixedScheduleDate(p.scheduledDate) &&
          !linkedPlannerIds.has(p.id),
      ),
    [plannerItems, linkedPlannerIds],
  );

  const activePlannerOverdue = useMemo(
    () =>
      plannerItems
        .filter(
          (p) =>
            p.status !== 'Selesai Dipublikasikan' &&
            isFixedScheduleDate(p.scheduledDate) &&
            p.scheduledDate < todayWib &&
            !linkedPlannerIds.has(p.id),
        )
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [plannerItems, todayWib, linkedPlannerIds],
  );

  const scheduledCount =
    activeJobs.filter((j) => Boolean(j.scheduledDateWib)).length + activePlannerUpcoming.length;

  const waitingActionCount =
    jobsNeedingFile.length +
    activePlannerUpcoming.filter((p) => p.scheduledDate === todayWib).length;

  const publishedCount =
    jobs.filter((j) => j.status === 'published' || j.status === 'manual_confirmed').length +
    plannerItems.filter((p) => p.status === 'Selesai Dipublikasikan').length;

  const normalizedCalendarSearch = calendarSearch.trim().toLowerCase();
  const normalizedQueueSearch = queueSearch.trim().toLowerCase();

  const matchesPlannerQuery = useCallback(
    (item: PlannerItem, q: string) => {
      if (!q) return true;
      const linkedScript = findLinkedScriptForPlannerItem(item, scripts);
      return [
        item.title,
        item.format,
        item.notes,
        item.scheduledDate,
        item.weekLabel,
        item.status,
        linkedScript?.title || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    },
    [scripts],
  );

  const matchesJobQuery = useCallback(
    (job: PublicationJob, q: string) => {
      if (!q) return true;
      const post = postMap.get(job.postId);
      const media = job.mediaId ? mediaMap.get(job.mediaId) : undefined;
      const linkedScript = findLinkedScriptForPost(post, plannerItems, scripts);
      return [
        post?.title || '',
        PUBLISHING_PLATFORM_LABELS[job.platform],
        JOB_STATUS_LABELS[job.status],
        job.scheduledDateWib || '',
        job.scheduledTimeWib || '',
        media?.fileName || '',
        linkedScript?.title || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    },
    [postMap, mediaMap, plannerItems, scripts],
  );

  const filteredActiveJobs = useMemo(
    () => activeJobs.filter((j) => matchesJobQuery(j, normalizedQueueSearch)),
    [activeJobs, matchesJobQuery, normalizedQueueSearch],
  );
  const filteredPlannerUpcoming = useMemo(
    () => activePlannerUpcoming.filter((p) => matchesPlannerQuery(p, normalizedQueueSearch)),
    [activePlannerUpcoming, matchesPlannerQuery, normalizedQueueSearch],
  );
  const filteredPlannerUndated = useMemo(
    () => activePlannerUndated.filter((p) => matchesPlannerQuery(p, normalizedQueueSearch)),
    [activePlannerUndated, matchesPlannerQuery, normalizedQueueSearch],
  );
  const filteredPlannerOverdue = useMemo(
    () => activePlannerOverdue.filter((p) => matchesPlannerQuery(p, normalizedQueueSearch)),
    [activePlannerOverdue, matchesPlannerQuery, normalizedQueueSearch],
  );
  const includeOverdueInQueue = showOverdue || normalizedQueueSearch.length > 0;
  const visibleQueuePlannerItems = useMemo(
    () => [
      ...filteredPlannerUpcoming,
      ...filteredPlannerUndated,
      ...(includeOverdueInQueue ? filteredPlannerOverdue : []),
    ],
    [filteredPlannerUpcoming, filteredPlannerUndated, filteredPlannerOverdue, includeOverdueInQueue],
  );
  const visibleQueueTotal = filteredActiveJobs.length + visibleQueuePlannerItems.length;

  // Calendar data with platform & search filter
  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const calendarDataByDate = useMemo(() => {
    const map = new Map<
      string,
      { jobs: PublicationJob[]; plans: PlannerItem[]; platforms: Set<PublishingPlatform> }
    >();
    const ensure = (date: string) => {
      let cur = map.get(date);
      if (!cur) {
        cur = { jobs: [], plans: [], platforms: new Set<PublishingPlatform>() };
        map.set(date, cur);
      }
      return cur;
    };

    for (const job of jobs) {
      if (!isFixedScheduleDate(job.scheduledDateWib)) continue;
      if (platformFilter !== 'all' && job.platform !== platformFilter) continue;
      if (!matchesJobQuery(job, normalizedCalendarSearch)) continue;
      const bucket = ensure(job.scheduledDateWib);
      bucket.jobs.push(job);
      bucket.platforms.add(job.platform);
    }

    for (const item of plannerItems) {
      if (!isFixedScheduleDate(item.scheduledDate) || item.status === 'Selesai Dipublikasikan') continue;
      const platforms = guessPlatformsFromPlanner(item);
      if (platformFilter !== 'all' && !platforms.includes(platformFilter)) continue;
      if (!matchesPlannerQuery(item, normalizedCalendarSearch)) continue;
      const bucket = ensure(item.scheduledDate);
      bucket.plans.push(item);
      for (const plt of platforms) bucket.platforms.add(plt);
    }

    return map;
  }, [jobs, plannerItems, platformFilter, normalizedCalendarSearch, matchesJobQuery, matchesPlannerQuery]);

  const calendarSearchMatches = useMemo(() => {
    if (!normalizedCalendarSearch) return [];
    const results: Array<{ key: string; title: string; date: string; meta: string }> = [];
    for (const [date, bucket] of calendarDataByDate.entries()) {
      for (const job of bucket.jobs) {
        const post = postMap.get(job.postId);
        results.push({
          key: `job-${job.id}`,
          title: post?.title || 'Konten Publikasi',
          date,
          meta: `${PUBLISHING_PLATFORM_SHORT_LABELS[job.platform]} · ${JOB_STATUS_LABELS[job.status]}`,
        });
      }
      for (const plan of bucket.plans) {
        results.push({
          key: `pln-${plan.id}`,
          title: plan.title,
          date,
          meta: `${plan.format} · ${plan.status}`,
        });
      }
    }
    return results.sort((a, b) => a.date.localeCompare(b.date));
  }, [calendarDataByDate, normalizedCalendarSearch, postMap]);

  const selectedBucket = calendarDataByDate.get(selectedDate) || {
    jobs: [],
    plans: [],
    platforms: new Set<PublishingPlatform>(),
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2 ${
            notice.kind === 'ok'
              ? 'border-[#C9E3D7] dark:border-emerald-500/25 bg-[#F1F8F5] dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              : 'border-[#EFD0D0] dark:border-rose-500/25 bg-[#FDF3F3] dark:bg-rose-500/10 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="cursor-pointer p-0.5"
            aria-label="Tutup pesan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. OVERVIEW PUBLIKASI */}
      {activeView === 'overview' && (
        <div className="space-y-4">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
                  Konten Terjadwal
                </p>
                <CalendarDays className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2]" />
              </div>
              <p className="text-2xl font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums mt-2">
                {scheduledCount}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] mt-1">
                Jadwal aktif hari ini &amp; mendatang
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
                  Menunggu Tindakan
                </p>
                <AlertCircle
                  className={`w-4 h-4 ${
                    waitingActionCount > 0
                      ? 'text-[#0F7682] dark:text-[#57C2CE]'
                      : 'text-[#587078] dark:text-[#98AEB6]'
                  }`}
                />
              </div>
              <p className="text-2xl font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums mt-2">
                {waitingActionCount}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] mt-1">
                {jobsNeedingFile.length > 0
                  ? `${jobsNeedingFile.length} perlu pilih ulang file`
                  : 'Semua file siap digunakan'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
                  Publikasi Berhasil
                </p>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="text-2xl font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums mt-2">
                {publishedCount}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] mt-1">
                Tercatat di riwayat &amp; jadwal
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Aktivitas Terbaru */}
            <section className="lg:col-span-7 rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    Aktivitas Terbaru
                  </h3>
                  <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                    Ringkasan publikasi terakhir yang tercatat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeView('history')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer"
                >
                  <span>Lihat Riwayat</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {history.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-6 text-center space-y-1.5">
                  <History className="w-5 h-5 text-[#587078] dark:text-[#98AEB6] mx-auto" />
                  <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                    Belum ada aktivitas publikasi
                  </p>
                  <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                    Riwayat otomatis terisi saat konten ditandai tayang.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#D5E6E7] dark:divide-[#253740]">
                  {history.slice(0, 5).map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
                          {PUBLISHING_PLATFORM_LABELS[entry.platform]} ·{' '}
                          {formatShortDateTimeWib(entry.executedAt)} WIB
                        </p>
                      </div>
                      <span
                        className={`text-[10.5px] font-medium shrink-0 ${
                          entry.outcome === 'failed' || entry.outcome === 'simulated_error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {OUTCOME_LABELS[entry.outcome]}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#D5E6E7] dark:border-[#253740] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenPlannerAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-semibold cursor-pointer transition-colors"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Tambah Jadwal</span>
                </button>
              </div>
            </section>

            {/* Status Koneksi Platform */}
            <section className="lg:col-span-5 rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    Status Koneksi Platform
                  </h3>
                  <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                    Pembacaan status sesi OAuth existing secara aman.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadCapabilities()}
                  disabled={loadingCapabilities}
                  className="p-2 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:bg-[#E6F4F5] text-[#0F7682] dark:text-[#25A4B2] cursor-pointer disabled:opacity-50"
                  aria-label="Periksa ulang status koneksi"
                  title="Periksa ulang status koneksi"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingCapabilities ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>

              {capabilitiesError && (
                <p className="text-[11px] text-[#0B5C66] dark:text-[#9BE2E8] bg-[#E6F4F5] dark:bg-[#25A4B2]/12 border border-[#B4DCE0] dark:border-[#25A4B2]/30 rounded-lg px-3 py-2">
                  {capabilitiesError}
                </p>
              )}

              <div className="divide-y divide-[#D5E6E7] dark:divide-[#253740]">
                {PUBLISHING_PLATFORMS.map((plt) => {
                  const cap = capabilities?.platforms.find((p) => p.platform === plt);
                  return (
                    <div
                      key={plt}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${PLATFORM_INDICATOR_COLORS[plt]}`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                            {PUBLISHING_PLATFORM_LABELS[plt]}
                          </p>
                          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] truncate">
                            {cap
                              ? cap.connected
                                ? 'Terhubung (Manual Handoff)'
                                : 'Belum terhubung'
                              : 'Memeriksa...'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10.5px] font-medium shrink-0 ${
                          cap?.connected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#587078] dark:text-[#98AEB6]'
                        }`}
                      >
                        {cap ? (cap.connected ? 'Aktif' : 'Offline') : '...'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 2. KALENDER PUBLIKASI */}
      {activeView === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <section className="lg:col-span-8 rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4] capitalize">
                  {formatMonthTitleId(viewYear, viewMonth)}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(initialYear);
                    setViewMonth(initialMonth);
                    setSelectedDate(todayWib);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[11px] font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#E6F4F5] cursor-pointer"
                >
                  Hari Ini
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  className="p-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#E6F4F5] cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  className="p-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#E6F4F5] cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search Input for Calendar */}
            <div className="space-y-2">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={calendarSearch}
                  onChange={(e) => setCalendarSearch(e.target.value)}
                  placeholder="Cari judul konten, format, atau tanggal di kalender..."
                  aria-label="Cari konten di kalender"
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-xs text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#587078]/75 focus:outline-none focus:border-[#0F7682] dark:focus:border-[#25A4B2]"
                />
                {calendarSearch && (
                  <button
                    type="button"
                    onClick={() => setCalendarSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#587078] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] cursor-pointer"
                    aria-label="Hapus pencarian kalender"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {normalizedCalendarSearch && (
                <div className="rounded-xl border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5]/65 dark:bg-[#25A4B2]/10 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#0B5C66] dark:text-[#7CD8E1]">
                      {calendarSearchMatches.length > 0
                        ? `${calendarSearchMatches.length} hasil ditemukan (klik untuk loncat ke tanggal)`
                        : `Tidak ada jadwal cocok untuk "${calendarSearch.trim()}"`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalendarSearch('')}
                      className="text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer shrink-0"
                    >
                      Reset
                    </button>
                  </div>
                  {calendarSearchMatches.length > 0 && (
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                      {calendarSearchMatches.map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => {
                            const y = Number(m.date.slice(0, 4));
                            const mo = Number(m.date.slice(5, 7)) - 1;
                            if (!Number.isNaN(y) && !Number.isNaN(mo)) {
                              setViewYear(y);
                              setViewMonth(mo);
                            }
                            setSelectedDate(m.date);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/85 dark:bg-[#162126] hover:bg-white dark:hover:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                              {m.title}
                            </p>
                            <p className="text-[10.5px] text-[#587078] dark:text-[#98AEB6] truncate">
                              {m.meta}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums shrink-0">
                            {m.date}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Platform Filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'Semua Platform' },
                  { key: 'instagram_reels', label: 'Instagram' },
                  { key: 'tiktok', label: 'TikTok' },
                  { key: 'youtube_shorts', label: 'YouTube' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPlatformFilter(opt.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] rounded-lg text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    platformFilter === opt.key
                      ? 'bg-[#0F7682] text-white border-[#0F7682] dark:bg-[#25A4B2] dark:text-[#14171D] dark:border-[#25A4B2]'
                      : 'bg-[#F5FAFA] dark:bg-[#1B282E] text-[#587078] dark:text-[#98AEB6] border-[#D5E6E7] dark:border-[#253740] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                  }`}
                >
                  {opt.key !== 'all' && (
                    <span
                      className={`w-2 h-2 rounded-full ${
                        platformFilter === opt.key ? 'bg-white' : PLATFORM_INDICATOR_COLORS[opt.key]
                      }`}
                    />
                  )}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_ID.map((d) => (
                <div key={d} className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6] py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {cells.map((dateStr, idx) => {
                if (!dateStr) return <div key={`empty-${idx}`} className="min-h-[54px] sm:min-h-[68px]" />;
                const bucket = calendarDataByDate.get(dateStr);
                const count = (bucket?.jobs.length || 0) + (bucket?.plans.length || 0);
                const isSelected = dateStr === selectedDate;
                const isToday = dateStr === todayWib;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => setSelectedDate(dateStr)}
                    className={`min-h-[54px] sm:min-h-[68px] rounded-xl border p-1.5 sm:p-2 text-left flex flex-col justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#0F7682] dark:border-[#25A4B2] bg-[#E6F4F5]/80 dark:bg-[#25A4B2]/15'
                        : 'border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] hover:border-[#B4DCE0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isToday ? 'text-[#0F7682] dark:text-[#25A4B2]' : 'text-[#1B2B31] dark:text-[#EAF2F4]'
                        }`}
                      >
                        {Number(dateStr.slice(8, 10))}
                      </span>
                      {bucket && bucket.platforms.size > 0 && (
                        <div className="flex items-center gap-0.5">
                          {Array.from(bucket.platforms).map((plt) => (
                            <span
                              key={plt}
                              className={`w-1.5 h-1.5 rounded-full ${PLATFORM_INDICATOR_COLORS[plt]}`}
                              title={PUBLISHING_PLATFORM_LABELS[plt]}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {count > 0 && (
                      <span className="text-[10px] font-medium text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
                        {count} konten
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <aside className="lg:col-span-4 rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D5E6E7] dark:border-[#253740]">
              <div>
                <h4 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
                  {selectedDate}
                </h4>
                <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                  Zona {PUBLISHING_TIMEZONE} (WIB)
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums">
                {selectedBucket.jobs.length + selectedBucket.plans.length}
              </span>
            </div>

            {selectedBucket.jobs.length === 0 && selectedBucket.plans.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-5 text-center space-y-2">
                <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                  Tidak ada konten di tanggal ini
                </p>
                <button
                  type="button"
                  onClick={onOpenPlannerAddModal}
                  className="text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer"
                >
                  + Tambah Jadwal
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
                {selectedBucket.jobs.map((job) => {
                  const post = postMap.get(job.postId);
                  const title = post?.title || 'Konten Publikasi';
                  const linkedScript = findLinkedScriptForPost(post, plannerItems, scripts);
                  const linkedPlan = post?.linkedPlannerId
                    ? plannerItems.find((p) => p.id === post.linkedPlannerId)
                    : undefined;
                  return (
                    <div
                      key={job.id}
                      className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3 space-y-2 hover:border-[#0F7682]/60 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDetail({
                            title,
                            subtitle: PUBLISHING_PLATFORM_LABELS[job.platform],
                            statusLabel: JOB_STATUS_LABELS[job.status],
                            scheduledDate: job.scheduledDateWib || selectedDate,
                            notes: linkedPlan?.notes,
                            linkedScript,
                            hasAudio: hasLinkedAudio(linkedScript, linkedPlan, title),
                          })
                        }
                        className="w-full text-left space-y-1 cursor-pointer group"
                        title="Klik untuk melihat detail & membuka naskah"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] group-hover:text-[#0F7682] dark:group-hover:text-[#25A4B2] truncate transition-colors">
                            {title}
                          </p>
                          <span className="text-[10.5px] font-medium text-[#0F7682] dark:text-[#25A4B2] shrink-0">
                            {PUBLISHING_PLATFORM_SHORT_LABELS[job.platform]}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{job.scheduledTimeWib || '19:00'} WIB</span>
                          <span>·</span>
                          <span>{JOB_STATUS_LABELS[job.status]}</span>
                        </p>
                      </button>
                      {linkedScript && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenScript(linkedScript)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] hover:bg-[#D5ECEE] dark:hover:bg-[#25A4B2]/20 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Buka Naskah</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {selectedBucket.plans.map((item) => {
                  const linkedScript = findLinkedScriptForPlannerItem(item, scripts);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-3 space-y-2 hover:border-[#0F7682]/60 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDetail({
                            title: item.title,
                            subtitle: item.format,
                            statusLabel: item.status,
                            scheduledDate: item.scheduledDate,
                            weekLabel: item.weekLabel,
                            notes: item.notes,
                            linkedScript,
                            hasAudio: hasLinkedAudio(linkedScript, item),
                            plannerItem: item,
                          })
                        }
                        className="w-full text-left cursor-pointer group"
                        title="Klik untuk melihat detail & membuka naskah"
                      >
                        <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] group-hover:text-[#0F7682] dark:group-hover:text-[#25A4B2] truncate transition-colors">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                          {item.format} · {item.status}
                        </p>
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {linkedScript && (
                          <button
                            type="button"
                            onClick={() => handleOpenScript(linkedScript)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] hover:bg-[#D5ECEE] dark:hover:bg-[#25A4B2]/20 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Buka Naskah</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleMarkPlannerPublished(item)}
                          className="px-2.5 py-1 rounded-lg border border-[#C9E3D7] dark:border-emerald-500/30 bg-[#F1F8F5] dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium cursor-pointer disabled:opacity-60"
                        >
                          Sudah Tayang
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* 3. DAFTAR ANTREAN */}
      {activeView === 'queue' && (
        <div className="space-y-4">
            <section className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    Antrean Publikasi Aktif
                  </h3>
                  <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                    Kelola konten yang menunggu tayang dan hubungkan ulang file lokal bila diperlukan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activePlannerOverdue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOverdue((prev) => !prev)}
                      className="px-3 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-[11px] font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:border-[#0F7682] cursor-pointer tabular-nums"
                    >
                      {showOverdue
                        ? 'Sembunyikan Terlewat'
                        : `Tampilkan Terlewat (${activePlannerOverdue.length})`}
                    </button>
                  )}
                  <span className="text-xs font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums">
                    {visibleQueueTotal} item
                  </span>
                </div>
              </div>

              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Cari judul konten, platform, format, tanggal, atau status di antrean..."
                  aria-label="Cari konten di antrean"
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-xs text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#587078]/75 focus:outline-none focus:border-[#0F7682] dark:focus:border-[#25A4B2]"
                />
                {queueSearch && (
                  <button
                    type="button"
                    onClick={() => setQueueSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#587078] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] cursor-pointer"
                    aria-label="Hapus pencarian antrean"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {loadingData ? (
                <p className="text-xs text-[#587078] dark:text-[#98AEB6] py-4">
                  Memuat daftar antrean...
                </p>
              ) : visibleQueueTotal === 0 ? (
                normalizedQueueSearch ? (
                  <div className="rounded-xl border border-dashed border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-8 text-center space-y-2">
                    <Search className="w-5 h-5 text-[#0F7682] dark:text-[#25A4B2] mx-auto" />
                    <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                      Tidak ada konten di antrean yang cocok dengan &ldquo;{queueSearch.trim()}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => setQueueSearch('')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold cursor-pointer mt-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reset Pencarian</span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-8 text-center space-y-2">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                      Tidak ada antrean menunggu publikasi
                    </p>
                    <button
                      type="button"
                      onClick={onOpenPlannerAddModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold cursor-pointer mt-1"
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>Tambah Jadwal</span>
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-2.5">
                  {filteredActiveJobs.map((job) => {
                    const post = postMap.get(job.postId);
                    const media = job.mediaId ? mediaMap.get(job.mediaId) : null;
                    const linkedScript = findLinkedScriptForPost(post, plannerItems, scripts);
                    const linkedPlan = post?.linkedPlannerId
                      ? plannerItems.find((p) => p.id === post.linkedPlannerId)
                      : undefined;
                    const needsFile =
                      job.status === 'waiting_for_file' ||
                      Boolean(job.mediaId && !activeLocalFiles.has(job.mediaId));
                    return (
                      <div
                        key={job.id}
                        className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          needsFile
                            ? 'border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5]/75 dark:bg-[#25A4B2]/12'
                            : 'border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDetail({
                              title: post?.title || 'Konten Tanpa Judul',
                              subtitle: PUBLISHING_PLATFORM_LABELS[job.platform],
                              statusLabel: needsFile ? 'Perlu Pilih Ulang File' : JOB_STATUS_LABELS[job.status],
                              scheduledDate: job.scheduledDateWib,
                              notes: linkedPlan?.notes,
                              linkedScript,
                              hasAudio: hasLinkedAudio(linkedScript, linkedPlan, post?.title),
                            })
                          }
                          className="min-w-0 space-y-1 text-left cursor-pointer group flex-1"
                          title="Klik untuk melihat detail & membuka naskah"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] group-hover:text-[#0F7682] dark:group-hover:text-[#25A4B2] truncate transition-colors">
                              {post?.title || 'Konten Tanpa Judul'}
                            </p>
                            <span
                              className={`text-[10.5px] font-medium ${
                                needsFile
                                  ? 'text-[#0B5C66] dark:text-[#7CD8E1]'
                                  : 'text-[#0F7682] dark:text-[#25A4B2]'
                              }`}
                            >
                              {needsFile ? 'Perlu Pilih Ulang File' : JOB_STATUS_LABELS[job.status]}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] flex flex-wrap items-center gap-x-2 tabular-nums">
                            <span>{PUBLISHING_PLATFORM_LABELS[job.platform]}</span>
                            {job.scheduledDateWib && (
                              <>
                                <span>·</span>
                                <span>
                                  {job.scheduledDateWib} {job.scheduledTimeWib || ''} WIB
                                </span>
                              </>
                            )}
                            {media && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[200px]">{media.fileName}</span>
                              </>
                            )}
                          </p>
                        </button>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {linkedScript && (
                            <button
                              type="button"
                              onClick={() => handleOpenScript(linkedScript)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] hover:bg-[#D5ECEE] dark:hover:bg-[#25A4B2]/20 text-[11px] font-semibold cursor-pointer transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Buka Naskah</span>
                            </button>
                          )}

                          {needsFile && (
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] hover:border-[#0F7682] text-[11px] font-semibold text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer">
                              <RefreshCw className="w-3 h-3 text-[#0F7682] dark:text-[#25A4B2]" />
                              <span>Pilih Ulang File</span>
                              <input
                                type="file"
                                accept="video/mp4,video/quicktime"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) void handleReattachFileForJob(job.mediaId, f);
                                }}
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={busyId === job.id}
                            onClick={() => void handleMarkJobPublished(job)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C9E3D7] dark:border-emerald-500/30 bg-[#F1F8F5] dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Sudah Tayang</span>
                          </button>

                          {confirmCancelId === job.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyId === job.id}
                                onClick={() => void handleCancelJob(job.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-medium cursor-pointer"
                              >
                                Ya, Batalkan
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="px-2 py-1.5 rounded-lg border border-[#D5E6E7] dark:border-[#253740] text-[11px] cursor-pointer"
                              >
                                Tidak
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(job.id)}
                              className="px-2 py-1.5 text-[11px] font-medium text-[#587078] hover:text-rose-600 cursor-pointer"
                            >
                              Batalkan
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {visibleQueuePlannerItems.map((item) => {
                    const hasDate = isFixedScheduleDate(item.scheduledDate);
                    const isOverdue = hasDate && item.scheduledDate < todayWib;
                    const linkedScript = findLinkedScriptForPlannerItem(item, scripts);
                    return (
                      <div
                        key={`pln-${item.id}`}
                        className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          isOverdue
                            ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50/75 dark:bg-rose-500/10'
                            : 'border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDetail({
                              title: item.title,
                              subtitle: item.format,
                              statusLabel: isOverdue
                                ? 'Terlewat'
                                : !hasDate
                                ? 'Tersedia di Jadwal · Belum bertanggal'
                                : item.status,
                              scheduledDate: item.scheduledDate,
                              weekLabel: item.weekLabel,
                              notes: item.notes,
                              linkedScript,
                              hasAudio: hasLinkedAudio(linkedScript, item),
                              plannerItem: item,
                            })
                          }
                          className="min-w-0 space-y-1 text-left cursor-pointer group flex-1"
                          title="Klik untuk melihat detail & membuka naskah"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
                            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4] group-hover:text-[#0F7682] dark:group-hover:text-[#25A4B2] truncate transition-colors">
                              {item.title}
                            </p>
                            <span className="text-[10.5px] font-medium text-[#587078] dark:text-[#98AEB6]">
                              {isOverdue
                                ? 'Terlewat'
                                : !hasDate
                                ? 'Tersedia di Jadwal · Belum bertanggal'
                                : item.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
                            {formatPlannerDateLabel(item.scheduledDate, 'Belum ada tanggal')} · {item.format}
                          </p>
                        </button>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {linkedScript && (
                            <button
                              type="button"
                              onClick={() => handleOpenScript(linkedScript)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] hover:bg-[#D5ECEE] dark:hover:bg-[#25A4B2]/20 text-[11px] font-semibold cursor-pointer transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Buka Naskah</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleMarkPlannerPublished(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C9E3D7] dark:border-emerald-500/30 bg-[#F1F8F5] dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-[11px] font-medium cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Sudah Tayang</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
        </div>
      )}

      {/* 4. RIWAYAT PUBLIKASI */}
      {activeView === 'history' && (
        <PublishingHistoryTab history={history} />
      )}

      {selectedDetail && (
        <ScheduleScriptDetailModal
          title={selectedDetail.title}
          subtitle={selectedDetail.subtitle}
          statusLabel={selectedDetail.statusLabel}
          scheduledDate={selectedDetail.scheduledDate}
          weekLabel={selectedDetail.weekLabel}
          notes={selectedDetail.notes}
          linkedScript={selectedDetail.linkedScript}
          hasAudio={selectedDetail.hasAudio}
          canMarkPublished={
            Boolean(selectedDetail.plannerItem) &&
            selectedDetail.plannerItem?.status !== 'Selesai Dipublikasikan'
          }
          markingPublished={
            Boolean(selectedDetail.plannerItem) && busyId === selectedDetail.plannerItem?.id
          }
          onClose={() => setSelectedDetail(null)}
          onOpenScript={handleOpenScript}
          onMarkPublished={
            selectedDetail.plannerItem
              ? () => {
                  const target = selectedDetail.plannerItem!;
                  void handleMarkPlannerPublished(target);
                  setSelectedDetail(null);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

export const INTEGRATED_PUBLISHING_TABS: Array<{
  key: IntegratedPublishingTabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'calendar', label: 'Kalender', icon: CalendarDays },
  { key: 'queue', label: 'Antrean', icon: ListTodo },
  { key: 'history', label: 'Riwayat', icon: History },
];
