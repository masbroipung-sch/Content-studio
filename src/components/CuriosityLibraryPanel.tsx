import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { GlassSelect } from './GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  CURIOSITY_IDEATION_MODES,
  CURIOSITY_LIBRARY_IDENTITY,
  CURIOSITY_LIBRARY_VERSION,
  CURIOSITY_PILLARS,
  collectExistingCuriosityHistory,
  getCuriosityTopicProductionStatus,
  isTopicDuplicateInCuriosityLibrary,
  loadCustomCuriosityTopics,
  saveCustomCuriosityTopics,
  type CuriosityIdeaOutput,
  type CuriosityIdeationMode,
  type CuriosityPillar,
  type CuriosityPillarId,
  type CuriosityTopicHandoff,
  type CustomCuriosityTopic,
} from '../data/curiosityContentLibrary';
import { ApiError, callProtectedApi } from '../lib/apiClient';

interface SelectedLibraryTopicState {
  pillar: CuriosityPillar;
  subSectionTitle: string;
  topicTitle: string;
  isCustom: boolean;
  customId?: string;
  customMeta?: CustomCuriosityTopic;
}

export function CuriosityLibraryPanel({
  onScheduledTopic,
}: {
  onScheduledTopic?: (topicTitle: string, scheduledDate: string) => void;
}) {
  const {
    user,
    workspace,
    analyses,
    ideas,
    plannerItems,
    scripts,
    saveIdea,
    savePlannerItem,
    requestDeleteConfirm,
    setSelectedCuriosityTopicForScript,
    setActiveModule,
  } = useWorkspace();

  const [panelView, setPanelView] = useState<'library' | 'ideation'>('library');
  const [activePillarId, setActivePillarId] = useState<'all' | CuriosityPillarId>('pilar-a');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'tersedia' | 'diproduksi'>('semua');
  const [customTopics, setCustomTopics] = useState<CustomCuriosityTopic[]>(() =>
    loadCustomCuriosityTopics(user?.uid),
  );

  useEffect(() => {
    setCustomTopics(loadCustomCuriosityTopics(user?.uid));
  }, [user?.uid]);

  // Add new custom topic state
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicPillarId, setNewTopicPillarId] = useState<CuriosityPillarId>('pilar-a');
  const [newTopicSubSection, setNewTopicSubSection] = useState('Topik Tambahan');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [addTopicError, setAddTopicError] = useState('');

  // Selected topic (no auto script/audio/video generation!)
  const [selectedTopic, setSelectedTopic] = useState<SelectedLibraryTopicState | null>(null);

  // Schedule modal state
  const [schedulingPayload, setSchedulingPayload] = useState<{
    pillar: CuriosityPillar;
    topicTitle: string;
    extraNotes?: string;
  } | null>(null);
  const [schedDate, setSchedDate] = useState(new Date().toISOString().slice(0, 10));
  const [schedDeadline, setSchedDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [schedPlatform, setSchedPlatform] = useState('Semua Platform (YouTube, Shorts, Reels, TikTok)');
  const [schedNotes, setSchedNotes] = useState('');
  const [feedbackToast, setFeedbackToast] = useState('');

  // AI Ideation Assistant (6 Modes) state
  const [ideationMode, setIdeationMode] = useState<CuriosityIdeationMode>('brainstorming');
  const [ideationPillarId, setIdeationPillarId] = useState<CuriosityPillarId>('pilar-a');
  const [ideationContentFormat, setIdeationContentFormat] = useState(
    'Konten Umum Fleksibel (Shorts & YouTube Panjang)',
  );
  const [ideationTopicFocus, setIdeationTopicFocus] = useState('');
  const [ideationAudience, setIdeationAudience] = useState(
    'Penonton umum Indonesia yang suka fakta ringan & rasa penasaran',
  );
  const [ideationVisualStyle, setIdeationVisualStyle] = useState(
    'Visual edukatif / kartun 2D ekspresif (fleksibel)',
  );
  const [ideationCount, setIdeationCount] = useState(5);
  const [calendarHorizon, setCalendarHorizon] = useState('Mingguan (7 Hari)');

  const [generatingIdeas, setGeneratingIdeas] = useState(false);
  const [ideationProgress, setIdeationProgress] = useState('');
  const [ideationError, setIdeationError] = useState('');
  const [ideationSummary, setIdeationSummary] = useState('');
  const [generatedIdeas, setGeneratedIdeas] = useState<CuriosityIdeaOutput[]>([]);
  const [expandedBeatsIdx, setExpandedBeatsIdx] = useState<number | null>(0);
  const [savedLibraryTitles, setSavedLibraryTitles] = useState<Set<string>>(new Set());
  const [savedBankIdeTitles, setSavedBankIdeTitles] = useState<Set<string>>(new Set());
  const [savingBankIdeIdx, setSavingBankIdeIdx] = useState<number | null>(null);

  const ideationLockRef = useRef(false);
  const ideationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      ideationAbortRef.current?.abort();
    };
  }, []);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(''), 4000);
  };

  // Merge built-in 5 pillars & sub-sections with user's custom Curiosity topics
  const pillarsWithMergedTopics = useMemo(() => {
    return CURIOSITY_PILLARS.map((pillar) => {
      const matchingCustom = customTopics.filter((c) => c.pillarId === pillar.id);
      const subSections = [
        ...pillar.subSections.map((sub) => ({
          ...sub,
          items: sub.topics.map((topic) => ({
            topic,
            isCustom: false as const,
            customId: undefined as string | undefined,
            customMeta: undefined as CustomCuriosityTopic | undefined,
          })),
        })),
        ...(matchingCustom.length > 0
          ? [
              {
                id: `${pillar.id}-custom`,
                title: 'Topik Tambahan Saya',
                topics: matchingCustom.map((c) => c.topic),
                items: matchingCustom.map((c) => ({
                  topic: c.topic,
                  isCustom: true as const,
                  customId: c.id,
                  customMeta: c,
                })),
              },
            ]
          : []),
      ];
      return { ...pillar, subSections };
    });
  }, [customTopics]);

  const stats = useMemo(() => {
    let total = 0;
    let produced = 0;
    const perPillar: Record<string, { total: number; produced: number }> = {};

    pillarsWithMergedTopics.forEach((pillar) => {
      let pTotal = 0;
      let pProduced = 0;
      pillar.subSections.forEach((sub) => {
        sub.items.forEach((item) => {
          pTotal++;
          total++;
          const st = getCuriosityTopicProductionStatus(item.topic, {
            plannerItems,
            scripts,
            ideas,
            analyses,
          });
          if (st.isProduced) {
            pProduced++;
            produced++;
          }
        });
      });
      perPillar[pillar.id] = { total: pTotal, produced: pProduced };
    });

    return { total, produced, available: total - produced, perPillar };
  }, [pillarsWithMergedTopics, plannerItems, scripts, ideas, analyses]);

  const visiblePillars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pillarsWithMergedTopics
      .filter((p) => activePillarId === 'all' || p.id === activePillarId)
      .map((pillar) => {
        const filteredSubs = pillar.subSections
          .map((sub) => {
            const filteredItems = sub.items
              .map((item) => ({
                ...item,
                status: getCuriosityTopicProductionStatus(item.topic, {
                  plannerItems,
                  scripts,
                  ideas,
                  analyses,
                }),
              }))
              .filter((entry) => {
                const matchesSearch =
                  !q ||
                  entry.topic.toLowerCase().includes(q) ||
                  sub.title.toLowerCase().includes(q) ||
                  pillar.title.toLowerCase().includes(q) ||
                  pillar.focus.toLowerCase().includes(q);
                const matchesStatus =
                  statusFilter === 'semua'
                    ? true
                    : statusFilter === 'tersedia'
                    ? !entry.status.isProduced
                    : entry.status.isProduced;
                return matchesSearch && matchesStatus;
              });
            return { ...sub, items: filteredItems };
          })
          .filter((sub) => sub.items.length > 0);
        return { ...pillar, filteredSubs };
      })
      .filter((p) => p.filteredSubs.length > 0);
  }, [pillarsWithMergedTopics, activePillarId, searchQuery, statusFilter, plannerItems, scripts, ideas, analyses]);

  const existingHistory = useMemo(
    () =>
      collectExistingCuriosityHistory({
        ideas,
        plannerItems,
        scripts,
        analyses,
        customTopics,
      }),
    [ideas, plannerItems, scripts, analyses, customTopics],
  );

  const handleAddCustomTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTopicTitle.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setAddTopicError('Tuliskan topik materi umum yang menarik terlebih dahulu.');
      return;
    }
    if (isTopicDuplicateInCuriosityLibrary(cleaned, customTopics)) {
      setAddTopicError(
        'Topik ini sudah ada di library Curiosity & Fun Facts. Gunakan topik lain agar tidak duplikat.',
      );
      return;
    }

    const subTitle = newTopicSubSection.trim() || 'Topik Tambahan';
    const newItem: CustomCuriosityTopic = {
      id: `cur_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pillarId: newTopicPillarId,
      subSectionTitle: subTitle,
      topic: cleaned,
      createdAt: new Date().toISOString(),
    };
    const next = [newItem, ...customTopics];
    setCustomTopics(next);
    saveCustomCuriosityTopics(user?.uid, next);
    setNewTopicTitle('');
    setAddTopicError('');
    setShowAddTopic(false);
    setActivePillarId(newTopicPillarId);

    const targetPillar = CURIOSITY_PILLARS.find((p) => p.id === newTopicPillarId);
    if (targetPillar) {
      setSelectedTopic({
        pillar: targetPillar,
        subSectionTitle: subTitle,
        topicTitle: newItem.topic,
        isCustom: true,
        customId: newItem.id,
        customMeta: newItem,
      });
    }
  };

  const handleDeleteCustomTopic = (customId: string, topicTitle: string) => {
    requestDeleteConfirm({
      title: 'Hapus Topik Curiosity?',
      itemName: topicTitle,
      onConfirm: () => {
        const next = customTopics.filter((c) => c.id !== customId);
        setCustomTopics(next);
        saveCustomCuriosityTopics(user?.uid, next);
        if (selectedTopic?.customId === customId) {
          setSelectedTopic(null);
        }
      },
    });
  };

  const handleOpenScheduleModal = (
    pillar: CuriosityPillar,
    topicTitle: string,
    extraNotes = '',
  ) => {
    setSchedulingPayload({ pillar, topicTitle, extraNotes });
    setSchedDate(new Date().toISOString().slice(0, 10));
    setSchedDeadline(new Date().toISOString().slice(0, 10));
    setSchedPlatform('Semua Platform (YouTube, Shorts, Reels, TikTok)');
    setSchedNotes(extraNotes);
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingPayload) return;
    const day = Number(schedDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));
    const pillarTag = `Curiosity & Fun Facts · ${schedulingPayload.pillar.code} (${schedulingPayload.pillar.title})`;
    const extraNote = schedNotes.trim();

    await savePlannerItem({
      ideaId: '',
      analysisId: '',
      title: schedulingPayload.topicTitle,
      format: 'Animasi edukatif',
      scheduledDate: schedDate,
      deadlineDate: schedDeadline,
      weekLabel: `Minggu ${weekNum}`,
      monthKey: schedDate.slice(0, 7),
      status: 'Terjadwal',
      notes: `[${pillarTag} · ${schedPlatform}]${extraNote ? ` ${extraNote}` : ''}`,
    });

    const bookedTitle = schedulingPayload.topicTitle;
    const bookedDate = schedDate;
    setSchedulingPayload(null);
    showToast(`"${bookedTitle}" dijadwalkan untuk ${bookedDate} dan ditandai di library.`);
    if (onScheduledTopic) onScheduledTopic(bookedTitle, bookedDate);
  };

  const handleSendTopicToScript = (handoff: CuriosityTopicHandoff) => {
    setSelectedCuriosityTopicForScript(handoff);
    setActiveModule('naskah');
  };

  const handleDevelopTopicWithAi = (pillarId: CuriosityPillarId, topicTitle: string) => {
    setIdeationMode('topic_development');
    setIdeationPillarId(pillarId);
    setIdeationTopicFocus(topicTitle);
    setPanelView('ideation');
  };

  const handleRunCuriosityIdeation = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (ideationLockRef.current || generatingIdeas) return;

    if (ideationMode === 'topic_development' && !ideationTopicFocus.trim()) {
      setIdeationError('Tulis atau pilih 1 topik spesifik terlebih dahulu untuk Mode 4 (Pengembangan Topik).');
      return;
    }

    const controller = new AbortController();
    ideationAbortRef.current = controller;
    ideationLockRef.current = true;
    setGeneratingIdeas(true);
    setIdeationError('');
    setIdeationProgress('Menyusun ide Curiosity & Fun Facts...');

    try {
      const res = await callProtectedApi<{
        mode: CuriosityIdeationMode;
        modeSummary: string;
        ideas: CuriosityIdeaOutput[];
      }>(
        '/api/ai/curiosity-ideation',
        {
          mode: ideationMode,
          pillarId: ideationPillarId,
          topicFocus: ideationTopicFocus.trim(),
          targetAudience: ideationAudience.trim(),
          visualStyle: ideationVisualStyle.trim(),
          contentFormat: ideationContentFormat,
          count: ideationMode === 'topic_development' ? 1 : ideationCount,
          calendarHorizon,
          existingTopics: existingHistory,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setIdeationProgress(msg),
          signal: controller.signal,
        },
      );

      setIdeationSummary(res.modeSummary || '');
      setGeneratedIdeas(Array.isArray(res.ideas) ? res.ideas : []);
      setExpandedBeatsIdx(res.ideas?.length === 1 ? 0 : null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        return;
      }
      setIdeationError(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      if (ideationAbortRef.current === controller) {
        ideationAbortRef.current = null;
      }
      ideationLockRef.current = false;
      setGeneratingIdeas(false);
      setIdeationProgress('');
    }
  };

  const handleSaveGeneratedToLibrary = (item: CuriosityIdeaOutput) => {
    const titleToSave = item.mainQuestion || item.title;
    if (isTopicDuplicateInCuriosityLibrary(titleToSave, customTopics)) {
      showToast(`"${titleToSave}" sudah ada di library.`);
      setSavedLibraryTitles((prev) => new Set(prev).add(item.title));
      return;
    }

    const newItem: CustomCuriosityTopic = {
      id: `cur_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pillarId: item.pillarId,
      topic: titleToSave,
      hook: item.hook,
      storyAngle: item.storyAngle,
      answerSummary: item.answerSummary,
      visualPotential: item.visualPotential,
      accuracyNote: item.accuracyNote,
      createdAt: new Date().toISOString(),
    };
    const next = [newItem, ...customTopics];
    setCustomTopics(next);
    saveCustomCuriosityTopics(user?.uid, next);
    setSavedLibraryTitles((prev) => new Set(prev).add(item.title));
    showToast(`"${titleToSave}" disimpan ke library Curiosity (${item.pillarLabel}).`);
  };

  const handleSaveGeneratedToBankIde = async (item: CuriosityIdeaOutput, idx: number) => {
    if (savingBankIdeIdx !== null) return;
    setSavingBankIdeIdx(idx);
    try {
      const beatsSummary = item.storytellingBeats
        ? `Alur Cerita: [Hook] ${item.storytellingBeats.hook0to3s} -> [Build-Up] ${item.storytellingBeats.curiosityBuildUp3to10s} -> [Jelaskan] ${item.storytellingBeats.explanation10to30s} -> [Payoff] ${item.storytellingBeats.payoff30to45s}`
        : item.answerSummary;

      const estimatedDuration = ideationContentFormat.includes('Panjang')
        ? '4–8 menit'
        : ideationContentFormat.includes('Pendek')
        ? '45–60 detik'
        : '1–3 menit';

      await saveIdea({
        analysisId: '',
        title: item.title,
        mainTopic: item.mainQuestion || item.title,
        targetAudience: ideationAudience.trim() || 'Penonton Umum & Pelajar',
        hook: item.hook,
        angle: `[${item.pillarLabel}] ${item.storyAngle}`,
        summary: `${item.answerSummary} ${beatsSummary}`.trim().slice(0, 1200),
        keyMessage: item.answerSummary,
        format: 'Animasi edukatif',
        estimatedDuration,
        visualSuggestions: item.visualPotential,
        whyWorthCreating: item.accuracyNote,
        status: 'draft',
      });
      setSavedBankIdeTitles((prev) => new Set(prev).add(item.title));
      showToast(`Ide "${item.title}" berhasil disimpan ke Bank Ide Konten.`);
    } catch (err) {
      setIdeationError(
        err instanceof Error ? err.message : 'Gagal menyimpan ide ke Bank Ide.',
      );
    } finally {
      setSavingBankIdeIdx(null);
    }
  };

  const activeModeMeta =
    CURIOSITY_IDEATION_MODES.find((m) => m.id === ideationMode) ||
    CURIOSITY_IDEATION_MODES[0];

  const selectedStatus = selectedTopic
    ? getCuriosityTopicProductionStatus(selectedTopic.topicTitle, {
        plannerItems,
        scripts,
        ideas,
        analyses,
      })
    : null;

  return (
    <div className="space-y-5">
      {/* Library Identity & View Mode Card */}
      <div className="glass-sky rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#0F7682] dark:bg-[#25A4B2] text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {CURIOSITY_LIBRARY_IDENTITY.name}
                </h2>
                <span className="text-[11px] font-mono-num font-semibold text-[#0B5C66] dark:text-[#7CD8E1]">
                  v{CURIOSITY_LIBRARY_VERSION}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed max-w-3xl">
                {CURIOSITY_LIBRARY_IDENTITY.positioning}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/75 dark:bg-[#162126]/80 border border-[#D5E6E7] dark:border-[#253740]">
              <button
                type="button"
                onClick={() => setPanelView('library')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  panelView === 'library'
                    ? 'bg-[#0F7682] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Library 5 Pilar</span>
              </button>
              <button
                type="button"
                onClick={() => setPanelView('ideation')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  panelView === 'ideation'
                    ? 'bg-[#0F7682] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Asisten Ideasi (6 Mode)</span>
              </button>
            </div>

            {panelView === 'library' && (
              <button
                type="button"
                onClick={() => {
                  setShowAddTopic((prev) => !prev);
                  setAddTopicError('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[36px] rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Topik</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Format &amp; Visual
            </p>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {CURIOSITY_LIBRARY_IDENTITY.formatFocus}
            </p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Target &amp; Channel
            </p>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              Fleksibel (Bebas Kreator)
            </p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Topik Tersedia
            </p>
            <p className="font-bold text-sky-800 dark:text-sky-300 font-mono-num mt-0.5">
              {stats.available} dari {stats.total} topik
            </p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Sudah Diproduksi
            </p>
            <p className="font-bold text-emerald-700 dark:text-emerald-300 font-mono-num mt-0.5">
              {stats.produced} topik
            </p>
          </div>
        </div>
      </div>

      {feedbackToast && (
        <div className="glass-emerald rounded-2xl px-4 py-3 text-xs font-medium text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {panelView === 'library' ? (
        <>
          {/* Add Custom Topic Form */}
          {showAddTopic && (
            <form onSubmit={handleAddCustomTopic} className="glass-panel rounded-3xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Tambah Topik Baru ke Curiosity &amp; Fun Facts
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Masukkan topik materi umum yang menarik (bukan judul video), agar Anda bebas mengeksplorasi sudut cerita &amp; ide.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddTopic(false)}
                  className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Tutup form tambah topik"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Pilar Konten
                  </label>
                  <GlassSelect
                    value={newTopicPillarId}
                    onChange={(v) => setNewTopicPillarId(v as CuriosityPillarId)}
                    options={CURIOSITY_PILLARS.map((p) => ({
                      value: p.id,
                      label: `${p.code} – ${p.title}`,
                    }))}
                    ariaLabel="Pilih Pilar Curiosity"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sub-Kategori
                  </label>
                  <input
                    type="text"
                    value={newTopicSubSection}
                    onChange={(e) => setNewTopicSubSection(e.target.value)}
                    placeholder="Misal: Topik Tambahan"
                    className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Topik Materi Umum (Bukan Judul)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTopicTitle}
                      onChange={(e) => {
                        setNewTopicTitle(e.target.value);
                        setAddTopicError('');
                      }}
                      placeholder="Contoh: Fenomena Bioluminesensi di Laut"
                      className="glass-input flex-1 px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
              </div>

              {addTopicError && (
                <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                  {addTopicError}
                </p>
              )}
            </form>
          )}

          {/* 5 Core Pillars Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {CURIOSITY_PILLARS.map((pillar) => {
              const isSelected = activePillarId === pillar.id;
              const pStat = stats.perPillar[pillar.id] || { total: 0, produced: 0 };
              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => setActivePillarId(pillar.id)}
                  className={`rounded-2xl p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    pillar.accentClass
                  } ${
                    isSelected
                      ? 'ring-2 ring-[#0F7682] dark:ring-[#25A4B2] shadow-md'
                      : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${pillar.badgeClass}`}>
                      {pillar.code}
                    </span>
                    <span className="text-[11px] font-mono-num font-bold text-slate-700 dark:text-slate-300">
                      {pStat.produced}/{pStat.total}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      {pillar.title}
                    </h3>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                      {pillar.focus}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Filter & Search Bar */}
          <div className="glass-panel rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActivePillarId('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  activePillarId === 'all'
                    ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900'
                    : 'glass-input text-slate-700 dark:text-slate-300'
                }`}
              >
                Semua 5 Pilar
              </button>
              <div className="h-4 w-px bg-slate-300/60 dark:bg-white/10 mx-1 hidden sm:block" />
              {(
                [
                  { id: 'semua', label: `Semua (${stats.total})` },
                  { id: 'tersedia', label: `Belum Diproduksi (${stats.available})` },
                  { id: 'diproduksi', label: `Sudah Diproduksi (${stats.produced})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-[#0F7682] text-white shadow-xs'
                      : 'glass-input text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari topik materi atau fun facts..."
                className="glass-input w-full pl-8 pr-3 py-1.5 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Selected Topic Action Panel (No automatic script/audio/video generation) */}
          {selectedTopic && (
            <div className="glass-panel rounded-3xl p-5 border-2 border-[#0F7682]/40 dark:border-[#25A4B2]/35 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${selectedTopic.pillar.badgeClass}`}>
                      {selectedTopic.pillar.code} – {selectedTopic.pillar.title}
                    </span>
                    <span className="font-semibold text-slate-600 dark:text-slate-400">
                      {selectedTopic.subSectionTitle}
                    </span>
                    {selectedStatus && (
                      <span
                        className={`text-[11px] font-bold ${
                          selectedStatus.isCompleted
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : selectedStatus.isScheduled
                            ? 'text-blue-700 dark:text-sky-300'
                            : 'text-[#0B5C66] dark:text-[#7CD8E1]'
                        }`}
                      >
                        Status: {selectedStatus.label}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {selectedTopic.topicTitle}
                  </h3>
                  {selectedTopic.customMeta?.answerSummary ? (
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
                      {selectedTopic.customMeta.answerSummary}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Topik materi umum · Bebas dieksplorasi menjadi berbagai judul, sudut cerita, dan format konten · Naskah hanya dibuat saat Anda memilih tahap produksi.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleDevelopTopicWithAi(selectedTopic.pillar.id, selectedTopic.topicTitle)
                    }
                    className="glass-sky inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] hover:brightness-95 cursor-pointer whitespace-nowrap"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Kembangkan Konsep (Mode 4)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleOpenScheduleModal(selectedTopic.pillar, selectedTopic.topicTitle)
                    }
                    className="glass-violet inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-950 dark:text-sky-200 hover:brightness-95 cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Jadwalkan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSendTopicToScript({
                        pillarId: selectedTopic.pillar.id,
                        pillarLabel: `${selectedTopic.pillar.code} – ${selectedTopic.pillar.title}`,
                        subSectionTitle: selectedTopic.subSectionTitle,
                        topicTitle: selectedTopic.topicTitle,
                        mainQuestion: selectedTopic.topicTitle,
                        hook: selectedTopic.customMeta?.hook,
                        storyAngle: selectedTopic.customMeta?.storyAngle,
                        answerSummary: selectedTopic.customMeta?.answerSummary,
                        visualPotential: selectedTopic.customMeta?.visualPotential,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Tulis Naskah</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedTopic(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Tutup detail topik"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Topics List Grouped by Pillar & Sub-section */}
          {visiblePillars.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-2">
              <Compass className="w-8 h-8 text-[#0F7682] dark:text-[#25A4B2] mx-auto" />
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Tidak ada topik yang cocok dengan filter pencarian Anda
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Ubah kata kunci, pilih "Semua 5 Pilar", atau minta AI mencari ide baru di Asisten Ideasi.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePillars.map((pillar) => (
                <div key={pillar.id} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/60 dark:border-white/10 pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${pillar.badgeClass}`}>
                        {pillar.code}
                      </span>
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                          {pillar.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{pillar.focus}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIdeationMode('by_pillar');
                        setIdeationPillarId(pillar.id);
                        setPanelView('ideation');
                      }}
                      className="glass-sky inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] hover:brightness-95 cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Cari Ide Baru di Pilar Ini</span>
                    </button>
                  </div>

                  <div className="space-y-4">
                    {pillar.filteredSubs.map((sub) => (
                      <div key={sub.id} className="space-y-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          {sub.title} ({sub.items.length})
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {sub.items.map((item) => {
                            const isActive =
                              selectedTopic?.topicTitle === item.topic &&
                              selectedTopic?.pillar.id === pillar.id;
                            return (
                              <div
                                key={`${sub.id}-${item.topic}`}
                                className={`rounded-2xl p-3.5 transition-all flex items-center justify-between gap-2 ${
                                  isActive
                                    ? `${pillar.accentClass} ring-2 ring-[#0F7682] dark:ring-[#25A4B2]`
                                    : 'glass-input hover:bg-white/90 dark:hover:bg-slate-800/80'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedTopic({
                                      pillar,
                                      subSectionTitle: sub.title,
                                      topicTitle: item.topic,
                                      isCustom: item.isCustom,
                                      customId: item.customId,
                                      customMeta: item.customMeta,
                                    })
                                  }
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                    {item.topic}
                                  </p>
                                  <div className="flex items-center gap-2 mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                    <span
                                      className={
                                        item.status.isCompleted
                                          ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                          : item.status.isScheduled
                                          ? 'text-blue-700 dark:text-sky-300 font-semibold'
                                          : ''
                                      }
                                    >
                                      {item.status.label}
                                    </span>
                                    {item.isCustom && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-[#0F7682] dark:text-[#57C2CE]">Kustom</span>
                                      </>
                                    )}
                                  </div>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleDevelopTopicWithAi(pillar.id, item.topic)}
                                    title="Kembangkan menjadi ide & judul (Mode 4)"
                                    className="p-1.5 rounded-xl bg-[#E6F4F5] hover:bg-[#0F7682] hover:text-white text-[#0F7682] dark:bg-[#25A4B2]/15 dark:text-[#7CD8E1] transition-colors cursor-pointer"
                                  >
                                    <Wand2 className="w-3.5 h-3.5" />
                                  </button>
                                  {item.isCustom && item.customId && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCustomTopic(item.customId!, item.topic)}
                                      title="Hapus topik tambahan"
                                      className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* VIEW 2: AI CONTENT IDEATION ASSISTANT (6 MODES) */
        <div className="space-y-5">
          {/* 6 Mode Selector Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {CURIOSITY_IDEATION_MODES.map((m) => {
              const isActive = ideationMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setIdeationMode(m.id);
                    setIdeationError('');
                  }}
                  className={`rounded-2xl p-3.5 text-left transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-[#0F7682] text-white border-[#0F7682] shadow-sm'
                      : 'glass-panel border-white/60 dark:border-white/10 text-slate-900 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold ${
                        isActive ? 'text-sky-100' : 'text-[#0F7682] dark:text-[#57C2CE]'
                      }`}
                    >
                      {m.code}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold mt-0.5">{m.label}</p>
                  <p
                    className={`text-[11px] mt-1 leading-relaxed ${
                      isActive ? 'text-sky-50/90' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Ideation Prompt Form */}
          <form onSubmit={handleRunCuriosityIdeation} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeModeMeta.code}: {activeModeMeta.label}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {activeModeMeta.description}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0B5C66] dark:text-[#7CD8E1]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Anti-Repetisi aktif terhadap {existingHistory.length} topik tersimpan</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(ideationMode === 'by_pillar' || ideationMode === 'topic_development') && (
                <div className="glass-sky rounded-2xl p-3.5">
                  <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1.5">
                    Pilar Konten
                  </label>
                  <GlassSelect
                    value={ideationPillarId}
                    onChange={(v) => setIdeationPillarId(v as CuriosityPillarId)}
                    options={CURIOSITY_PILLARS.map((p) => ({
                      value: p.id,
                      label: `${p.code} – ${p.title}`,
                    }))}
                    ariaLabel="Pilih Pilar Konten Curiosity"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
              )}

              <div
                className={`glass-violet rounded-2xl p-3.5 ${
                  ideationMode === 'topic_development' ? 'md:col-span-2' : ''
                }`}
              >
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
                  {ideationMode === 'topic_development'
                    ? 'Topik Materi yang Ingin Dikembangkan (Wajib)'
                    : ideationMode === 'anti_repetition'
                    ? 'Topik/Tema Baru untuk Dicek (Opsional)'
                    : 'Fokus Tema / Topik Umum (Opsional)'}
                </label>
                <input
                  type="text"
                  value={ideationTopicFocus}
                  onChange={(e) => setIdeationTopicFocus(e.target.value)}
                  placeholder={
                    ideationMode === 'topic_development'
                      ? 'Contoh: Cara Kerja Memori & Lupa, atau Efek Placebo'
                      : 'Contoh: fenomena tidur, hewan laut dalam, ilusi optik...'
                  }
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="glass-sky rounded-2xl p-3.5">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                  Target Penonton (Bebas)
                </label>
                <input
                  type="text"
                  value={ideationAudience}
                  onChange={(e) => setIdeationAudience(e.target.value)}
                  placeholder="Misal: Pelajar SMP–SMA, Anak 8–12 th, Umum"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="glass-pink rounded-2xl p-3.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1.5">
                  Gaya Visual / Kartun 2D (Bebas)
                </label>
                <input
                  type="text"
                  value={ideationVisualStyle}
                  onChange={(e) => setIdeationVisualStyle(e.target.value)}
                  placeholder="Misal: Karakter chibi ekspresif, diagram simpel"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="glass-sky rounded-2xl p-3.5">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                  Format Konten (Bebas)
                </label>
                <GlassSelect
                  value={ideationContentFormat}
                  onChange={setIdeationContentFormat}
                  options={[
                    {
                      value: 'Konten Umum Fleksibel (Shorts & YouTube Panjang)',
                      label: 'Fleksibel (Shorts & YouTube Panjang)',
                    },
                    {
                      value: 'Video Edukasi Panjang (YouTube 16:9)',
                      label: 'Video Edukasi Panjang (YouTube)',
                    },
                    {
                      value: 'Video Pendek Vertikal (Shorts, Reels, TikTok)',
                      label: 'Video Pendek (Shorts / Reels / TikTok)',
                    },
                  ]}
                  ariaLabel="Format Konten Curiosity"
                  className="w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>

              {ideationMode === 'content_calendar' && (
                <div className="glass-emerald rounded-2xl p-3.5">
                  <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-200 mb-1.5">
                    Periode Kalender
                  </label>
                  <GlassSelect
                    value={calendarHorizon}
                    onChange={setCalendarHorizon}
                    options={[
                      { value: 'Mingguan (7 Hari)', label: 'Mingguan (7 Hari)' },
                      { value: '5 Hari Aktif (Senin–Jumat)', label: '5 Hari Aktif' },
                      { value: '3 Hari Fokus', label: '3 Hari Fokus' },
                    ]}
                    ariaLabel="Periode Kalender"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
              )}

              {ideationMode !== 'topic_development' && (
                <div className="glass-sky rounded-2xl p-3.5">
                  <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                    Jumlah Ide
                  </label>
                  <GlassSelect
                    value={String(ideationCount)}
                    onChange={(v) => setIdeationCount(Number(v))}
                    options={[3, 5, 7, 10].map((n) => ({
                      value: String(n),
                      label: `${n} Ide Konten`,
                    }))}
                    ariaLabel="Jumlah Ide Curiosity"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                </div>
              )}
            </div>

            {generatingIdeas && ideationProgress && (
              <div className="glass-sky p-3 rounded-xl text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#0F7682] dark:text-[#57C2CE]" />
                  <span className="truncate">{ideationProgress}</span>
                </div>
                <button
                  type="button"
                  onClick={() => ideationAbortRef.current?.abort()}
                  className="px-2.5 py-1 rounded-lg bg-[#0F7682]/10 hover:bg-[#0F7682]/20 text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  Batalkan
                </button>
              </div>
            )}

            {ideationError && (
              <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{ideationError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRunCuriosityIdeation()}
                  disabled={generatingIdeas}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Tahap ini menghasilkan rencana ide &amp; arahan visual sesuai format konten tanpa otomatis membuat naskah atau audio.
              </p>
              <button
                type="submit"
                disabled={generatingIdeas}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {generatingIdeas ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sedang Menyusun Ide...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Hasilkan Ide Curiosity</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* AI Generated Results */}
          {generatedIdeas.length > 0 && (
            <div className="space-y-4">
              {ideationSummary && (
                <div className="glass-sky rounded-2xl px-4 py-3 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  {ideationSummary}
                </div>
              )}

              <div className="space-y-3.5">
                {generatedIdeas.map((idea, idx) => {
                  const pillarObj =
                    CURIOSITY_PILLARS.find((p) => p.id === idea.pillarId) || CURIOSITY_PILLARS[0];
                  const isBeatsOpen = expandedBeatsIdx === idx;
                  const isSavedLib = savedLibraryTitles.has(idea.title);
                  const isSavedBank = savedBankIdeTitles.has(idea.title);

                  return (
                    <div key={`${idea.title}-${idx}`} className="glass-panel rounded-3xl p-5 space-y-3.5">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-white/60 dark:border-white/10 pb-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${pillarObj.badgeClass}`}>
                              {idea.pillarLabel}
                            </span>
                            {idea.calendarSlot && (
                              <span className="font-mono-num font-bold text-[#0F7682] dark:text-[#57C2CE]">
                                {idea.calendarSlot}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                            {idea.title}
                          </h4>
                          <p className="text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1]">
                            Pertanyaan Utama: {idea.mainQuestion}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSaveGeneratedToLibrary(idea)}
                            className="glass-input inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-white cursor-pointer"
                          >
                            {isSavedLib ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Di Library</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Simpan ke Library</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={savingBankIdeIdx === idx || isSavedBank}
                            onClick={() => void handleSaveGeneratedToBankIde(idea, idx)}
                            className="glass-sky inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] disabled:opacity-60 cursor-pointer"
                          >
                            {savingBankIdeIdx === idx ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Lightbulb className="w-3.5 h-3.5" />
                            )}
                            <span>{isSavedBank ? 'Tersimpan di Bank Ide' : 'Simpan Bank Ide'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleOpenScheduleModal(
                                pillarObj,
                                idea.mainQuestion || idea.title,
                                `Hook: ${idea.hook} | Visual: ${idea.visualPotential}`,
                              )
                            }
                            className="glass-violet inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-blue-950 dark:text-sky-200 cursor-pointer"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>Jadwalkan</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleSendTopicToScript({
                                pillarId: pillarObj.id,
                                pillarLabel: idea.pillarLabel,
                                topicTitle: idea.title,
                                mainQuestion: idea.mainQuestion,
                                hook: idea.hook,
                                storyAngle: idea.storyAngle,
                                answerSummary: idea.answerSummary,
                                visualPotential: idea.visualPotential,
                                targetAudience: ideationAudience,
                                visualStyle: ideationVisualStyle,
                                storytellingBeats: idea.storytellingBeats,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Tulis Naskah</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="glass-sky rounded-2xl p-3.5 space-y-1">
                          <p className="text-[11px] font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
                            Hook (1–3 Detik)
                          </p>
                          <p className="text-slate-900 dark:text-slate-100 font-semibold leading-relaxed">
                            "{idea.hook}"
                          </p>
                        </div>

                        <div className="glass-violet rounded-2xl p-3.5 space-y-1">
                          <p className="text-[11px] font-bold text-blue-950 dark:text-sky-200">
                            Sudut Cerita Unik
                          </p>
                          <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                            {idea.storyAngle}
                          </p>
                        </div>

                        <div className="glass-input rounded-2xl p-3.5 space-y-1">
                          <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Ringkasan Jawaban (Akurat)
                          </p>
                          <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                            {idea.answerSummary}
                          </p>
                        </div>

                        <div className="glass-emerald rounded-2xl p-3.5 space-y-1">
                          <p className="text-[11px] font-bold text-emerald-950 dark:text-emerald-200">
                            Potensi Visual &amp; Ilustrasi
                          </p>
                          <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                            {idea.visualPotential}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#57C2CE] shrink-0" />
                          <span>{idea.accuracyNote}</span>
                          {idea.uniquenessNote && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#0B5C66] dark:text-[#7CD8E1] font-medium">
                                {idea.uniquenessNote}
                              </span>
                            </>
                          )}
                        </div>

                        {idea.storytellingBeats && (
                          <button
                            type="button"
                            onClick={() => setExpandedBeatsIdx(isBeatsOpen ? null : idx)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F7682] dark:text-[#57C2CE] hover:underline cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Alur Cerita (4 Tahap)</span>
                            {isBeatsOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {isBeatsOpen && idea.storytellingBeats && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-white/60 dark:border-white/10 text-xs">
                          <div className="glass-input rounded-xl p-3">
                            <p className="text-[11px] font-bold text-[#0F7682] dark:text-[#57C2CE]">
                              A. Hook Pembuka
                            </p>
                            <p className="text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                              {idea.storytellingBeats.hook0to3s}
                            </p>
                          </div>
                          <div className="glass-input rounded-xl p-3">
                            <p className="text-[11px] font-bold text-[#0F7682] dark:text-[#57C2CE]">
                              B. Bangun Rasa Penasaran
                            </p>
                            <p className="text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                              {idea.storytellingBeats.curiosityBuildUp3to10s}
                            </p>
                          </div>
                          <div className="glass-input rounded-xl p-3">
                            <p className="text-[11px] font-bold text-[#0F7682] dark:text-[#57C2CE]">
                              C. Penjelasan Inti
                            </p>
                            <p className="text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                              {idea.storytellingBeats.explanation10to30s}
                            </p>
                          </div>
                          <div className="glass-input rounded-xl p-3">
                            <p className="text-[11px] font-bold text-[#0F7682] dark:text-[#57C2CE]">
                              D. Payoff &amp; Kesimpulan
                            </p>
                            <p className="text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                              {idea.storytellingBeats.payoff30to45s}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Schedule Curiosity Topic Modal */}
      {schedulingPayload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45">
          <form
            onSubmit={handleConfirmSchedule}
            className="glass-shell w-full max-w-md rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Jadwalkan Topik Curiosity &amp; Fun Facts
              </h3>
              <button
                type="button"
                onClick={() => setSchedulingPayload(null)}
                className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal jadwal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="glass-sky rounded-2xl p-3">
              <p className="text-[11px] font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
                {schedulingPayload.pillar.code} · {schedulingPayload.pillar.title}
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
                {schedulingPayload.topicTitle}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Platform Upload
              </label>
              <GlassSelect
                value={schedPlatform}
                onChange={setSchedPlatform}
                options={[
                  {
                    value: 'Semua Platform (YouTube, Shorts, Reels, TikTok)',
                    label: 'Semua Platform (YouTube, Shorts, Reels, TikTok)',
                  },
                  { value: 'YouTube Edukasi Panjang', label: 'YouTube Edukasi Panjang' },
                  { value: 'YouTube Shorts', label: 'YouTube Shorts' },
                  { value: 'Instagram Reels', label: 'Instagram Reels' },
                  { value: 'TikTok', label: 'TikTok' },
                ]}
                ariaLabel="Platform Upload"
                className="w-full px-3 py-2 text-xs rounded-2xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Tanggal Tayang
                </label>
                <input
                  type="date"
                  required
                  value={schedDate}
                  onChange={(e) => setSchedDate(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">
                  Batas Selesai
                </label>
                <input
                  type="date"
                  required
                  value={schedDeadline}
                  onChange={(e) => setSchedDeadline(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="glass-sky rounded-2xl p-3">
              <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1">
                Catatan Visual / Sudut Cerita (Opsional)
              </label>
              <textarea
                rows={2}
                value={schedNotes}
                onChange={(e) => setSchedNotes(e.target.value)}
                placeholder="Misal: Karakter kartun kaget saat melihat sendok bengkok di gelas..."
                className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSchedulingPayload(null)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Jadwalkan</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
