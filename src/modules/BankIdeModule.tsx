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
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { GlassSelect } from '../components/GlassSelect';
import { LampIllustration } from '../components/ModuleIllustrations';
import { MonthDatePopupPicker } from '../components/MonthDatePopupPicker';
import { PerformanceSuggestionsPanel } from '../components/performa/PerformanceSuggestionsPanel';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CpnsResearchSelection } from '../data/cpnsContentLibrary';
import type { CuriosityResearchSelection } from '../data/curiosityContentLibrary';
import type { EnglishResearchSelection } from '../data/englishContentLibrary';
import { ApiError, callProtectedApi } from '../lib/apiClient';
import {
  buildIdeaAutoScheduleSuggestions,
  CONTENT_STATUS_TONES,
  getAnalysisContentStatus,
  getIdeaScheduleInfo,
  getTitleQuickStatus,
  UNSCHEDULED_DATE_SENTINEL,
  UNSCHEDULED_MONTH_KEY,
} from '../lib/uploadAssistantHelpers';
import {
  CONTENT_STYLES,
  IDEA_FORMATS,
  type ContentIdea,
  type GeneratedIdeaDraft,
  type IdeaFormat,
  type ShortTitleSuggestion,
} from '../types';

export function BankIdeModule({
  activeMaterialTopic = '',
  englishResearch = null,
  curiosityResearch = null,
  cpnsResearch = null,
}: {
  activeMaterialTopic?: string;
  englishResearch?: EnglishResearchSelection | null;
  curiosityResearch?: CuriosityResearchSelection | null;
  cpnsResearch?: CpnsResearchSelection | null;
} = {}) {
  const {
    workspace,
    analyses,
    ideas,
    plannerItems,
    scripts,
    audios,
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
  const [selectedContentStyles, setSelectedContentStyles] = useState<string[]>([]);
  const [targetPlatform, setTargetPlatform] = useState<string>('YouTube & Shorts (Utama)');
  const [hookStyle, setHookStyle] = useState<string>('Semua Variasi (Beragam)');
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
  const ideasAbortRef = useRef<AbortController | null>(null);

  // Edit modal state
  const [editingIdea, setEditingIdea] = useState<ContentIdea | null>(null);
  const [editHookStyle, setEditHookStyle] = useState('Semua Variasi Hook');
  const [loadingEditTitles, setLoadingEditTitles] = useState(false);
  const [editTitleStatus, setEditTitleStatus] = useState('');
  const [editTitleSuggestions, setEditTitleSuggestions] = useState<ShortTitleSuggestion[]>([]);
  const [editTitleError, setEditTitleError] = useState('');
  const editTitleLockRef = useRef(false);
  const editTitleAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      ideasAbortRef.current?.abort();
      editTitleAbortRef.current?.abort();
    };
  }, []);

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

  useEffect(() => {
    if (activeMaterialTopic) {
      setCustomTopic(activeMaterialTopic);
      setSourceAnalysisId('');
    }
  }, [activeMaterialTopic]);

  const toggleContentStylePref = (style: string) => {
    setSelectedContentStyles((prev) =>
      prev.includes(style) ? prev.filter((item) => item !== style) : [...prev, style],
    );
  };

  const handleGenerateIdeas = async () => {
    if (generatingLockRef.current || generating) return;
    const chosenAnalysis = analyses.find((a) => a.id === sourceAnalysisId) || null;
    if (!chosenAnalysis && !customTopic.trim()) {
      setErrorMsg('Pilih analisis kurikulum tersimpan atau tulis topik pembelajaran.');
      return;
    }

    const controller = new AbortController();
    ideasAbortRef.current = controller;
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
          contentStyles: selectedContentStyles,
          targetPlatform,
          hookStyle,
          englishLibraryContext: englishResearch,
          curiosityLibraryContext: curiosityResearch,
          cpnsLibraryContext: cpnsResearch,
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
          signal: controller.signal,
        },
      );
      const enrichedDrafts = (res.ideas || []).map((draft) => {
        const alts = Array.isArray(draft.hookOptions) ? draft.hookOptions : [];
        const hasPrimary = alts.some((opt) => opt.text === draft.hook);
        const hookOptions =
          draft.hook && alts.length > 0 && !hasPrimary
            ? [{ style: draft.hookType || 'Hook Utama', text: draft.hook }, ...alts]
            : alts;
        return { ...draft, hookOptions };
      });
      setSavedDraftIndices(new Set());
      setGeneratedDrafts(enrichedDrafts);
      setSelectedAnalysisForIdeas(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
      if (ideasAbortRef.current === controller) {
        ideasAbortRef.current = null;
      }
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

  const handleSelectDraftHook = (idx: number, chosenHook: string, chosenHookType?: string) => {
    setGeneratedDrafts((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              hook: chosenHook,
              ...(chosenHookType ? { hookType: chosenHookType } : {}),
            }
          : item,
      ),
    );
  };

  const buildPersistableIdea = (draft: GeneratedIdeaDraft) => {
    const {
      shortTitleOptions: _omitTitles,
      hookType: _omitHookType,
      hookOptions: _omitHookOpts,
      contentStyle,
      ...ideaFields
    } = draft;
    const cleanStyle = contentStyle?.trim();
    const angle =
      cleanStyle && !ideaFields.angle.toLowerCase().includes(cleanStyle.toLowerCase())
        ? `[Bentuk: ${cleanStyle}] ${ideaFields.angle}`
        : ideaFields.angle;
    return {
      ...ideaFields,
      angle: angle.slice(0, 1000),
    };
  };

  const handleSaveDraft = async (
    draft: GeneratedIdeaDraft,
    idx: number,
  ): Promise<ContentIdea | null> => {
    setDraftActionError('');
    try {
      const ideaFields = buildPersistableIdea(draft);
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
        const ideaFields = buildPersistableIdea(draft);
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
    const controller = new AbortController();
    editTitleAbortRef.current = controller;
    editTitleLockRef.current = true;
    setLoadingEditTitles(true);
    setEditTitleStatus('Meracik judul ber-hook...');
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
        {
          onStatus: (msg) => setEditTitleStatus(msg),
          signal: controller.signal,
        },
      );
      setEditTitleSuggestions(res.titles || []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) {
        return;
      }
      setEditTitleError(
        err instanceof Error ? err.message : 'Gagal membuat saran judul singkat.',
      );
    } finally {
      if (editTitleAbortRef.current === controller) {
        editTitleAbortRef.current = null;
      }
      editTitleLockRef.current = false;
      setLoadingEditTitles(false);
      setEditTitleStatus('');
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
      await savePlannerItem(
        {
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
        },
        { source: 'manual' },
      );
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
      await savePlannerItem(
        {
          ideaId: match.idea.id,
          analysisId: match.idea.analysisId,
          title: match.idea.title,
          format: match.idea.format,
          scheduledDate: UNSCHEDULED_DATE_SENTINEL,
          deadlineDate: UNSCHEDULED_DATE_SENTINEL,
          weekLabel: 'Belum Ditanggali',
          monthKey: UNSCHEDULED_MONTH_KEY,
          status: 'Terjadwal',
          notes: `[Jadwal Otomatis] Ide tersedia di jadwal · Belum ada tanggal (atur manual atau lewat Caption). Rekomendasi: ${match.recommendedPlatform} · ${match.suggestedTimeWib}`,
        },
        { source: 'auto' },
      );
      await updateIdea(match.idea.id, { status: 'planned' });
      setAutoScheduleNotice(
        `"${match.idea.title}" tersedia di jadwal (belum bertanggal — atur manual atau tentukan tanggal upload lewat menu Caption).`,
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
        await savePlannerItem(
          {
            ideaId: match.idea.id,
            analysisId: match.idea.analysisId,
            title: match.idea.title,
            format: match.idea.format,
            scheduledDate: UNSCHEDULED_DATE_SENTINEL,
            deadlineDate: UNSCHEDULED_DATE_SENTINEL,
            weekLabel: 'Belum Ditanggali',
            monthKey: UNSCHEDULED_MONTH_KEY,
            status: 'Terjadwal',
            notes: `[Jadwal Otomatis] Ide tersedia di jadwal · Belum ada tanggal (atur manual atau lewat Caption). Rekomendasi: ${match.recommendedPlatform} · ${match.suggestedTimeWib}`,
          },
          { source: 'auto' },
        );
        await updateIdea(match.idea.id, { status: 'planned' });
        count++;
      }
      setAutoScheduleNotice(
        `${count} ide draf masuk ke jadwal (belum bertanggal — atur manual atau tentukan tanggal upload lewat menu Caption).`,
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
        scheduleInfo: getIdeaScheduleInfo(idea, plannerItems, scripts, audios),
      })),
    [ideas, plannerItems, scripts, audios],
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
            <div className="w-10 h-10 rounded-2xl bg-[#0F7682] text-white flex items-center justify-center shrink-0">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Buat Ide Video & Judul Menarik</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Pilih hasil riset tren atau tulis topik sendiri, lalu klik Buat Ide Video di bawah.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="glass-sky rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
                Dari Hasil Riset Tren
              </label>
              {(() => {
                const chosen = analyses.find((a) => a.id === sourceAnalysisId);
                if (!chosen) return null;
                const st = getAnalysisContentStatus(chosen, ideas, plannerItems, scripts, audios);
                return <ContentStatusLabel label={st.shortLabel} tone={st.tone} />;
              })()}
            </div>
            <GlassSelect
              value={sourceAnalysisId}
              onChange={setSourceAnalysisId}
              options={[
                { value: '', label: '-- Atau tulis topik di sebelah --' },
                ...analyses.map((a) => {
                  const st = getAnalysisContentStatus(a, ideas, plannerItems, scripts, audios);
                  const toneStyle = CONTENT_STATUS_TONES[st.tone];
                  return {
                    value: a.id,
                    label: a.title,
                    badgeText: st.shortLabel,
                    badgeClass: toneStyle.badgeClass,
                    dotClass: toneStyle.dotClass,
                  };
                }),
              ]}
              ariaLabel="Dari Hasil Riset Tren"
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
            />
          </div>

          <div className="glass-pink rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1.5">
              Topik Manual (Jika Tidak Pilih Riset)
            </label>
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Contoh: Pecahan Sederhana Kelas 3"
              className="glass-input w-full px-3.5 py-2.5 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
            />
          </div>

          <div className="glass-violet rounded-2xl p-3.5">
            <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
              Gaya Hook Pembuka
            </label>
            <GlassSelect
              value={hookStyle}
              onChange={setHookStyle}
              options={[
                { value: 'Semua Variasi (Beragam)', label: 'Acak Beragam (Anti Bosan)' },
                { value: 'Open Loop / Penasaran Akhir', label: 'Open Loop (Penasaran Akhir)' },
                { value: 'Pattern Interrupt / Kontradiksi', label: 'Pattern Interrupt / Anti-Mainstream' },
                { value: 'Kesalahan Umum / Peringatan', label: 'Kesalahan Umum / Peringatan' },
                { value: 'Tantangan / Tebak-Tebakan Cepat', label: 'Tantangan / Tebak Cepat' },
                { value: 'POV / Situasi Relatable', label: 'POV / Situasi Nyata' },
                { value: 'Plot Twist / Fakta Tak Terduga', label: 'Plot Twist / Kejutan' },
                { value: 'Trik / Shortcut Cepat', label: 'Trik / Shortcut Cepat' },
                { value: 'Cerita Mini / Cliffhanger', label: 'Cerita Mini / Cliffhanger' },
              ]}
              ariaLabel="Gaya Hook Pembuka"
              menuMinWidth={240}
              className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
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

        <div className="glass-violet rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-blue-950 dark:text-sky-200">
                Bentuk Konten YouTube & Sosmed (Bisa Non-Narasi — Opsional)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Kosongkan agar otomatis menawarkan variasi non-narasi (kuis, tutorial, demo, dialog, infografis, dll).
              </p>
            </div>
            <div className="w-full sm:w-56 shrink-0">
              <GlassSelect
                value={targetPlatform}
                onChange={setTargetPlatform}
                options={[
                  { value: 'YouTube & Shorts (Utama)', label: 'Target: YouTube & Shorts' },
                  { value: 'YouTube Video Panjang (Search)', label: 'Target: YouTube Panjang' },
                  { value: 'TikTok & Instagram Reels', label: 'Target: TikTok & IG Reels' },
                  { value: 'Semua Sosmed', label: 'Target: Semua Sosmed' },
                ]}
                ariaLabel="Target Platform"
                menuMinWidth={220}
                className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {CONTENT_STYLES.map((style) => {
              const active = selectedContentStyles.includes(style);
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => toggleContentStylePref(style)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F7682] text-white shadow-sm'
                      : 'glass-input text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-[#0F7682]/15'
                  }`}
                >
                  {style}
                </button>
              );
            })}
          </div>
        </div>

        {generating && retryStatus && (
          <div className="glass-sky p-3 rounded-xl text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#0F7682] dark:text-[#57C2CE]" />
              <span className="truncate">{retryStatus}</span>
            </div>
            <button
              type="button"
              onClick={() => ideasAbortRef.current?.abort()}
              className="px-2.5 py-1 rounded-lg bg-[#0F7682]/10 hover:bg-[#0F7682]/20 dark:bg-[#25A4B2]/15 dark:hover:bg-[#25A4B2]/25 text-xs font-semibold cursor-pointer shrink-0"
            >
              Batalkan
            </button>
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

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleGenerateIdeas}
            disabled={generating}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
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
      </div>

      {/* Performance-linked Content & Idea Improvement Suggestions */}
      <PerformanceSuggestionsPanel
        compact
        focusTopic={
          customTopic.trim() ||
          analyses.find((a) => a.id === sourceAnalysisId)?.topic ||
          activeMaterialTopic
        }
      />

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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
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
              const existingStatus = getTitleQuickStatus(
                draft.title,
                plannerItems,
                scripts,
                audios,
                ideas,
              );
              return (
                <div
                  key={idx}
                  className="glass-pink rounded-3xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-sky-800 dark:text-sky-300 font-semibold">
                        {draft.contentStyle ? (
                          <span className="text-blue-800 dark:text-sky-200 font-bold">
                            {draft.contentStyle} ·{' '}
                          </span>
                        ) : null}
                        {draft.format} · {draft.estimatedDuration} · {draft.targetAudience}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {draft.title}
                      </h4>
                      {existingStatus ? (
                        <div className="mt-1">
                          <ContentStatusLabel label={existingStatus.label} tone={existingStatus.tone} />
                        </div>
                      ) : isSaved ? (
                        <div className="mt-1">
                          <ContentStatusLabel label="Sudah Disimpan di Bank Ide" tone="pink" />
                        </div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleWriteScriptFromDraft(draft, idx)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-medium cursor-pointer whitespace-nowrap transition-colors"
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

                  {draft.hookOptions && draft.hookOptions.length > 0 && (
                    <div className="pt-2.5 border-t border-sky-200/70 dark:border-sky-400/20 space-y-1.5">
                      <p className="text-xs font-bold text-blue-950 dark:text-sky-200">
                        Variasi Hook Pembuka (Klik untuk ganti pembuka 3 detik pertama):
                      </p>
                      <div className="space-y-1.5">
                        {draft.hookOptions.map((opt, hIdx) => {
                          const isActive = draft.hook === opt.text;
                          return (
                            <button
                              key={hIdx}
                              type="button"
                              onClick={() => handleSelectDraftHook(idx, opt.text, opt.style)}
                              className={`w-full px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left leading-snug ${
                                isActive
                                  ? 'bg-[#0F7682] text-white shadow-sm'
                                  : 'glass-input text-slate-800 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-[#0F7682]/20'
                              }`}
                            >
                              <span
                                className={`block text-xs font-bold uppercase tracking-wide mb-0.5 ${
                                  isActive
                                    ? 'text-sky-100'
                                    : 'text-blue-700 dark:text-sky-300'
                                }`}
                              >
                                {opt.style}
                              </span>
                              <span>"{opt.text}"</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {draft.shortTitleOptions && draft.shortTitleOptions.length > 0 && (
                    <div className="pt-2.5 border-t border-sky-200/70 dark:border-sky-400/20">
                      <p className="text-xs font-bold text-slate-900 dark:text-sky-200 mb-1.5">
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
                                ? 'bg-[#0F7682] text-white shadow-sm'
                                : 'glass-input text-slate-800 dark:text-slate-200 hover:bg-[#E6F4F5] dark:hover:bg-[#0B606B]/20'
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
        <div className="glass-panel rounded-3xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white/60 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => setUsageFilter('belum-dipakai')}
                className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  usageFilter === 'belum-dipakai'
                    ? 'bg-[#0F7682] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                }`}
              >
                Belum Terjadwal ({unscheduledCount})
              </button>
              <button
                type="button"
                onClick={() => setUsageFilter('sudah-terjadwal')}
                className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  usageFilter === 'sudah-terjadwal'
                    ? 'bg-[#0F7682] text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                }`}
              >
                Sudah Terjadwal ({scheduledCount})
              </button>
              <button
                type="button"
                onClick={() => setUsageFilter('semua')}
                className={`px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  usageFilter === 'semua'
                    ? 'bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                }`}
              >
                Semua ({ideas.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <GlassSelect
                value={filterFormat}
                onChange={setFilterFormat}
                options={[
                  { value: 'Semua', label: 'Semua Gaya Video' },
                  ...IDEA_FORMATS.map((fmt) => ({ value: fmt, label: fmt })),
                ]}
                ariaLabel="Filter gaya video"
                menuMinWidth={200}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold"
              />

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
                      <span>Jadwalkan Otomatis ({draftSuggestions.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>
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
          <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-10 text-center flex flex-col items-center space-y-2.5">
            <LampIllustration className="w-16 h-16 mb-1" />
            <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              {ideas.length === 0
                ? 'Belum ada ide yang disimpan'
                : usageFilter === 'belum-dipakai'
                ? 'Semua ide Anda sudah terjadwal!'
                : usageFilter === 'sudah-terjadwal'
                ? 'Belum ada ide yang masuk jadwal'
                : 'Tidak ada ide dengan gaya video tersebut'}
            </p>
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] max-w-sm">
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
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white text-xs font-medium cursor-pointer transition-colors"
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
                      <p className="text-xs text-sky-700 dark:text-sky-300 font-semibold">
                        {idea.format} · {idea.estimatedDuration} · {idea.targetAudience}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {idea.title}
                      </h4>
                    </div>
                    <div className="text-right shrink-0">
                      <ContentStatusLabel
                        label={scheduleInfo.scheduleLabel}
                        tone={scheduleInfo.statusTone}
                      />
                      {scheduleInfo.platformLabel && (
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap mt-0.5">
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{scheduleInfo.hasScript ? 'Buka Naskah' : 'Tulis Naskah'}</span>
                  </button>

                  {scheduleInfo.linkedPlan ? (
                    <button
                      type="button"
                      onClick={() => setActiveModule('planner')}
                      className="glass-violet inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:brightness-95 text-blue-950 dark:text-sky-200 text-xs font-semibold cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Lihat Jadwal</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setPlanningIdea(idea)}
                        className="glass-violet inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:brightness-95 text-blue-950 dark:text-sky-200 text-xs font-semibold cursor-pointer"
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
        <div role="dialog" aria-modal="true" aria-label="Form ide" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45">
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
              <div className="sm:col-span-2 glass-sky rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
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
                      className="px-2.5 py-1 rounded-xl text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSuggestEditTitles()}
                      disabled={loadingEditTitles}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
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
                {loadingEditTitles && editTitleStatus && (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#0B5C66] dark:text-[#9BE2E8] bg-white/50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span className="truncate">{editTitleStatus}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => editTitleAbortRef.current?.abort()}
                      className="px-2 py-0.5 rounded bg-[#0F7682]/10 hover:bg-[#0F7682]/20 dark:bg-[#25A4B2]/15 font-semibold cursor-pointer shrink-0"
                    >
                      Batalkan
                    </button>
                  </div>
                )}
                {editTitleError && (
                  <p className="text-xs text-rose-600 dark:text-rose-300">{editTitleError}</p>
                )}
                {editTitleSuggestions.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <p className="text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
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
                                ? 'bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#102024] shadow-sm'
                                : 'glass-input hover:bg-[#E6F4F5] dark:hover:bg-[#25A4B2]/15 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {item.hookType && (
                              <span
                                className={`inline-block text-xs font-bold uppercase tracking-wider mb-0.5 ${
                                  isSelected ? 'text-cyan-100 dark:text-[#0B3940]' : 'text-[#0F7682] dark:text-[#57C2CE]'
                                }`}
                              >
                                {item.hookType}
                              </span>
                            )}
                            <p className="text-xs font-bold leading-snug">{item.title}</p>
                            <p
                              className={`text-xs mt-1 leading-snug ${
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
                <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1">Format Video</label>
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
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Hook Pembuka (3 Detik Pertama — Tanpa Salam Klise)
                </label>
                <textarea
                  rows={2}
                  value={editingIdea.hook}
                  onChange={(e) => setEditingIdea({ ...editingIdea, hook: e.target.value })}
                  placeholder="Langsung buka dengan rasa penasaran, kejutan, kesalahan umum, atau tantangan singkat..."
                  className="glass-input w-full px-3 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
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
                className="px-5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule to Planner Modal */}
      {planningIdea && (
        <div role="dialog" aria-modal="true" aria-label="Form ide" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Tanggal Produksi
                </label>
                <MonthDatePopupPicker
                  value={planDate}
                  onChange={setPlanDate}
                  ariaLabel="Tanggal Produksi"
                  className="py-2 text-xs"
                />
              </div>
              <div className="glass-sky rounded-2xl p-3">
                <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1">
                  Batas Waktu
                </label>
                <MonthDatePopupPicker
                  value={deadlineDate}
                  onChange={setDeadlineDate}
                  ariaLabel="Batas Waktu"
                  className="py-2 text-xs"
                />
              </div>
            </div>
            <div className="glass-sky rounded-2xl p-3">
              <label className="block text-xs font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-1">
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0F7682] text-white text-xs font-semibold shadow-sm cursor-pointer"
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
      <div className="glass-pink rounded-xl px-3 py-2 space-y-0.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-bold text-slate-900 dark:text-sky-200">Hook Pembuka:</span>
          {idea.hookType && (
            <span className="text-xs font-bold uppercase tracking-wide text-blue-800 dark:text-sky-200">
              {idea.hookType}
            </span>
          )}
        </div>
        <p>"{idea.hook}"</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="glass-sky rounded-xl px-3 py-2">
          <span className="font-bold text-sky-950 dark:text-sky-200">Topik Utama:</span> {idea.mainTopic}
        </div>
        <div className="glass-sky rounded-xl px-3 py-2">
          <span className="font-bold text-[#0B5C66] dark:text-[#7CD8E1]">Sudut Pandang:</span> {idea.angle}
        </div>
      </div>
      <div className="glass-input rounded-xl px-3 py-2 space-y-1.5">
        <p>
          <span className="font-bold text-slate-900 dark:text-slate-100">Ringkasan Isi:</span> {idea.summary}
        </p>
        <p>
          <span className="font-bold text-blue-900 dark:text-sky-300">Pesan Utama:</span> {idea.keyMessage}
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
