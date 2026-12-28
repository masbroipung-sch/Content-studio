import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BellRing,
  Bot,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  Loader2,
  MessageCircleHeart,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { CpnsLibraryPanel } from '../components/CpnsLibraryPanel';
import { CuriosityLibraryPanel } from '../components/CuriosityLibraryPanel';
import { EnglishLibraryPanel } from '../components/EnglishLibraryPanel';
import { GlassSelect } from '../components/GlassSelect';
import { MonthDatePopupPicker } from '../components/MonthDatePopupPicker';
import {
  INTEGRATED_PUBLISHING_TABS,
  IntegratedPublishingPanel,
  type IntegratedPublishingTabKey,
} from '../components/publishing/IntegratedPublishingPanel';
import { ScheduleScriptDetailModal } from '../components/publishing/ScheduleScriptDetailModal';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import {
  buildIdeaAutoScheduleSuggestions,
  buildLocalAssistantAdvice,
  computeWeekLabelFromDate,
  CONTENT_STATUS_TONES,
  findLinkedScriptForPlannerItem,
  formatPlannerDateLabel,
  getFormattedClockWib,
  getIdeaScheduleInfo,
  getIndonesianDayName,
  getPlannerProductionSummary,
  getPlannerStatusMeta,
  isFixedScheduleDate,
  UNSCHEDULED_DATE_SENTINEL,
  UNSCHEDULED_MONTH_KEY,
} from '../lib/uploadAssistantHelpers';
import {
  IDEA_FORMATS,
  PLANNER_STATUSES,
  type IdeaAutoScheduleSuggestion,
  type PlatformUploadSchedule,
  type PlannerItem,
  type PlannerStatus,
  type UploadAssistantAdvice,
} from '../types';

type MainPlannerTab = 'schedule' | 'auto-ideas' | 'assistant';
type PlannerCategory = 'umum' | 'cpns' | 'curiosity' | 'english';
type HubViewKey = IntegratedPublishingTabKey | 'planner';

