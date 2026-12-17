import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { GlassSelect } from './GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ENGLISH_LIBRARY_IDENTITY,
  ENGLISH_LIBRARY_VERSION,
  ENGLISH_PILLARS,
  getEnglishTopicProductionStatus,
  isTopicDuplicateInEnglishLibrary,
  loadCustomEnglishTopics,
  saveCustomEnglishTopics,
  type CustomEnglishTopic,
  type EnglishPillar,
} from '../data/englishContentLibrary';

interface SelectedTopicState {
  pillar: EnglishPillar;
  subSectionTitle: string;
  topicTitle: string;
  isCustom: boolean;
  customId?: string;
}

export function EnglishLibraryPanel({
  onScheduledTopic,
}: {
  onScheduledTopic?: (topicTitle: string, scheduledDate: string) => void;
}) {
  const {
    user,
    ideas,
    plannerItems,
    scripts,
    savePlannerItem,
    requestDeleteConfirm,
    setSelectedEnglishTopicForScript,
    setActiveModule,
  } = useWorkspace();

  const [activePillarId, setActivePillarId] = useState<'all' | EnglishPillar['id']>('pilar-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'tersedia' | 'diproduksi'>('semua');
  const [customTopics, setCustomTopics] = useState<CustomEnglishTopic[]>(() =>
    loadCustomEnglishTopics(user?.uid),
  );

  // Add new custom topic state
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicPillarId, setNewTopicPillarId] = useState<EnglishPillar['id']>('pilar-1');
  const [newTopicSubSection, setNewTopicSubSection] = useState('Topik Tambahan');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [addTopicError, setAddTopicError] = useState('');

  // Selected topic (no auto script generation!)
  const [selectedTopic, setSelectedTopic] = useState<SelectedTopicState | null>(null);

  // Schedule modal state
  const [schedulingTopic, setSchedulingTopic] = useState<SelectedTopicState | null>(null);
  const [schedDate, setSchedDate] = useState(new Date().toISOString().slice(0, 10));
  const [schedDeadline, setSchedDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [schedPlatform, setSchedPlatform] = useState('TikTok · IG Reels · Shorts');
  const [schedNotes, setSchedNotes] = useState('');
  const [scheduledToast, setScheduledToast] = useState('');

  // Merge built-in pillars with user's custom topics without mixing external categories
  const pillarsWithMergedTopics = useMemo(() => {
    return ENGLISH_PILLARS.map((pillar) => {
      const matchingCustom = customTopics.filter((c) => c.pillarId === pillar.id);
      if (matchingCustom.length === 0) {
        return {
          ...pillar,
          mergedSubSections: pillar.subSections.map((sub) => ({
            ...sub,
            items: sub.topics.map((topic) => ({ topic, isCustom: false as const, customId: undefined })),
          })),
        };
      }

      const subMap = new Map<
        string,
        { id: string; title: string; items: { topic: string; isCustom: boolean; customId?: string }[] }
      >();
      pillar.subSections.forEach((sub) => {
        subMap.set(sub.title, {
          id: sub.id,
          title: sub.title,
          items: sub.topics.map((t) => ({ topic: t, isCustom: false })),
        });
      });

      matchingCustom.forEach((c) => {
        const targetTitle = c.subSectionTitle.trim() || 'Topik Tambahan';
        const existing = subMap.get(targetTitle);
        if (existing) {
          existing.items.push({ topic: c.topic, isCustom: true, customId: c.id });
        } else {
          subMap.set(targetTitle, {
            id: `custom-${pillar.id}-${targetTitle}`,
            title: targetTitle,
            items: [{ topic: c.topic, isCustom: true, customId: c.id }],
          });
        }
      });

      return {
        ...pillar,
        mergedSubSections: Array.from(subMap.values()),
      };
    });
  }, [customTopics]);

  const stats = useMemo(() => {
    let total = 0;
    let produced = 0;
    const perPillar: Record<string, { total: number; produced: number }> = {};

    pillarsWithMergedTopics.forEach((pillar) => {
      let pTotal = 0;
      let pProduced = 0;
      pillar.mergedSubSections.forEach((sub) => {
        sub.items.forEach((item) => {
          pTotal++;
          total++;
          const st = getEnglishTopicProductionStatus(item.topic, { plannerItems, scripts, ideas });
          if (st.isProduced) {
            pProduced++;
            produced++;
          }
        });
      });
      perPillar[pillar.id] = { total: pTotal, produced: pProduced };
    });

    return { total, produced, available: total - produced, perPillar };
  }, [pillarsWithMergedTopics, plannerItems, scripts, ideas]);

  const visiblePillars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pillarsWithMergedTopics
      .filter((p) => activePillarId === 'all' || p.id === activePillarId)
      .map((pillar) => {
        const filteredSubs = pillar.mergedSubSections
          .map((sub) => {
            const filteredItems = sub.items
              .map((item) => ({
                ...item,
                status: getEnglishTopicProductionStatus(item.topic, { plannerItems, scripts, ideas }),
              }))
              .filter((entry) => {
                const matchesSearch =
                  !q ||
                  entry.topic.toLowerCase().includes(q) ||
                  sub.title.toLowerCase().includes(q) ||
                  pillar.title.toLowerCase().includes(q);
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
  }, [pillarsWithMergedTopics, activePillarId, searchQuery, statusFilter, plannerItems, scripts, ideas]);

  const handleAddCustomTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTopicTitle.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setAddTopicError('Tuliskan judul topik bahasa Inggris terlebih dahulu.');
      return;
    }
    if (isTopicDuplicateInEnglishLibrary(cleaned, customTopics)) {
      setAddTopicError('Topik ini sudah ada di library English Made Easy. Gunakan topik spesifik yang berbeda agar tidak duplikat.');
      return;
    }

    const newItem: CustomEnglishTopic = {
      id: `eng_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pillarId: newTopicPillarId,
      subSectionTitle: newTopicSubSection.trim() || 'Topik Tambahan',
      topic: cleaned,
      createdAt: new Date().toISOString(),
    };
    const next = [newItem, ...customTopics];
    setCustomTopics(next);
    saveCustomEnglishTopics(user?.uid, next);
    setNewTopicTitle('');
    setAddTopicError('');
    setShowAddTopic(false);
    setActivePillarId(newTopicPillarId);

    const targetPillar = ENGLISH_PILLARS.find((p) => p.id === newTopicPillarId);
    if (targetPillar) {
      setSelectedTopic({
        pillar: targetPillar,
        subSectionTitle: newItem.subSectionTitle,
        topicTitle: newItem.topic,
        isCustom: true,
        customId: newItem.id,
      });
    }
  };

  const handleDeleteCustomTopic = (customId: string, topicTitle: string) => {
    requestDeleteConfirm({
      title: 'Hapus Topik Tambahan?',
      itemName: topicTitle,
      onConfirm: () => {
        const next = customTopics.filter((c) => c.id !== customId);
        setCustomTopics(next);
        saveCustomEnglishTopics(user?.uid, next);
        if (selectedTopic?.customId === customId) {
          setSelectedTopic(null);
        }
      },
    });
  };

  const handleOpenScheduleModal = (topicState: SelectedTopicState) => {
    setSchedulingTopic(topicState);
    setSchedDate(new Date().toISOString().slice(0, 10));
    setSchedDeadline(new Date().toISOString().slice(0, 10));
    setSchedPlatform('TikTok · IG Reels · Shorts');
    setSchedNotes('');
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingTopic) return;
    const day = Number(schedDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));
    const pillarTag = `English Made Easy · ${schedulingTopic.pillar.code} (${schedulingTopic.pillar.title})`;
    const extraNote = schedNotes.trim();

    await savePlannerItem({
      ideaId: '',
      analysisId: '',
      title: schedulingTopic.topicTitle,
      format: 'Video edukasi singkat',
      scheduledDate: schedDate,
      deadlineDate: schedDeadline,
      weekLabel: `Minggu ${weekNum}`,
      monthKey: schedDate.slice(0, 7),
      status: 'Terjadwal',
      notes: `[${pillarTag} · ${schedPlatform}]${extraNote ? ` ${extraNote}` : ''}`,
    });

    const bookedTitle = schedulingTopic.topicTitle;
    const bookedDate = schedDate;
    setSchedulingTopic(null);
    setScheduledToast(`"${bookedTitle}" dijadwalkan untuk ${bookedDate} dan ditandai di library.`);
    setTimeout(() => setScheduledToast(''), 4000);
    if (onScheduledTopic) onScheduledTopic(bookedTitle, bookedDate);
  };

  const handleSendTopicToScript = (topicState: SelectedTopicState) => {
    setSelectedEnglishTopicForScript({
      pillarId: topicState.pillar.id,
      pillarLabel: `${topicState.pillar.code} – ${topicState.pillar.title}`,
      subSectionTitle: topicState.subSectionTitle,
      topicTitle: topicState.topicTitle,
    });
    setActiveModule('naskah');
  };

  const selectedStatus = selectedTopic
    ? getEnglishTopicProductionStatus(selectedTopic.topicTitle, { plannerItems, scripts, ideas })
    : null;

  return (
    <div className="space-y-5">
      {/* Library Identity Card */}
      <div className="glass-sky rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#6366F1] text-white shadow-md shadow-sky-500/25 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {ENGLISH_LIBRARY_IDENTITY.name}
                </h2>
                <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 dark:bg-sky-400/20 text-sky-900 dark:text-sky-200 text-[11px] font-bold">
                  v{ENGLISH_LIBRARY_VERSION}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed max-w-3xl">
                {ENGLISH_LIBRARY_IDENTITY.positioning}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddTopic((prev) => !prev);
              setAddTopicError('');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Topik Baru</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Target Audiens</p>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">Usia 8–12 Th (3–6 SD)</p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Bahasa & Level</p>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">ID–EN · Beginner–Elem.</p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Topik Tersedia</p>
            <p className="font-bold text-sky-800 dark:text-sky-300 font-mono-num mt-0.5">
              {stats.available} dari {stats.total} topik
            </p>
          </div>
          <div className="glass-input rounded-2xl px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Sudah Diproduksi</p>
            <p className="font-bold text-emerald-700 dark:text-emerald-300 font-mono-num mt-0.5">
              {stats.produced} topik
            </p>
          </div>
        </div>
      </div>

      {/* Add Custom Topic Form */}
      {showAddTopic && (
        <form onSubmit={handleAddCustomTopic} className="glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Tambah Topik Baru ke English Content Library
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Satu topik spesifik per video. Sistem otomatis mencegah duplikasi topik yang sudah ada.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddTopic(false)}
              className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Pilih Pilar
              </label>
              <GlassSelect
                value={newTopicPillarId}
                onChange={(v) => setNewTopicPillarId(v as EnglishPillar['id'])}
                options={ENGLISH_PILLARS.map((p) => ({
                  value: p.id,
                  label: `${p.code} – ${p.title}`,
                }))}
                ariaLabel="Pilih Pilar English"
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
                Judul Topik Bahasa Inggris
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTopicTitle}
                  onChange={(e) => {
                    setNewTopicTitle(e.target.value);
                    setAddTopicError('');
                  }}
                  placeholder="Contoh: Saying Excuse Me Politely"
                  className="glass-input flex-1 px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>

          {addTopicError && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{addTopicError}</p>
          )}
        </form>
      )}

      {scheduledToast && (
        <div className="glass-emerald rounded-2xl px-4 py-3 text-xs font-medium text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
          <span>{scheduledToast}</span>
        </div>
      )}

      {/* 4 Main Pillars Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ENGLISH_PILLARS.map((pillar) => {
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
                  ? 'ring-2 ring-sky-500 dark:ring-sky-400 shadow-md'
                  : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${pillar.badgeClass}`}>
                  {pillar.code}
                </span>
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {pillar.priorityNote}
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
              <p className="text-[11px] font-mono-num font-bold text-slate-700 dark:text-slate-300">
                {pStat.produced}/{pStat.total} diproduksi
              </p>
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
            Semua 4 Pilar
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
                  ? 'bg-[#0284C7] text-white shadow-xs'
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
            placeholder="Cari topik bahasa Inggris..."
            className="glass-input w-full pl-8 pr-3 py-1.5 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Selected Topic Action Panel (No automatic script generation until explicitly clicked) */}
      {selectedTopic && (
        <div className="glass-panel rounded-3xl p-5 border-2 border-sky-400/50 dark:border-sky-400/35 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${selectedTopic.pillar.badgeClass}`}>
                  {selectedTopic.pillar.code} – {selectedTopic.pillar.title}
                </span>
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  {selectedTopic.subSectionTitle}
                </span>
                {selectedStatus && (
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                      selectedStatus.isCompleted
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : selectedStatus.isScheduled
                        ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                        : selectedStatus.hasScript
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    Status: {selectedStatus.label}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                {selectedTopic.topicTitle}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Fokus tunggal · Bilingual ID–EN · Anak SD 8–12 tahun · Naskah hanya dibuat saat Anda menekan tombol Tulis Naskah.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenScheduleModal(selectedTopic)}
                className="glass-violet inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-violet-950 dark:text-violet-200 hover:brightness-95 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Jadwalkan ke Planner</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendTopicToScript(selectedTopic)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Tulis Naskah (Studio Naskah)</span>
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
          <BookOpen className="w-8 h-8 text-sky-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Tidak ada topik yang cocok dengan filter pencarian Anda
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Ubah kata kunci pencarian, pilih "Semua 4 Pilar", atau tambahkan topik baru di atas.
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
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{pillar.priorityNote}</span>
                </span>
              </div>

              <div className="space-y-4">
                {pillar.filteredSubs.map((sub) => (
                  <div key={sub.id} className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      {sub.title} ({sub.items.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {sub.items.map((item) => {
                        const isActive =
                          selectedTopic?.topicTitle === item.topic &&
                          selectedTopic?.pillar.id === pillar.id;
                        const statusColor = item.status.isCompleted
                          ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12'
                          : item.status.isScheduled
                          ? 'text-violet-700 dark:text-violet-300 bg-violet-500/12'
                          : item.status.hasScript
                          ? 'text-sky-700 dark:text-sky-300 bg-sky-500/12'
                          : 'text-slate-600 dark:text-slate-400 bg-slate-500/10';

                        return (
                          <div
                            key={`${sub.id}-${item.topic}`}
                            className={`rounded-2xl p-3 transition-all flex items-center justify-between gap-2 ${
                              isActive
                                ? `${pillar.accentClass} ring-2 ring-sky-500 dark:ring-sky-400`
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
                                })
                              }
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                {item.topic}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${statusColor}`}>
                                  {item.status.label}
                                </span>
                                {item.isCustom && (
                                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                    Kustom
                                  </span>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSendTopicToScript({
                                    pillar,
                                    subSectionTitle: sub.title,
                                    topicTitle: item.topic,
                                    isCustom: item.isCustom,
                                    customId: item.customId,
                                  })
                                }
                                title="Tulis naskah di Studio Naskah"
                                className="p-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500 hover:text-white text-sky-700 dark:text-sky-300 transition-colors cursor-pointer"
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

      {/* Schedule English Topic Modal */}
      {schedulingTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmSchedule}
            className="glass-shell w-full max-w-md rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Jadwalkan Topik English Made Easy
              </h3>
              <button
                type="button"
                onClick={() => setSchedulingTopic(null)}
                className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="glass-sky rounded-2xl p-3">
              <p className="text-[11px] font-bold text-sky-900 dark:text-sky-300">
                {schedulingTopic.pillar.code} · {schedulingTopic.subSectionTitle}
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
                {schedulingTopic.topicTitle}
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
                  { value: 'TikTok · IG Reels · Shorts', label: 'Semua (TikTok, IG Reels, Shorts)' },
                  { value: 'TikTok', label: 'TikTok' },
                  { value: 'Instagram Reels', label: 'Instagram Reels' },
                  { value: 'YouTube Shorts', label: 'YouTube Shorts' },
                ]}
                ariaLabel="Platform Upload"
                className="w-full px-3 py-2 text-xs rounded-2xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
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

            <div className="glass-amber rounded-2xl p-3">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <textarea
                rows={2}
                value={schedNotes}
                onChange={(e) => setSchedNotes(e.target.value)}
                placeholder="Contoh: Fokus contoh dialog di kantin sekolah..."
                className="glass-input w-full px-3 py-2 text-xs rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSchedulingTopic(null)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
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
