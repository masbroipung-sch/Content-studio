import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  FileText,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { GlassSelect } from '../components/GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import { callProtectedApi } from '../lib/apiClient';
import {
  buildIdeaAutoScheduleSuggestions,
  getIdeaScheduleInfo,
} from '../lib/uploadAssistantHelpers';
import {
  IDEA_FORMATS,
  type ContentIdea,
  type GeneratedIdeaDraft,
  type IdeaFormat,
  type ShortTitleSuggestion,
} from '../types';

export function BankIdeModule() {
  const {
    workspace,
    analyses,
    ideas,
    plannerItems,
    scripts,
    selectedAnalysisForIdeas,
    setSelectedAnalysisForIdeas,
    saveIdea,
    updateIdea,
    deleteIdea,
    requestDeleteConfirm,
    savePlannerItem,
    setSelectedIdeaForScript,
    setActiveModule,
  } = useWorkspace();

  const [sourceAnalysisId, setSourceAnalysisId] = useState<string>(
    selectedAnalysisForIdeas?.id || analyses[0]?.id || '',
  );
  const [customTopic, setCustomTopic] = useState('');
  const [selectedFormats, setSelectedFormats] = useState<IdeaFormat[]>([]);
  const [ideaCount, setIdeaCount] = useState(4);
  const [usageFilter, setUsageFilter] = useState<'belum-dipakai' | 'sudah-terjadwal' | 'semua'>(
    'belum-dipakai',
  );
  const [filterFormat, setFilterFormat] = useState<string>('Semua');

  const [generating, setGenerating] = useState(false);
  const [retryStatus, setRetryStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [draftActionError, setDraftActionError] = useState('');
  const [savingAllDrafts, setSavingAllDrafts] = useState(false);
  const [generatedDrafts, setGeneratedDrafts] = useState<GeneratedIdeaDraft[]>([]);
  const [savedDraftIndices, setSavedDraftIndices] = useState<Set<number>>(new Set());

  const generatingLockRef = useRef(false);

  // Edit modal state
  const [editingIdea, setEditingIdea] = useState<ContentIdea | null>(null);
  const [editHookStyle, setEditHookStyle] = useState('Semua Variasi Hook');
  const [loadingEditTitles, setLoadingEditTitles] = useState(false);
  const [editTitleSuggestions, setEditTitleSuggestions] = useState<ShortTitleSuggestion[]>([]);
  const [editTitleError, setEditTitleError] = useState('');
  const editTitleLockRef = useRef(false);

  // Planner modal state
  const [planningIdea, setPlanningIdea] = useState<ContentIdea | null>(null);
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadlineDate, setDeadlineDate] = useState(new Date().toISOString().slice(0, 10));
  const [planNotes, setPlanNotes] = useState('');
  const [autoSchedulingId, setAutoSchedulingId] = useState<string | null>(null);
  const [autoSchedulingAll, setAutoSchedulingAll] = useState(false);
  const [autoScheduleNotice, setAutoScheduleNotice] = useState('');

  useEffect(() => {
    if (selectedAnalysisForIdeas) {
      setSourceAnalysisId(selectedAnalysisForIdeas.id);
    }
  }, [selectedAnalysisForIdeas]);

  const toggleFormatPref = (fmt: IdeaFormat) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt) ? prev.filter((item) => item !== fmt) : [...prev, fmt],
    );
  };

  const handleGenerateIdeas = async () => {
    if (generatingLockRef.current || generating) return;
    const chosenAnalysis = analyses.find((a) => a.id === sourceAnalysisId) || null;
    if (!chosenAnalysis && !customTopic.trim()) {
      setErrorMsg('Pilih analisis kurikulum tersimpan atau tulis topik pembelajaran.');
      return;
    }

    generatingLockRef.current = true;
    setErrorMsg('');
    setRetryStatus('Menyusun rekomendasi ide konten...');
    setGenerating(true);

    try {
      const res = await callProtectedApi<{ ideas: GeneratedIdeaDraft[] }>(
        '/api/ai/generate-ideas',
        {
          analysis: chosenAnalysis,
          customTopic: customTopic.trim(),
          count: ideaCount,
          preferredFormats: selectedFormats,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
        },
      );
      setSavedDraftIndices(new Set());
      setGeneratedDrafts(res.ideas || []);
      setSelectedAnalysisForIdeas(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      generatingLockRef.current = false;
      setGenerating(false);
      setRetryStatus('');
    }
  };

  const handleSelectDraftTitle = (idx: number, chosenTitle: string) => {
    setGeneratedDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, title: chosenTitle } : item)),
    );
  };

  const handleSaveDraft = async (
    draft: GeneratedIdeaDraft,
    idx: number,
  ): Promise<ContentIdea | null> => {
    setDraftActionError('');
    try {
      const { shortTitleOptions: _omit, ...ideaFields } = draft;
      const saved = await saveIdea({
        analysisId: sourceAnalysisId || '',
        ...ideaFields,
        status: 'draft',
      });
      setSavedDraftIndices((prev) => new Set(prev).add(idx));
      return saved;
    } catch (err) {
      setDraftActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan ide ke Bank Ide. Silakan coba lagi.',
      );
      return null;
    }
  };

  const handleWriteScriptFromDraft = async (draft: GeneratedIdeaDraft, idx: number) => {
    setDraftActionError('');
    try {
      let targetIdea: ContentIdea | undefined = ideas.find(
        (i) => i.title === draft.title && i.hook === draft.hook,
      );
      if (!targetIdea) {
        const { shortTitleOptions: _omit, ...ideaFields } = draft;
        targetIdea = await saveIdea({
          analysisId: sourceAnalysisId || '',
          ...ideaFields,
          status: 'in_production',
        });
        setSavedDraftIndices((prev) => new Set(prev).add(idx));
      } else if (targetIdea.status === 'draft') {
        await updateIdea(targetIdea.id, { status: 'in_production' });
        targetIdea = { ...targetIdea, status: 'in_production' };
      }
      setSelectedIdeaForScript(targetIdea);
      setActiveModule('naskah');
    } catch (err) {
      setDraftActionError(
        err instanceof Error ? err.message : 'Gagal menyimpan ide sebelum membuka Studio Naskah.',
      );
    }
  };

  const handleSuggestEditTitles = async () => {
    if (!editingIdea || editTitleLockRef.current || loadingEditTitles) return;
    editTitleLockRef.current = true;
    setLoadingEditTitles(true);
    setEditTitleError('');
    try {
      const res = await callProtectedApi<{ titles: ShortTitleSuggestion[] }>(
        '/api/ai/short-titles',
        {
          topic: editingIdea.mainTopic || editingIdea.title,
          currentTitle: editingIdea.title,
          keyMessage: editingIdea.keyMessage || '',
          hook: editingIdea.hook || '',
          angle: editingIdea.angle || '',
          summary: editingIdea.summary || '',
          targetAudience: editingIdea.targetAudience || '',
          platform: editingIdea.format || 'TikTok, IG Reels, & YouTube Shorts',
          hookStyle: editHookStyle,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
      );
      setEditTitleSuggestions(res.titles || []);
    } catch (err) {
      setEditTitleError(
        err instanceof Error ? err.message : 'Gagal membuat saran judul singkat.',
      );
    } finally {
      editTitleLockRef.current = false;
      setLoadingEditTitles(false);
    }
  };

  const handleSaveAllDrafts = async () => {
    if (savingAllDrafts) return;
    setSavingAllDrafts(true);
    setDraftActionError('');
    let failedCount = 0;
    try {
      for (let i = 0; i < generatedDrafts.length; i++) {
        if (!savedDraftIndices.has(i)) {
          const saved = await handleSaveDraft(generatedDrafts[i], i);
          if (!saved) failedCount++;
        }
      }
      if (failedCount > 0) {
        setDraftActionError(`${failedCount} ide gagal disimpan. Periksa koneksi Anda lalu klik Simpan lagi.`);
      }
    } finally {
      setSavingAllDrafts(false);
    }
  };

  const handleConfirmPlanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planningIdea) return;
    const day = Number(planDate.slice(8, 10)) || 1;
    const weekNum = Math.min(4, Math.ceil(day / 7));

    try {
      await savePlannerItem({
        ideaId: planningIdea.id,
        analysisId: planningIdea.analysisId,
        title: planningIdea.title,
        format: planningIdea.format,
        scheduledDate: planDate,
        deadlineDate,
        weekLabel: `Minggu ${weekNum}`,
        monthKey: planDate.slice(0, 7),
        status: 'Terjadwal',
        notes: planNotes.trim(),
      });
      await updateIdea(planningIdea.id, { status: 'planned' });
      setPlanningIdea(null);
      setPlanNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memasukkan ide ke jadwal.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIdea) return;
    await updateIdea(editingIdea.id, {
      title: editingIdea.title,
      mainTopic: editingIdea.mainTopic,
      targetAudience: editingIdea.targetAudience,
      hook: editingIdea.hook,
      angle: editingIdea.angle,
      summary: editingIdea.summary,
      keyMessage: editingIdea.keyMessage,
      format: editingIdea.format,
      estimatedDuration: editingIdea.estimatedDuration,
      visualSuggestions: editingIdea.visualSuggestions,
      whyWorthCreating: editingIdea.whyWorthCreating,
    });
    setEditingIdea(null);
  };

  const draftSuggestions = useMemo(
    () => buildIdeaAutoScheduleSuggestions(ideas, plannerItems, scripts),
    [ideas, plannerItems, scripts],
  );

  const handleAutoScheduleSingle = async (ideaId: string) => {
    const match = draftSuggestions.find((s) => s.idea.id === ideaId);
    if (!match || autoSchedulingId || autoSchedulingAll) return;
    setAutoSchedulingId(ideaId);
    setAutoScheduleNotice('');
    try {
      await savePlannerItem({
        ideaId: match.idea.id,
        analysisId: match.idea.analysisId,
        title: match.idea.title,
        format: match.idea.format,
        scheduledDate: match.suggestedDate,
        deadlineDate: match.suggestedDeadlineDate,
        weekLabel: match.weekLabel,
        monthKey: match.monthKey,
        status: 'Terjadwal',
        notes: `[${match.recommendedPlatform} · ${match.suggestedTimeWib}] Jadwal otomatis asisten: ${match.reason}`,
      });
      await updateIdea(match.idea.id, { status: 'planned' });
      setAutoScheduleNotice(
        `"${match.idea.title}" otomatis terjadwal untuk ${match.recommendedPlatform} (${match.suggestedDate}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjadwalkan ide.');
    } finally {
      setAutoSchedulingId(null);
    }
  };

  const handleAutoScheduleAllDrafts = async () => {
    if (draftSuggestions.length === 0 || autoSchedulingAll || autoSchedulingId) return;
    setAutoSchedulingAll(true);
    setAutoScheduleNotice('');
    let count = 0;
    try {
      for (const match of draftSuggestions) {
        await savePlannerItem({
          ideaId: match.idea.id,
          analysisId: match.idea.analysisId,
          title: match.idea.title,
          format: match.idea.format,
          scheduledDate: match.suggestedDate,
          deadlineDate: match.suggestedDeadlineDate,
          weekLabel: match.weekLabel,
          monthKey: match.monthKey,
          status: 'Terjadwal',
          notes: `[${match.recommendedPlatform} · ${match.suggestedTimeWib}] Jadwal otomatis asisten: ${match.reason}`,
        });
        await updateIdea(match.idea.id, { status: 'planned' });
        count++;
      }
      setAutoScheduleNotice(
        `${count} ide draf berhasil dijadwalkan otomatis ke Content Planner tanpa bentrok tanggal!`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Sebagian ide gagal dijadwalkan. Silakan coba lagi.',
      );
    } finally {
      setAutoSchedulingAll(false);
    }
  };

  const ideaScheduleEntries = useMemo(
    () =>
      ideas.map((idea) => ({
        idea,
        scheduleInfo: getIdeaScheduleInfo(idea, plannerItems, scripts),
      })),
    [ideas, plannerItems, scripts],
  );

  const unscheduledCount = ideaScheduleEntries.filter((e) => !e.scheduleInfo.isScheduled).length;
  const scheduledCount = ideaScheduleEntries.filter((e) => e.scheduleInfo.isScheduled).length;

  const visibleEntries = ideaScheduleEntries.filter(({ idea, scheduleInfo }) => {
    const matchesUsage =
      usageFilter === 'semua'
        ? true
        : usageFilter === 'belum-dipakai'
        ? !scheduleInfo.isScheduled
        : scheduleInfo.isScheduled;
    const matchesFormat = filterFormat === 'Semua' ? true : idea.format === filterFormat;
    return matchesUsage && matchesFormat;
  });

  return (
    <div className="space-y-7">
      {/* Generator Box */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F472B6] text-white shadow-md shadow-pink-500/20 flex items-center justify-center shrink-0">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Buat Ide Video & Judul Menarik</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Pilih hasil riset tren atau tulis topik sendiri, lalu AI akan membuatkan ide videonya.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateIdeas}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#F472B6] hover:bg-pink-500 disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-pink-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sedang Membuat Ide...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-white" />
                <span>Buat Ide Video</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass-amber rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1.5">
              Dari Hasil Riset Tren
            </label>
            <GlassSelect
              value={sourceAnalysisId}
              onChange={setSourceAnalysisId}
              options={[
                { value: '', label: '-- Atau tulis topik di sebelah --' },
                ...analyses.map((a) => ({ value: a.id, label: a.title })),
              ]}
              ariaLabel="Dari Hasil Riset Tren"
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
            />
          </div>

          <div className="glass-pink rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-pink-950 dark:text-pink-200 mb-1.5">
              Topik Manual (Jika Tidak Pilih Riset)
            </label>
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Contoh: Pecahan Sederhana Kelas 3"
              className="glass-input w-full px-3.5 py-2.5 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-pink-400"
            />
          </div>

          <div className="glass-sky rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
              Jumlah Ide
            </label>
            <GlassSelect
              value={String(ideaCount)}
              onChange={(v) => setIdeaCount(Number(v))}
              options={[3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
                value: String(n),
                label: `${n} Pilihan Ide`,
              }))}
              ariaLabel="Jumlah Ide"
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
            />
          </div>
        </div>

        <div className="glass-violet rounded-2xl p-4">
          <p className="text-xs font-bold text-violet-950 dark:text-violet-200 mb-2">
            Gaya Video yang Diinginkan (Opsional)
          </p>
          <div className="flex flex-wrap gap-2">
            {IDEA_FORMATS.map((fmt) => {
              const active = selectedFormats.includes(fmt);
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => toggleFormatPref(fmt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F472B6] text-white shadow-sm'
                      : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-pink-500/15'
                  }`}
                >
                  {fmt}
                </button>
              );
            })}
          </div>
        </div>

        {generating && retryStatus && (
          <div className="glass-amber p-3 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-700 dark:text-amber-300" />
            <span>{retryStatus}</span>
          </div>
        )}

        {errorMsg && (
          <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateIdeas()}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}
      </div>

      {/* Fresh AI Drafts */}
      {generatedDrafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Pilihan Ide Baru ({generatedDrafts.length})
            </h3>
            <button
              type="button"
              onClick={handleSaveAllDrafts}
              disabled={savingAllDrafts}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F472B6] hover:bg-pink-500 disabled:opacity-60 text-white text-xs font-semibold shadow-md shadow-pink-500/20 cursor-pointer"
            >
              {savingAllDrafts ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingAllDrafts ? 'Menyimpan...' : 'Simpan Semua Ide'}</span>
            </button>
          </div>

          {draftActionError && (
            <div className="glass-rose p-3 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{draftActionError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {generatedDrafts.map((draft, idx) => {
              const isSaved = savedDraftIndices.has(idx);
              return (
                <div
                  key={idx}
                  className="glass-pink rounded-3xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-pink-800 dark:text-pink-300 font-semibold">
                        {draft.format} · {draft.estimatedDuration} · {draft.targetAudience}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {draft.title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleWriteScriptFromDraft(draft, idx)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#60A5FA] hover:bg-sky-500 text-white text-xs font-semibold shadow-xs cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Tulis Naskah</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => void handleSaveDraft(draft, idx)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {isSaved ? 'Tersimpan' : 'Simpan'}
                      </button>
                    </div>
                  </div>

                  <IdeaDetailRows idea={draft} />

                  {draft.shortTitleOptions && draft.shortTitleOptions.length > 0 && (
                    <div className="pt-2.5 border-t border-pink-200/70 dark:border-pink-400/20">
                      <p className="text-[11px] font-bold text-pink-950 dark:text-pink-200 mb-1.5">
                        Pilihan Judul Singkat Ber-Hook (Klik untuk pakai):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.shortTitleOptions.map((alt, aIdx) => (
                          <button
                            key={aIdx}
                            type="button"
                            onClick={() => handleSelectDraftTitle(idx, alt)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left ${
                              draft.title === alt
                                ? 'bg-[#F472B6] text-white shadow-sm'
                                : 'glass-input text-slate-800 dark:text-slate-200 hover:bg-pink-100 dark:hover:bg-pink-500/20'
                            }`}
                          >
                            {alt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved Ideas Bank */}
      <div className="space-y-4">
        <div className="glass-panel rounded-3xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white/60 dark:bg-slate-800/70">
                <button
                  type="button"
                  onClick={() => setUsageFilter('belum-dipakai')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    usageFilter === 'belum-dipakai'
                      ? 'bg-[#F472B6] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                  }`}
                >
                  Belum Terjadwal ({unscheduledCount})
                </button>
                <button
                  type="button"
                  onClick={() => setUsageFilter('sudah-terjadwal')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    usageFilter === 'sudah-terjadwal'
                      ? 'bg-[#8B5CF6] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                  }`}
                >
                  Sudah Terjadwal ({scheduledCount})
                </button>
                <button
                  type="button"
                  onClick={() => setUsageFilter('semua')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    usageFilter === 'semua'
                      ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                  }`}
                >
                  Semua ({ideas.length})
                </button>
              </div>

              {draftSuggestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleAutoScheduleAllDrafts()}
                  disabled={autoSchedulingAll || Boolean(autoSchedulingId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
                >
                  {autoSchedulingAll ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menjadwalkan...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Jadwalkan Otomatis ({draftSuggestions.length} Ide)</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFilterFormat('Semua')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                filterFormat === 'Semua'
                  ? 'bg-[#F472B6] text-white shadow-sm'
                  : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-pink-500/15'
              }`}
            >
              Semua Gaya
            </button>
            {IDEA_FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFilterFormat(fmt)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  filterFormat === fmt
                    ? 'bg-[#F472B6] text-white shadow-sm'
                    : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-pink-500/15'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {autoScheduleNotice && (
          <div className="glass-emerald p-3.5 rounded-2xl text-xs text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
              <span>{autoScheduleNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Lihat Jadwal Upload
            </button>
          </div>
        )}

        {visibleEntries.length === 0 ? (
          <div className="glass-pink rounded-3xl p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {ideas.length === 0
                ? 'Belum ada ide yang disimpan'
                : usageFilter === 'belum-dipakai'
                ? 'Semua ide Anda sudah terjadwal!'
                : usageFilter === 'sudah-terjadwal'
                ? 'Belum ada ide yang masuk jadwal'
                : 'Tidak ada ide dengan gaya video tersebut'}
            </p>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              {ideas.length === 0
                ? 'Pilih topik di atas lalu klik Buat Ide Video untuk mendapatkan ide pertama Anda.'
                : usageFilter === 'belum-dipakai' && scheduledCount > 0
                ? 'Ide yang sudah dijadwalkan otomatis berpindah ke daftar Sudah Terjadwal.'
                : 'Buat ide baru atau pilih tab lain di atas untuk melihat daftar ide Anda.'}
            </p>
            {usageFilter === 'belum-dipakai' && scheduledCount > 0 && (
              <button
                type="button"
                onClick={() => setUsageFilter('sudah-terjadwal')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B5CF6] hover:bg-violet-600 text-white text-xs font-semibold cursor-pointer"
              >
                <span>Lihat Sudah Terjadwal ({scheduledCount})</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {visibleEntries.map(({ idea, scheduleInfo }) => (
              <div
                key={idea.id}
                className="glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-pink-700 dark:text-pink-300 font-semibold">
                        {idea.format} · {idea.estimatedDuration} · {idea.targetAudience}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {idea.title}
                      </h4>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block text-xs font-bold whitespace-nowrap ${
                          scheduleInfo.linkedPlan?.status === 'Selesai Dipublikasikan' ||
                          idea.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : scheduleInfo.isScheduled
                            ? 'text-violet-700 dark:text-violet-300'
                            : scheduleInfo.hasScript
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {scheduleInfo.scheduleLabel}
                      </span>
                      {scheduleInfo.platformLabel && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {scheduleInfo.platformLabel}
                        </p>
                      )}
                    </div>
                  </div>

                  <IdeaDetailRows idea={idea} />
                </div>

                <div className="pt-3 border-t border-white/60 dark:border-white/10 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (idea.status === 'draft') {
                        void updateIdea(idea.id, { status: 'in_production' });
                      }
                      setSelectedIdeaForScript(idea);
                      setActiveModule('naskah');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#60A5FA] hover:bg-sky-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{scheduleInfo.hasScript ? 'Buka Naskah' : 'Tulis Naskah'}</span>
                  </button>

                  {scheduleInfo.linkedPlan ? (
                    <button
                      type="button"
                      onClick={() => setActiveModule('planner')}
                      className="glass-violet inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:brightness-95 text-violet-950 dark:text-violet-200 text-xs font-semibold cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Lihat Jadwal</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setPlanningIdea(idea)}
                        className="glass-violet inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:brightness-95 text-violet-950 dark:text-violet-200 text-xs font-semibold cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Atur Tanggal</span>
                      </button>

                      {draftSuggestions.some((s) => s.idea.id === idea.id) && (
                        <button
                          type="button"
                          onClick={() => void handleAutoScheduleSingle(idea.id)}
                          disabled={autoSchedulingId === idea.id || autoSchedulingAll}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {autoSchedulingId === idea.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="w-3.5 h-3.5" />
                          )}
                          <span>Jadwal Otomatis</span>
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setEditingIdea({ ...idea });
                      setEditTitleSuggestions([]);
                      setEditTitleError('');
                    }}
                    className="glass-input inline-flex items-center gap-1 px-3 py-1.5 rounded-xl hover:bg-white dark:hover:bg-slate-700/70 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      requestDeleteConfirm({
                        title: 'Hapus Ide Konten?',
                        itemName: idea.title,
                        onConfirm: () => deleteIdea(idea.id),
                      })
                    }
                    className="ml-auto p-1.5 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                    aria-label="Hapus ide"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Idea Modal */}
      {editingIdea && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="glass-shell w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Edit Ide Konten</h3>
              <button
                type="button"
                onClick={() => setEditingIdea(null)}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 glass-amber rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-amber-950 dark:text-amber-200">
                    Judul Singkat, Unik & Ber-Hook
                  </label>
                  <div className="flex items-center gap-1.5">
                    <GlassSelect
                      value={editHookStyle}
                      onChange={setEditHookStyle}
                      options={[
                        { value: 'Semua Variasi Hook', label: 'Semua Gaya Hook' },
                        { value: 'Curiosity Gap & Misteri', label: 'Curiosity Gap / Misteri' },
                        { value: 'Plot Twist & Kontra-Intuitif', label: 'Plot Twist / Anti-Mainstream' },
                        { value: 'Trik & Hack Cepat', label: 'Trik & Hack Cepat' },
                        { value: 'Mitos vs Fakta', label: 'Mitos vs Fakta' },
                        { value: 'POV & Tantangan Penonton', label: 'POV & Tantangan' },
                      ]}
                      ariaLabel="Pilih gaya hook judul"
                      menuMinWidth={210}
                      className="px-2.5 py-1 rounded-xl text-[11px] font-semibold text-amber-950 dark:text-amber-200"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSuggestEditTitles()}
                      disabled={loadingEditTitles}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FCD34D] hover:bg-amber-400 disabled:opacity-60 text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {loadingEditTitles ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Wand2 className="w-3 h-3" />
                      )}
                      <span>{editTitleSuggestions.length > 0 ? 'Racik Ulang Judul' : 'Racik Judul Ber-Hook'}</span>
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={editingIdea.title}
                  onChange={(e) => setEditingIdea({ ...editingIdea, title: e.target.value })}
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
                {editTitleError && (
                  <p className="text-xs text-rose-600 dark:text-rose-300">{editTitleError}</p>
                )}
                {editTitleSuggestions.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <p className="text-[11px] font-bold text-amber-950 dark:text-amber-200">
                      Pilih saran judul singkat ber-hook (klik untuk mengganti judul):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {editTitleSuggestions.map((item, idx) => {
                        const isSelected = editingIdea.title === item.title;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setEditingIdea({ ...editingIdea, title: item.title })}
                            className={`p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-sm'
                                : 'glass-input hover:bg-amber-50 dark:hover:bg-amber-500/15 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {item.hookType && (
                              <span
                                className={`inline-block text-[10px] font-bold uppercase tracking-wider mb-0.5 ${
                                  isSelected ? 'text-amber-300 dark:text-amber-700' : 'text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {item.hookType}
                              </span>
                            )}
                            <p className="text-xs font-bold leading-snug">{item.title}</p>
                            <p
                              className={`text-[11px] mt-1 leading-snug ${
                                isSelected ? 'text-slate-300 dark:text-slate-600' : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {item.reason}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="glass-pink rounded-2xl p-3">
                <label className="block text-xs font-bold text-pink-950 dark:text-pink-200 mb-1">Format Video</label>
                <GlassSelect
                  value={editingIdea.format}
                  onChange={(v) => setEditingIdea({ ...editingIdea, format: v as IdeaFormat })}
                  options={IDEA_FORMATS}
                  ariaLabel="Format Video"
                  className="w-full px-3 py-2 text-sm rounded-2xl"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">Estimasi Durasi</label>
                <input
                  type="text"
                  value={editingIdea.estimatedDuration}
                  onChange={(e) =>
                    setEditingIdea({ ...editingIdea, estimatedDuration: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2 glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">Hook Pembuka</label>
                <textarea
                  rows={2}
                  value={editingIdea.hook}
                  onChange={(e) => setEditingIdea({ ...editingIdea, hook: e.target.value })}
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2 glass-panel rounded-2xl p-3">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Ringkasan Isi</label>
                <textarea
                  rows={3}
                  value={editingIdea.summary}
                  onChange={(e) => setEditingIdea({ ...editingIdea, summary: e.target.value })}
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2 glass-emerald rounded-2xl p-3">
                <label className="block text-xs font-bold text-emerald-950 dark:text-emerald-200 mb-1">Saran Visual / Ilustrasi</label>
                <textarea
                  rows={2}
                  value={editingIdea.visualSuggestions}
                  onChange={(e) =>
                    setEditingIdea({ ...editingIdea, visualSuggestions: e.target.value })
                  }
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingIdea(null)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#F472B6] hover:bg-pink-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule to Planner Modal */}
      {planningIdea && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPlanner}
            className="glass-shell w-full max-w-md rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Masukkan ke Jadwal & Upload</h3>
              <button
                type="button"
                onClick={() => setPlanningIdea(null)}
                className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">{planningIdea.title}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1">
                  Tanggal Produksi
                </label>
                <input
                  type="date"
                  required
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">
                  Batas Waktu
                </label>
                <input
                  type="date"
                  required
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="glass-amber rounded-2xl p-3">
              <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 mb-1">
                Catatan Produksi
              </label>
              <textarea
                rows={2}
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Properti, catatan kelas, atau target rilis..."
                className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanningIdea(null)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A78BFA] hover:bg-violet-500 text-white text-xs font-semibold shadow-sm cursor-pointer"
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

function IdeaDetailRows({ idea }: { idea: GeneratedIdeaDraft }) {
  return (
    <div className="space-y-2 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
      <div className="glass-pink rounded-xl px-3 py-2">
        <span className="font-bold text-pink-950 dark:text-pink-200">Hook Pembuka:</span> "{idea.hook}"
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="glass-sky rounded-xl px-3 py-2">
          <span className="font-bold text-sky-950 dark:text-sky-200">Topik Utama:</span> {idea.mainTopic}
        </div>
        <div className="glass-amber rounded-xl px-3 py-2">
          <span className="font-bold text-amber-950 dark:text-amber-200">Sudut Pandang:</span> {idea.angle}
        </div>
      </div>
      <div className="glass-input rounded-xl px-3 py-2 space-y-1.5">
        <p>
          <span className="font-bold text-slate-900 dark:text-slate-100">Ringkasan Isi:</span> {idea.summary}
        </p>
        <p>
          <span className="font-bold text-violet-900 dark:text-violet-300">Pesan Utama:</span> {idea.keyMessage}
        </p>
        <p>
          <span className="font-bold text-sky-900 dark:text-sky-300">Saran Visual:</span> {idea.visualSuggestions}
        </p>
        <p>
          <span className="font-bold text-emerald-900 dark:text-emerald-300">Alasan Layak Dibuat:</span> {idea.whyWorthCreating}
        </p>
      </div>
    </div>
  );
}