export function ContentPlannerModule() {
  const {
    workspace,
    ideas,
    plannerItems,
    scripts,
    audios,
    savePlannerItem,
    updatePlannerItem,
    deletePlannerItem,
    requestDeleteConfirm,
    updateIdea,
    updateSettings,
    setSelectedPlanForCaption,
    setSelectedScriptToEdit,
    setActiveModule,
    englishLibraryEnabled,
    curiosityLibraryEnabled,
    cpnsLibraryEnabled,
  } = useWorkspace();

  const [contentCategory, setContentCategory] = useState<PlannerCategory>('umum');
  const [hubView, setHubView] = useState<HubViewKey>('overview');
  const [mainTab, setMainTab] = useState<MainPlannerTab>('schedule');
  const [viewMode, setViewMode] = useState<'bulanan' | 'mingguan'>('bulanan');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState('Semua');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'Semua' | PlannerStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPlanDetail, setSelectedPlanDetail] = useState<PlannerItem | null>(null);
  const [showTargetEditor, setShowTargetEditor] = useState(false);
  const [scheduleError, setScheduleError] = useState('');

  useEffect(() => {
    if (!englishLibraryEnabled && contentCategory === 'english') {
      setContentCategory('umum');
    }
    if (!curiosityLibraryEnabled && contentCategory === 'curiosity') {
      setContentCategory('umum');
    }
    if (!cpnsLibraryEnabled && contentCategory === 'cpns') {
      setContentCategory('umum');
    }
  }, [englishLibraryEnabled, curiosityLibraryEnabled, cpnsLibraryEnabled, contentCategory]);

  const plannerStatusOptions = useMemo(
    () =>
      PLANNER_STATUSES.map((status) => {
        const meta = getPlannerStatusMeta(status);
        return {
          value: status,
          label: meta.label,
          dotClass: meta.dotClass,
          badgeClass: meta.badgeClass,
          isDarkBadge: meta.isDarkBadge,
        };
      }),
    [],
  );

  // Flexible Target Editors
  const [monthlyTargetInput, setMonthlyTargetInput] = useState(
    workspace?.monthlyTarget || 12,
  );
  const [weeklyTargetInput, setWeeklyTargetInput] = useState(
    workspace?.weeklyTarget || 3,
  );
  const [targetSavedToast, setTargetSavedToast] = useState(false);

  // Add Form State
  const [formIdeaId, setFormIdeaId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formFormat, setFormFormat] = useState<string>(IDEA_FORMATS[0]);
  const [formTargetPlatform, setFormTargetPlatform] = useState<string>('TikTok · IG Reels · Shorts');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formDeadline, setFormDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [formStatus, setFormStatus] = useState<PlannerStatus>('Terjadwal');
  const [formNotes, setFormNotes] = useState('');

  // Assistant State
  const [assistantFocusTopic, setAssistantFocusTopic] = useState('');
  const [aiAdvice, setAiAdvice] = useState<UploadAssistantAdvice | null>(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [adviceRetryStatus, setAdviceRetryStatus] = useState('');
  const [adviceError, setAdviceError] = useState('');
  const adviceLockRef = useRef(false);

  // Auto-schedule saved ideas state
  const [autoSchedulingId, setAutoSchedulingId] = useState<string | null>(null);
  const [autoSchedulingAll, setAutoSchedulingAll] = useState(false);
  const [autoScheduleFeedback, setAutoScheduleFeedback] = useState('');

  const localAdvice = useMemo(
    () =>
      buildLocalAssistantAdvice(
        workspace?.displayName || 'Pendidik',
        plannerItems,
        workspace?.weeklyTarget || 3,
      ),
    [workspace?.displayName, workspace?.weeklyTarget, plannerItems],
  );

  const ideaSuggestions = useMemo(
    () => buildIdeaAutoScheduleSuggestions(ideas, plannerItems, scripts),
    [ideas, plannerItems, scripts],
  );

  const activeAdvice = aiAdvice || localAdvice;

  const getItemMonthKey = (item: { monthKey?: string; scheduledDate?: string }) =>
    isFixedScheduleDate(item.scheduledDate)
      ? item.monthKey || item.scheduledDate?.slice(0, 7) || ''
      : '';

  const selectedMonthItems = plannerItems.filter(
    (item) =>
      !isFixedScheduleDate(item.scheduledDate) ||
      getItemMonthKey(item) === selectedMonth,
  );
  const monthItems = showAllMonths ? plannerItems : selectedMonthItems;
  const otherMonthsCount = showAllMonths
    ? 0
    : plannerItems.filter(
        (item) =>
          isFixedScheduleDate(item.scheduledDate) &&
          getItemMonthKey(item) !== selectedMonth,
      ).length;
  const otherMonthKeys = useMemo(
    () =>
      Array.from(
        new Set(
          plannerItems
            .filter((item) => isFixedScheduleDate(item.scheduledDate))
            .map((item) => getItemMonthKey(item))
            .filter((mk) => mk && mk !== selectedMonth),
        ),
      ).sort(),
    [plannerItems, selectedMonth],
  );
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const isSearchingSchedule = normalizedSearch.length > 0;

  const matchesScheduleSearch = (item: PlannerItem) => {
    if (!normalizedSearch) return true;
    const linkedScript = findLinkedScriptForPlannerItem(item, scripts);
    const haystack = [
      item.title,
      item.format,
      item.notes,
      item.scheduledDate,
      item.weekLabel,
      item.status,
      linkedScript?.title || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  };

  const filteredItems = isSearchingSchedule
    ? plannerItems.filter(matchesScheduleSearch)
    : viewMode === 'mingguan' && selectedWeek !== 'Semua'
    ? monthItems.filter((item) => item.weekLabel === selectedWeek)
    : monthItems;
  const displayedItems =
    selectedStatusFilter === 'Semua'
      ? filteredItems
      : filteredItems.filter((item) => item.status === selectedStatusFilter);

  const completedMonth = monthItems.filter(
    (item) => item.status === 'Selesai Dipublikasikan',
  ).length;
  const targetGoal =
    viewMode === 'bulanan'
      ? workspace?.monthlyTarget || 12
      : workspace?.weeklyTarget || 3;
  const activeCompleted =
    viewMode === 'bulanan'
      ? completedMonth
      : filteredItems.filter((i) => i.status === 'Selesai Dipublikasikan').length;
  const pct = Math.min(100, Math.round((activeCompleted / Math.max(1, targetGoal)) * 100));

  const handleSaveTargets = async () => {
    await updateSettings({
      monthlyTarget: monthlyTargetInput,
      weeklyTarget: weeklyTargetInput,
    });
    setTargetSavedToast(true);
    setTimeout(() => setTargetSavedToast(false), 2000);
  };

  const handleSelectIdeaInForm = (id: string) => {
    setFormIdeaId(id);
    const found = ideas.find((i) => i.id === id);
    if (found) {
      setFormTitle(found.title);
      setFormFormat(found.format);
    }
  };

  const handleAskAssistantAi = async () => {
    if (adviceLockRef.current || loadingAdvice) return;
    adviceLockRef.current = true;
    setLoadingAdvice(true);
    setAdviceError('');
    setAdviceRetryStatus('Asisten sedang menyiapkan saran jam upload terbaik...');
    try {
      const now = new Date();
      const res = await callProtectedApi<{ advice: UploadAssistantAdvice }>(
        '/api/ai/upload-assistant',
        {
          displayName: workspace?.displayName || 'Pendidik',
          currentDate: now.toISOString().slice(0, 10),
          currentDayName: getIndonesianDayName(now),
          currentTimeWib: getFormattedClockWib(now),
          weeklyTarget: workspace?.weeklyTarget || 3,
          monthlyTarget: workspace?.monthlyTarget || 12,
          focusTopic: assistantFocusTopic.trim(),
          plannerSummary: plannerItems.slice(0, 12).map((p) => ({
            title: p.title,
            scheduledDate: p.scheduledDate,
            deadlineDate: p.deadlineDate,
            status: p.status,
            notes: p.notes,
          })),
          ideasSummary: ideas.slice(0, 8).map((i) => ({
            title: i.title,
            format: i.format,
            status: i.status,
          })),
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setAdviceRetryStatus(msg),
        },
      );
      if (res.advice) {
        setAiAdvice(res.advice);
      }
    } catch (err) {
      setAdviceError(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      adviceLockRef.current = false;
      setLoadingAdvice(false);
      setAdviceRetryStatus('');
    }
  };

  const handleScheduleFromPlatform = (sched: PlatformUploadSchedule) => {
    setFormIdeaId('');
    setFormTitle(sched.suggestedTitle);
    setFormFormat('Video edukasi singkat');
    setFormTargetPlatform(sched.platform);
    setFormDate(sched.suggestedNextSlotDate || new Date().toISOString().slice(0, 10));
    setFormDeadline(sched.suggestedNextSlotDate || new Date().toISOString().slice(0, 10));
    setFormStatus('Terjadwal');
    setFormNotes(`Target tayang ${sched.platform} (${sched.bestTimes}). ${sched.assistantTip}`);
    setShowAddModal(true);
  };

  const handleAutoScheduleSingleIdea = async (sugg: IdeaAutoScheduleSuggestion) => {
    if (autoSchedulingId || autoSchedulingAll) return;
    setAutoSchedulingId(sugg.idea.id);
    setAutoScheduleFeedback('');
    setScheduleError('');
    try {
      await savePlannerItem(
        {
          ideaId: sugg.idea.id,
          analysisId: sugg.idea.analysisId,
          title: sugg.idea.title,
          format: sugg.idea.format,
          scheduledDate: UNSCHEDULED_DATE_SENTINEL,
          deadlineDate: UNSCHEDULED_DATE_SENTINEL,
          weekLabel: 'Belum Ditanggali',
          monthKey: UNSCHEDULED_MONTH_KEY,
          status: 'Terjadwal',
          notes: `[Jadwal Otomatis] Ide tersedia di jadwal · Belum ada tanggal (atur manual atau lewat Caption). Rekomendasi: ${sugg.recommendedPlatform} · ${sugg.suggestedTimeWib}`,
        },
        { source: 'auto' },
      );
      await updateIdea(sugg.idea.id, { status: 'planned' });
      setAutoScheduleFeedback(
        `"${sugg.idea.title}" tersedia di Jadwal Saya (belum ada tanggal — atur manual atau tentukan tanggal upload lewat menu Caption).`,
      );
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Gagal menjadwalkan ide secara otomatis.');
    } finally {
      setAutoSchedulingId(null);
    }
  };

  const handleAutoScheduleAllIdeas = async () => {
    if (ideaSuggestions.length === 0 || autoSchedulingAll || autoSchedulingId) return;
    setAutoSchedulingAll(true);
    setAutoScheduleFeedback('');
    setScheduleError('');
    let scheduledCount = 0;
    try {
      for (const sugg of ideaSuggestions) {
        await savePlannerItem(
          {
            ideaId: sugg.idea.id,
            analysisId: sugg.idea.analysisId,
            title: sugg.idea.title,
            format: sugg.idea.format,
            scheduledDate: UNSCHEDULED_DATE_SENTINEL,
            deadlineDate: UNSCHEDULED_DATE_SENTINEL,
            weekLabel: 'Belum Ditanggali',
            monthKey: UNSCHEDULED_MONTH_KEY,
            status: 'Terjadwal',
            notes: `[Jadwal Otomatis] Ide tersedia di jadwal · Belum ada tanggal (atur manual atau lewat Caption). Rekomendasi: ${sugg.recommendedPlatform} · ${sugg.suggestedTimeWib}`,
          },
          { source: 'auto' },
        );
        await updateIdea(sugg.idea.id, { status: 'planned' });
        scheduledCount++;
      }
      setAutoScheduleFeedback(
        `${scheduledCount} ide tersedia di Jadwal Saya (belum bertanggal — atur tanggal manual atau lewat menu Caption).`,
      );
    } catch (err) {
      setScheduleError(
        err instanceof Error
          ? err.message
          : 'Sebagian ide gagal dijadwalkan. Periksa koneksi Anda lalu coba lagi.',
      );
    } finally {
      setAutoSchedulingAll(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setScheduleError('');
    const day = Number(formDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));
    const linkedIdea =
      ideas.find((i) => i.id === formIdeaId) ||
      ideas.find(
        (i) => i.title.trim().toLowerCase() === formTitle.trim().toLowerCase(),
      );
    const resolvedIdeaId = formIdeaId || linkedIdea?.id || '';
    const trimmedNotes = formNotes.trim();
    const formattedNotes =
      formTargetPlatform && !trimmedNotes.startsWith('[')
        ? `[${formTargetPlatform}] ${trimmedNotes}`.trim()
        : trimmedNotes;
    const targetMonth = formDate.slice(0, 7);

    try {
      await savePlannerItem({
        ideaId: resolvedIdeaId,
        analysisId: linkedIdea?.analysisId || '',
        title: formTitle.trim(),
        format: formFormat,
        scheduledDate: formDate,
        deadlineDate: formDeadline,
        weekLabel: `Minggu ${weekNum}`,
        monthKey: targetMonth,
        status: formStatus,
        notes: formattedNotes,
      });

      if (resolvedIdeaId) {
        await updateIdea(resolvedIdeaId, { status: 'planned' });
      }

      if (!showAllMonths && targetMonth) {
        setSelectedMonth(targetMonth);
      }
      setShowAddModal(false);
      setFormIdeaId('');
      setFormTitle('');
      setFormNotes('');
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal baru.');
    }
  };

  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Category Isolation Switcher: Umum vs CPNS & ASN vs Curiosity & Fun Facts vs English Made Easy */}
      {(englishLibraryEnabled || curiosityLibraryEnabled || cpnsLibraryEnabled) && (
        <div className="glass-panel rounded-3xl p-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setContentCategory('umum')}
              className={`inline-flex items-center gap-2 px-4 py-2 min-h-[36px] rounded-2xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                contentCategory === 'umum'
                  ? 'bg-[#0F7682] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Kategori Umum &amp; Jadwal</span>
            </button>
            {cpnsLibraryEnabled && (
              <button
                type="button"
                onClick={() => setContentCategory('cpns')}
                className={`inline-flex items-center gap-2 px-4 py-2 min-h-[36px] rounded-2xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  contentCategory === 'cpns'
                    ? 'bg-[#0F7682] text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>CPNS &amp; ASN</span>
              </button>
            )}
            {curiosityLibraryEnabled && (
              <button
                type="button"
                onClick={() => setContentCategory('curiosity')}
                className={`inline-flex items-center gap-2 px-4 py-2 min-h-[36px] rounded-2xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  contentCategory === 'curiosity'
                    ? 'bg-[#0F7682] text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Curiosity &amp; Fun Facts</span>
              </button>
            )}
            {englishLibraryEnabled && (
              <button
                type="button"
                onClick={() => setContentCategory('english')}
                className={`inline-flex items-center gap-2 px-4 py-2 min-h-[36px] rounded-2xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  contentCategory === 'english'
                    ? 'bg-[#0F7682] text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>English Made Easy (Library)</span>
              </button>
            )}
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-2">
            {contentCategory === 'cpns'
              ? 'Strategi CPNS 6 Pilar · Mix 30/20/20/15/10/5 · 4 Format Video'
              : contentCategory === 'curiosity'
              ? 'Ideasi & library 5 pilar Curiosity · Semua Format Konten'
              : contentCategory === 'english'
              ? 'Library English terpisah · 4 Pilar Anak SD (8–12 th)'
              : 'Perencanaan konten & jadwal upload'}
          </span>
        </div>
      )}

      {cpnsLibraryEnabled && contentCategory === 'cpns' ? (
        <CpnsLibraryPanel
          onScheduledTopic={(_topic, scheduledDate) => {
            setSelectedMonth(scheduledDate.slice(0, 7));
          }}
        />
      ) : curiosityLibraryEnabled && contentCategory === 'curiosity' ? (
        <CuriosityLibraryPanel
          onScheduledTopic={(_topic, scheduledDate) => {
            setSelectedMonth(scheduledDate.slice(0, 7));
          }}
        />
      ) : englishLibraryEnabled && contentCategory === 'english' ? (
        <EnglishLibraryPanel
          onScheduledTopic={(_topic, scheduledDate) => {
            setSelectedMonth(scheduledDate.slice(0, 7));
          }}
        />
      ) : (
        <>
          {/* Unified Navigation for Jadwal & Upload */}
          <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-2xl p-1.5 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1 min-w-max">
              {INTEGRATED_PUBLISHING_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = hubView === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setHubView(tab.key)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0F7682] text-white shadow-xs'
                        : 'text-[#5A6475] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setHubView('planner')}
                aria-current={hubView === 'planner' ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  hubView === 'planner'
                    ? 'bg-[#0F7682] text-white shadow-xs'
                    : 'text-[#5A6475] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                <span>Jadwal &amp; Ide</span>
              </button>
            </div>
          </div>

          {hubView !== 'planner' ? (
            <IntegratedPublishingPanel
              activeView={hubView}
              onChangeView={setHubView}
              onOpenPlannerAddModal={() => setShowAddModal(true)}
            />
          ) : (
            <div className="space-y-6">
          {/* Compact Progress Header */}
          <div className="glass-violet rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="rgba(148,163,184,0.28)"
                  strokeWidth="8"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                />
              </svg>
              <span className="absolute text-sm font-extrabold text-blue-950 dark:text-sky-100 font-mono-num">
                {pct}%
              </span>
            </div>

            <div>
              <p className="text-xs font-bold text-blue-900 dark:text-sky-300">
                {showAllMonths
                  ? 'Ringkasan Semua Bulan'
                  : `Target ${viewMode === 'bulanan' ? 'Bulan Ini' : 'Minggu Ini'}`}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 font-mono-num">
                {activeCompleted} / {targetGoal} Video Selesai
              </h2>
              <p className="text-xs text-blue-950/80 dark:text-sky-200/80 mt-0.5">
                {filteredItems.length} jadwal ditampilkan
                {!showAllMonths && otherMonthsCount > 0
                  ? ` · ${otherMonthsCount} jadwal lain di bulan berbeda`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowTargetEditor((prev) => !prev)}
              className="glass-input inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 dark:text-sky-300" />
              <span>Atur Target</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jadwal</span>
            </button>
          </div>
        </div>

        {showTargetEditor && (
          <div className="pt-4 border-t border-blue-200/70 dark:border-sky-400/20 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-bold text-blue-950 dark:text-sky-200 mb-1">
                Target Bulanan
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={monthlyTargetInput}
                onChange={(e) => setMonthlyTargetInput(Number(e.target.value))}
                className="glass-input w-24 px-3 py-1.5 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-blue-950 dark:text-sky-200 mb-1">
                Target Mingguan
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={weeklyTargetInput}
                onChange={(e) => setWeeklyTargetInput(Number(e.target.value))}
                className="glass-input w-24 px-3 py-1.5 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveTargets}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              {targetSavedToast ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Target Tersimpan</span>
                </>
              ) : (
                <span>Simpan Target</span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Main 3-Tab Switcher for Zero Overwhelm */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass-panel inline-flex flex-wrap p-1.5 rounded-full gap-1">
          <button
            type="button"
            onClick={() => setMainTab('schedule')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
              mainTab === 'schedule'
                ? 'bg-[#0F7682] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            Jadwal Saya ({filteredItems.length})
          </button>
          <button
            type="button"
            onClick={() => setMainTab('auto-ideas')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
              mainTab === 'auto-ideas'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            Ide Belum Dipakai ({ideaSuggestions.length})
          </button>
          <button
            type="button"
            onClick={() => setMainTab('assistant')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap transition-all ${
              mainTab === 'assistant'
                ? 'bg-[#0F7682] text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
            }`}
          >
            Jam Ramai Upload
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveModule('caption')}
          className="glass-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-sky-900 dark:text-sky-200 hover:brightness-98 cursor-pointer whitespace-nowrap"
        >
          <Wand2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
          <span>Buka Menu Caption Sosmed →</span>
        </button>
      </div>

      {/* TAB 1: JADWAL SAYA */}
      {mainTab === 'schedule' && (
        <div className="space-y-4">
          {ideaSuggestions.length > 0 && (
            <div className="glass-emerald rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-emerald-950 dark:text-emerald-200 font-medium">
                Anda punya <strong className="font-mono-num">{ideaSuggestions.length}</strong> ide tersimpan yang belum masuk jadwal.
              </p>
              <button
                type="button"
                onClick={() => setMainTab('auto-ideas')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Jadwalkan Otomatis Sekarang</span>
              </button>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="glass-panel flex flex-col gap-3 p-3.5 rounded-2xl">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul konten, format, catatan, tanggal, atau status di semua jadwal..."
                aria-label="Cari konten terjadwal"
                className="glass-input w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35 dark:focus:ring-[#25A4B2]/35"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-white/60 dark:bg-slate-800/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('bulanan')}
                  className={`px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg cursor-pointer transition-all whitespace-nowrap ${
                    viewMode === 'bulanan' ? 'bg-[#0F7682] text-white shadow-xs' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('mingguan')}
                  className={`px-3.5 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg cursor-pointer transition-all whitespace-nowrap ${
                    viewMode === 'mingguan' ? 'bg-[#0F7682] text-white shadow-xs' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Per Minggu
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isSearchingSchedule && (
                  <span className="text-[11px] font-semibold text-[#0B5C66] dark:text-[#7CD8E1] bg-[#E6F4F5] dark:bg-[#25A4B2]/15 border border-[#B4DCE0] dark:border-[#25A4B2]/35 px-2.5 py-1 rounded-lg whitespace-nowrap">
                    Mencari di semua bulan ({filteredItems.length})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllMonths((prev) => !prev)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer transition-all whitespace-nowrap ${
                    showAllMonths
                      ? 'bg-[#0F7682] text-white shadow-xs'
                      : 'glass-input text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700/70'
                  }`}
                >
                  Semua Bulan ({plannerItems.length})
                </button>

                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setShowAllMonths(false);
                  }}
                  className={`glass-input px-3 py-1.5 text-xs font-semibold rounded-xl text-slate-800 dark:text-slate-200 ${
                    showAllMonths || isSearchingSchedule ? 'opacity-65' : ''
                  }`}
                />

                {viewMode === 'mingguan' && (
                  <GlassSelect
                    value={selectedWeek}
                    onChange={setSelectedWeek}
                    options={[
                      { value: 'Semua', label: 'Semua Minggu' },
                      { value: 'Minggu 1', label: 'Minggu 1' },
                      { value: 'Minggu 2', label: 'Minggu 2' },
                      { value: 'Minggu 3', label: 'Minggu 3' },
                      { value: 'Minggu 4', label: 'Minggu 4' },
                    ]}
                    ariaLabel="Pilih minggu"
                    menuMinWidth={160}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-2xl"
                  />
                )}
              </div>
            </div>
          </div>

          {scheduleError && (
            <div className="glass-rose p-3.5 rounded-2xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scheduleError}</span>
            </div>
          )}

          {!isSearchingSchedule && !showAllMonths && otherMonthsCount > 0 && filteredItems.length > 0 && (
            <div className="glass-sky rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#0B5C66] dark:text-[#9BE2E8]">
              <span>
                Menampilkan jadwal bulan <strong className="font-mono-num">{selectedMonth}</strong>. Masih ada{' '}
                <strong className="font-mono-num">{otherMonthsCount}</strong> jadwal lain di bulan{' '}
                <strong className="font-mono-num">{otherMonthKeys.join(', ')}</strong>.
              </span>
              <button
                type="button"
                onClick={() => setShowAllMonths(true)}
                className="px-3 py-1 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white font-bold cursor-pointer whitespace-nowrap"
              >
                Tampilkan Semua Bulan ({plannerItems.length})
              </button>
            </div>
          )}

          {/* Status Summary & Quick Filter Strip */}
          {filteredItems.length > 0 && (
            <div className="glass-panel rounded-2xl p-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedStatusFilter('Semua')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                  selectedStatusFilter === 'Semua'
                    ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>Semua</span>
                <span className="font-mono-num opacity-80">({filteredItems.length})</span>
              </button>
              {PLANNER_STATUSES.map((status) => {
                const meta = getPlannerStatusMeta(status);
                const count = filteredItems.filter((i) => i.status === status).length;
                const isActive = selectedStatusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setSelectedStatusFilter(isActive ? 'Semua' : status)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                      isActive
                        ? meta.filterActiveClass
                        : 'bg-white/55 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isActive ? 'bg-white' : meta.dotClass
                      }`}
                      aria-hidden="true"
                    />
                    <span>{meta.label}</span>
                    <span className="font-mono-num opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="glass-violet rounded-3xl p-12 text-center">
              {isSearchingSchedule ? (
                <>
                  <Search className="w-10 h-10 text-[#0F7682] dark:text-[#25A4B2] mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
                    Jadwal tidak ditemukan
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mb-4 max-w-md mx-auto">
                    Tidak ada konten terjadwal yang cocok dengan &ldquo;{searchQuery.trim()}&rdquo;. Coba kata kunci lain atau hapus pencarian.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reset Pencarian</span>
                  </button>
                </>
              ) : (
                <>
                  <CalendarClock className="w-10 h-10 text-blue-600 dark:text-sky-300 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
                    Belum ada jadwal di bulan ini
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mb-4 max-w-md mx-auto">
                    {otherMonthsCount > 0
                      ? `Ada ${otherMonthsCount} jadwal tersimpan di bulan lain (${otherMonthKeys.join(', ')}). Klik tombol di bawah untuk melihat semua jadwal.`
                      : 'Anda bisa menambahkan jadwal manual atau menjadwalkan ide yang sudah disimpan secara otomatis.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {otherMonthsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllMonths(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-bold shadow-sm cursor-pointer"
                      >
                        <span>Tampilkan Semua Bulan ({plannerItems.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Jadwal</span>
                    </button>
                    {ideaSuggestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMainTab('auto-ideas')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Pilih Ide Tersimpan ({ideaSuggestions.length})</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : displayedItems.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Tidak ada jadwal dengan status "{getPlannerStatusMeta(selectedStatusFilter as PlannerStatus).label}"
                {isSearchingSchedule ? ` untuk pencarian "${searchQuery.trim()}"` : ''}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedStatusFilter('Semua')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  Tampilkan Semua Status
                </button>
                {isSearchingSchedule && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] text-xs font-semibold cursor-pointer"
                  >
                    Reset Pencarian
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-blue-200/60 dark:border-white/10 bg-blue-100/55 dark:bg-blue-500/15 text-xs font-bold text-blue-950 dark:text-sky-200">
                      <th className="py-3.5 px-5">Judul Konten</th>
                      <th className="py-3.5 px-4">Tanggal Tayang</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-5 text-right">Langkah Lanjutan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/60 dark:divide-white/10 text-sm">
                    {displayedItems.map((item) => {
                      const prodSummary = getPlannerProductionSummary(item, scripts, audios);
                      const linkedScript = findLinkedScriptForPlannerItem(item, scripts);
                      return (
                        <tr key={item.id} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                          <td className="py-3.5 px-5">
                            <button
                              type="button"
                              onClick={() => setSelectedPlanDetail(item)}
                              className="text-left group cursor-pointer w-full"
                              title="Klik untuk melihat detail jadwal & membuka naskah"
                            >
                              <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0F7682] dark:group-hover:text-[#25A4B2] transition-colors">
                                {item.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                                <ContentStatusLabel label={prodSummary.label} tone={prodSummary.tone} />
                                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                                  {item.format}
                                  {item.notes ? ` · ${item.notes}` : ''}
                                </p>
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                            {isFixedScheduleDate(item.scheduledDate) ? (
                              <span className="text-blue-900 dark:text-sky-300 font-semibold font-mono-num">
                                {item.scheduledDate} · {item.weekLabel}
                              </span>
                            ) : (
                              <div className="flex flex-col gap-1 min-w-[155px]">
                                <span className="text-[#0F7682] dark:text-[#57C2CE] font-semibold">
                                  {formatPlannerDateLabel(item.scheduledDate, 'Belum ada tanggal')}
                                </span>
                                <MonthDatePopupPicker
                                  value=""
                                  onChange={(pickedDate) => {
                                    if (!isFixedScheduleDate(pickedDate)) return;
                                    void updatePlannerItem(item.id, {
                                      scheduledDate: pickedDate,
                                      deadlineDate: pickedDate,
                                      weekLabel: computeWeekLabelFromDate(pickedDate),
                                      monthKey: pickedDate.slice(0, 7),
                                    });
                                  }}
                                  placeholder="Atur Tanggal Manual"
                                  ariaLabel={`Atur tanggal untuk ${item.title}`}
                                  className="px-2.5 py-1 text-[11px]"
                                />
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <GlassSelect
                              variant="badge"
                              value={item.status}
                              onChange={(v) =>
                                void updatePlannerItem(item.id, {
                                  status: v as PlannerStatus,
                                })
                              }
                              options={plannerStatusOptions}
                              ariaLabel={`Status untuk ${item.title}`}
                              menuMinWidth={200}
                              className="px-3 py-1.5 text-xs rounded-xl"
                            />
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {linkedScript && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedScriptToEdit(linkedScript);
                                    setActiveModule('naskah');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/35 bg-[#E6F4F5] dark:bg-[#25A4B2]/12 text-[#0B5C66] dark:text-[#7CD8E1] hover:bg-[#D5ECEE] dark:hover:bg-[#25A4B2]/20 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Buka Naskah</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPlanForCaption(item);
                                  setActiveModule('caption');
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <MessageCircleHeart className="w-3.5 h-3.5" />
                                <span>Buat Caption</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  requestDeleteConfirm({
                                    title: 'Hapus Jadwal Upload?',
                                    itemName: item.title,
                                    onConfirm: () => deletePlannerItem(item.id),
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                                aria-label="Hapus jadwal"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: IDE SIAP JADWAL OTOMATIS */}
      {mainTab === 'auto-ideas' && (
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white shadow-md shadow-emerald-500/20 flex items-center justify-center shrink-0">
                <Lightbulb className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Ide Video Belum Dipakai (Siap Masuk Jadwal)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Jadwal otomatis memasukkan ide ke Jadwal Saya tanpa tanggal sampai Anda mengaturnya manual atau menentukan tanggal upload lewat menu Caption.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {ideaSuggestions.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleAutoScheduleAllIdeas()}
                  disabled={autoSchedulingAll || Boolean(autoSchedulingId)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-md shadow-emerald-500/20 cursor-pointer whitespace-nowrap"
                >
                  {autoSchedulingAll ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menjadwalkan Semua...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Jadwalkan Semua ({ideaSuggestions.length})</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveModule('bank-ide')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Cari Ide di Bank Ide</span>
                </button>
              )}
            </div>
          </div>

          {scheduleError && (
            <div className="glass-rose p-3 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scheduleError}</span>
            </div>
          )}

          {autoScheduleFeedback && (
            <div className="glass-emerald p-3 rounded-xl text-xs font-medium text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                <span>{autoScheduleFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setMainTab('schedule')}
                className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
              >
                Lihat di Jadwal Saya →
              </button>
            </div>
          )}

          {ideaSuggestions.length === 0 ? (
            <div className="glass-emerald p-8 rounded-2xl text-center text-xs text-emerald-950 dark:text-emerald-200">
              Semua ide tersimpan Anda sudah masuk jadwal, atau belum ada ide baru di Bank Ide.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {ideaSuggestions.map((sugg) => {
                const isBusy = autoSchedulingId === sugg.idea.id || autoSchedulingAll;
                const ideaInfo = getIdeaScheduleInfo(sugg.idea, plannerItems, scripts, audios);
                return (
                  <div
                    key={sugg.idea.id}
                    className="glass-emerald rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-emerald-800 dark:text-emerald-300">
                          {sugg.recommendedPlatform} · {sugg.suggestedTimeWib} · Belum bertanggal
                        </span>
                        <ContentStatusLabel label={ideaInfo.shortLabel} tone={ideaInfo.statusTone} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {sugg.idea.title}
                      </h4>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{sugg.reason}</p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleAutoScheduleSingleIdea(sugg)}
                        disabled={isBusy}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {autoSchedulingId === sugg.idea.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menjadwalkan...</span>
                          </>
                        ) : (
                          <>
                            <Wand2 className="w-3.5 h-3.5" />
                            <span>Jadwalkan Otomatis</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setFormIdeaId(sugg.idea.id);
                          setFormTitle(sugg.idea.title);
                          setFormFormat(sugg.idea.format);
                          setFormTargetPlatform(sugg.recommendedPlatform);
                          setFormDate(sugg.suggestedDate);
                          setFormDeadline(sugg.suggestedDeadlineDate);
                          setFormStatus('Terjadwal');
                          setFormNotes(
                            `[${sugg.recommendedPlatform} · ${sugg.suggestedTimeWib}] ${sugg.idea.hook}`,
                          );
                          setShowAddModal(true);
                        }}
                        className="glass-input px-3 py-2 rounded-xl hover:bg-white dark:hover:bg-slate-700/70 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Atur Tanggal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ASISTEN JAM UPLOAD */}
      {mainTab === 'assistant' && (
        <div className="glass-panel rounded-3xl p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#0F7682] text-white flex items-center justify-center shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Asisten Jam Upload Terbaik
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      {activeAdvice.assistantGreeting}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={assistantFocusTopic}
                    onChange={(e) => setAssistantFocusTopic(e.target.value)}
                    placeholder="Topik minggu ini (opsional)"
                    className="glass-input w-full sm:w-52 px-3.5 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAskAssistantAi()}
                    disabled={loadingAdvice}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    {loadingAdvice ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mencari Saran...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5 text-cyan-100" />
                        <span>Minta Saran AI</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {loadingAdvice && adviceRetryStatus && (
                <div className="glass-sky p-3 rounded-xl text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#0F7682] dark:text-[#57C2CE]" />
                  <span>{adviceRetryStatus}</span>
                </div>
              )}

              {adviceError && (
                <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{adviceError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAskAssistantAi()}
                    disabled={loadingAdvice}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              )}

              {/* Proactive Reminders Strip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeAdvice.reminders.map((rem, idx) => {
                  const boxStyle =
                    rem.urgency === 'penting'
                      ? 'glass-rose text-rose-950 dark:text-rose-200'
                      : rem.urgency === 'aman'
                      ? 'glass-emerald text-emerald-950 dark:text-emerald-200'
                      : 'glass-sky text-[#0B5C66] dark:text-[#9BE2E8]';
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl flex items-start gap-2.5 ${boxStyle}`}
                    >
                      <BellRing className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                          {rem.actionHint}
                        </p>
                        <p className="text-xs leading-relaxed mt-0.5">{rem.message}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 3 Platform Upload Schedule Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {activeAdvice.platformSchedules.map((sched) => {
                  const theme =
                    sched.platform === 'TikTok'
                      ? {
                          card: 'glass-pink glass-card-sheen',
                          title: 'text-slate-900 dark:text-pink-100',
                          accent: 'text-sky-700 dark:text-sky-300',
                          btn: 'bg-[#0F7682] hover:bg-[#0B606B] text-white',
                        }
                      : sched.platform === 'Instagram Reels'
                      ? {
                          card: 'glass-violet glass-card-sheen',
                          title: 'text-blue-950 dark:text-sky-100',
                          accent: 'text-blue-700 dark:text-sky-300',
                          btn: 'bg-[#0F7682] hover:bg-[#0F7682] text-white',
                        }
                      : {
                          card: 'glass-sky glass-card-sheen',
                          title: 'text-[#0B5C66] dark:text-[#D7F0F2]',
                          accent: 'text-[#0F7682] dark:text-[#57C2CE]',
                          btn: 'bg-[#0F7682] hover:bg-[#0B606B] text-white',
                        };

                  return (
                    <div
                      key={sched.platform}
                      className={`rounded-2xl p-4.5 flex flex-col justify-between gap-3.5 ${theme.card}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className={`text-sm font-extrabold ${theme.title}`}>{sched.platform}</h4>
                          <span className={`text-[11px] font-bold ${theme.accent}`}>
                            {sched.frequency}
                          </span>
                        </div>

                        <div className="space-y-1 text-xs text-slate-800 dark:text-slate-200">
                          <p>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">Hari Ramai:</span>{' '}
                            {sched.bestDays}
                          </p>
                          <p className="flex items-start gap-1.5">
                            <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-600 dark:text-slate-400" />
                            <span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">Jam Tayang:</span>{' '}
                              {sched.bestTimes}
                            </span>
                          </p>
                        </div>

                        <div className="glass-input p-2.5 rounded-xl text-xs">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Contoh Judul Singkat:
                          </p>
                          <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">"{sched.suggestedTitle}"</p>
                        </div>

                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">{sched.assistantTip}</p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleScheduleFromPlatform(sched)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer ${theme.btn}`}
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Jadwalkan ({sched.suggestedNextSlotDate})</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
            </div>
          )}

      {/* Add Planner Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45">
          <form
            onSubmit={handleCreateItem}
            className="glass-shell w-full max-w-lg rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Tambah Jadwal Konten</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="glass-pink rounded-2xl p-3">
              <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1">
                Ambil dari Ide Belum Dijadwalkan (Opsional)
              </label>
              <GlassSelect
                value={formIdeaId}
                onChange={handleSelectIdeaInForm}
                options={[
                  { value: '', label: '-- Atau ketik judul sendiri --' },
                  ...ideas
                    .filter((i) => {
                      const info = getIdeaScheduleInfo(i, plannerItems, scripts, audios);
                      return !info.linkedPlan || i.id === formIdeaId;
                    })
                    .map((i) => {
                      const info = getIdeaScheduleInfo(i, plannerItems, scripts, audios);
                      const toneStyle = CONTENT_STATUS_TONES[info.statusTone];
                      return {
                        value: i.id,
                        label: i.title,
                        badgeText: info.shortLabel,
                        badgeClass: toneStyle.badgeClass,
                        dotClass: toneStyle.dotClass,
                      };
                    }),
                ]}
                ariaLabel="Ambil dari Ide Belum Dipakai"
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
            </div>

            <div className="glass-sky rounded-2xl p-3">
              <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1">
                Judul Video
              </label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Judul konten yang akan dibuat"
                className="glass-input w-full px-3.5 py-2.5 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Platform Upload
                </label>
                <GlassSelect
                  value={formTargetPlatform}
                  onChange={setFormTargetPlatform}
                  options={[
                    { value: 'TikTok · IG Reels · Shorts', label: 'Semua (TikTok, IG Reels, YouTube Shorts)' },
                    { value: 'TikTok', label: 'TikTok' },
                    { value: 'Instagram Reels', label: 'Instagram Reels' },
                    { value: 'YouTube Shorts', label: 'YouTube Shorts' },
                  ]}
                  ariaLabel="Platform Upload"
                  className="w-full px-3.5 py-2 text-sm rounded-2xl"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">Gaya Video</label>
                <GlassSelect
                  value={formFormat}
                  onChange={setFormFormat}
                  options={IDEA_FORMATS}
                  ariaLabel="Gaya Video"
                  className="w-full px-3.5 py-2 text-sm rounded-2xl"
                />
              </div>
              <div className="glass-emerald rounded-2xl p-3">
                <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-200 mb-1">Status</label>
                <GlassSelect
                  value={formStatus}
                  onChange={(v) => setFormStatus(v as PlannerStatus)}
                  options={plannerStatusOptions}
                  ariaLabel="Status"
                  className="w-full px-3.5 py-2 text-sm rounded-2xl"
                />
              </div>
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Tanggal Tayang
                </label>
                <MonthDatePopupPicker
                  value={formDate}
                  onChange={setFormDate}
                  ariaLabel="Tanggal Tayang"
                  className="py-2 text-xs"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">
                  Batas Selesai
                </label>
                <MonthDatePopupPicker
                  value={formDeadline}
                  onChange={setFormDeadline}
                  ariaLabel="Batas Selesai"
                  className="py-2 text-xs"
                />
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-3">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Catatan</label>
              <textarea
                rows={2}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>

            {scheduleError && (
              <div className="glass-rose p-3 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{scheduleError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedPlanDetail && (() => {
        const linkedScript = findLinkedScriptForPlannerItem(selectedPlanDetail, scripts);
        const prodSummary = getPlannerProductionSummary(selectedPlanDetail, scripts, audios);
        const statusMeta = getPlannerStatusMeta(selectedPlanDetail.status);
        return (
          <ScheduleScriptDetailModal
            title={selectedPlanDetail.title}
            subtitle={selectedPlanDetail.format}
            statusLabel={statusMeta.label}
            scheduledDate={selectedPlanDetail.scheduledDate}
            weekLabel={selectedPlanDetail.weekLabel}
            notes={selectedPlanDetail.notes}
            linkedScript={linkedScript}
            hasAudio={prodSummary.hasAudio}
            canMarkPublished={selectedPlanDetail.status !== 'Selesai Dipublikasikan'}
            onClose={() => setSelectedPlanDetail(null)}
            onOpenScript={(script) => {
              setSelectedScriptToEdit(script);
              setActiveModule('naskah');
            }}
            onCreateCaption={() => {
              const target = selectedPlanDetail;
              setSelectedPlanDetail(null);
              setSelectedPlanForCaption(target);
              setActiveModule('caption');
            }}
            onMarkPublished={() => {
              const target = selectedPlanDetail;
              void updatePlannerItem(target.id, { status: 'Selesai Dipublikasikan' });
              setSelectedPlanDetail(null);
            }}
          />
        );
      })()}
        </>
      )}
    </div>
  );
}
