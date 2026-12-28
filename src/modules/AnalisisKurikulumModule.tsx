import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  History,
  Lightbulb,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { GlassSelect } from '../components/GlassSelect';
import { PresentationIllustration } from '../components/ModuleIllustrations';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CpnsResearchSelection } from '../data/cpnsContentLibrary';
import type { CuriosityResearchSelection } from '../data/curiosityContentLibrary';
import type { EnglishResearchSelection } from '../data/englishContentLibrary';
import { ApiError, callProtectedApi } from '../lib/apiClient';
import { getAnalysisContentStatus } from '../lib/uploadAssistantHelpers';
import type { CurriculumAnalysis, GeneratedAnalysisDraft } from '../types';

const ENGLISH_AUDIENCE_LABEL = 'Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD)';

const TARGET_AUDIENCES = [
  'Semua Siswa SD & Orang Tua',
  'Siswa SD Kelas 1–3',
  'Siswa SD Kelas 4–6',
  ENGLISH_AUDIENCE_LABEL,
  'Pejuang CPNS & Pelamar ASN Indonesia',
  'Guru & Pendidik Kreatif',
];

const SOCIAL_PLATFORMS = [
  'Semua Platform (TikTok, Reels, Shorts)',
  'TikTok',
  'Instagram Reels',
  'YouTube Shorts',
  'YouTube Edukasi Panjang',
];

export function AnalisisKurikulumModule({
  englishResearch = null,
  curiosityResearch = null,
  cpnsResearch = null,
}: {
  englishResearch?: EnglishResearchSelection | null;
  curiosityResearch?: CuriosityResearchSelection | null;
  cpnsResearch?: CpnsResearchSelection | null;
}) {
  const {
    workspace,
    analyses,
    ideas,
    plannerItems,
    scripts,
    audios,
    saveAnalysis,
    deleteAnalysis,
    requestDeleteConfirm,
    setSelectedAnalysisForIdeas,
    setActiveModule,
    englishLibraryEnabled,
  } = useWorkspace();

  const [topic, setTopic] = useState('');
  const [targetAudience, setTargetAudience] = useState(TARGET_AUDIENCES[0]);
  const [platform, setPlatform] = useState(SOCIAL_PLATFORMS[0]);

  const audienceOptions = useMemo(
    () =>
      englishLibraryEnabled
        ? TARGET_AUDIENCES
        : TARGET_AUDIENCES.filter((a) => a !== ENGLISH_AUDIENCE_LABEL),
    [englishLibraryEnabled],
  );

  useEffect(() => {
    if (englishResearch) {
      setTopic(englishResearch.topicTitle);
      setTargetAudience(ENGLISH_AUDIENCE_LABEL);
    }
  }, [englishResearch]);

  useEffect(() => {
    if (curiosityResearch) {
      setTopic(curiosityResearch.topicTitle);
    }
  }, [curiosityResearch]);

  useEffect(() => {
    if (cpnsResearch) {
      setTopic(cpnsResearch.topicTitle);
      setTargetAudience('Pejuang CPNS & Pelamar ASN Indonesia');
    }
  }, [cpnsResearch]);

  useEffect(() => {
    if (!englishLibraryEnabled) {
      setTargetAudience((prev) =>
        prev === ENGLISH_AUDIENCE_LABEL ? TARGET_AUDIENCES[0] : prev,
      );
    }
  }, [englishLibraryEnabled]);

  const [analyzing, setAnalyzing] = useState(false);
  const [retryStatus, setRetryStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [draft, setDraft] = useState<GeneratedAnalysisDraft | null>(null);
  const [savedCurrentId, setSavedCurrentId] = useState<string | null>(null);
  const [viewingSaved, setViewingSaved] = useState<CurriculumAnalysis | null>(null);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [copiedTitleIdx, setCopiedTitleIdx] = useState<number | null>(null);

  const analyzingLockRef = useRef(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
    };
  }, []);

  const handleCopyShortTitle = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedTitleIdx(idx);
    setTimeout(() => setCopiedTitleIdx(null), 1600);
  };

  const runAnalyze = async () => {
    if (analyzingLockRef.current || analyzing) return;
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    analyzingLockRef.current = true;
    setErrorMsg('');
    setSuccessMsg('');
    setRetryStatus('Menganalisa tren media sosial terkini...');
    setAnalyzing(true);

    try {
      const res = await callProtectedApi<{ analysis: GeneratedAnalysisDraft }>(
        '/api/ai/analyze-curriculum',
        {
          topic: topic.trim() || 'Konten Pembelajaran SD Populer',
          targetAudience,
          platform,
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
      setViewingSaved(null);
      setSavedCurrentId(null);
      setDraft(res.analysis);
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
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      analyzingLockRef.current = false;
      setAnalyzing(false);
      setRetryStatus('');
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAnalyze();
  };

  const handleSaveAnalysis = async (): Promise<CurriculumAnalysis | null> => {
    if (!draft) return null;
    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await saveAnalysis({
        title: draft.title || `Analisa Tren: ${topic.trim() || 'Edukasi SD'}`,
        curriculum: platform,
        academicYear: 'Tren Terkini',
        gradeLevel: 4,
        phase: 'Fase B',
        subject: targetAudience,
        topic: topic.trim() || 'Konten Pembelajaran Populer',
        referenceDocName: '',
        hasReferenceDoc: false,
        isVerifiedAgainstDoc: Boolean(draft.isVerifiedAgainstDoc),
        verificationNote: draft.verificationNote,
        relevantMaterials: draft.relevantMaterials,
        learningOutcomes: draft.learningOutcomes,
        learningObjectives: draft.learningObjectives,
        conceptMap: draft.conceptMap || [],
        studentDifficulties: draft.studentDifficulties || [],
        dailyLifeConnections: draft.dailyLifeConnections,
        crossCurricularLinks: [],
        videoOpportunities: draft.videoOpportunities,
      });
      setSavedCurrentId(saved.id);
      setSuccessMsg('Analisa tren & saran konten berhasil disimpan.');
      return saved;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan analisa.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateIdeas = async () => {
    let targetAnalysis: CurriculumAnalysis | null = viewingSaved;

    if (!targetAnalysis && draft) {
      if (savedCurrentId) {
        targetAnalysis = analyses.find((a) => a.id === savedCurrentId) || null;
      }
      if (!targetAnalysis) {
        targetAnalysis = await handleSaveAnalysis();
      }
    }

    if (targetAnalysis) {
      setSelectedAnalysisForIdeas(targetAnalysis);
      setActiveModule('bank-ide');
    }
  };

  const activeResult = viewingSaved || draft;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Simple Input Form & History */}
      <div className="xl:col-span-5 space-y-6">
        <form
          onSubmit={handleAnalyze}
          className="glass-panel rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-2 mb-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#0F7682] text-white shadow-sm flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Cari Topik yang Sedang Ramai
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Biarkan AI mencarikan tren konten yang banyak dicari.
                </p>
              </div>
            </div>

            {analyses.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSavedModal(true)}
                className="glass-sky inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] hover:brightness-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <History className="w-3.5 h-3.5" />
                <span>Riwayat ({analyses.length})</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div className="glass-sky rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-sky-950 dark:text-sky-200 mb-1.5">
                Topik yang Ingin Dibahas (Boleh Kosong)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Trik Matematika, Eksperimen Sains, Bahasa Inggris..."
                className="glass-input w-full px-3.5 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
              />
            </div>

            <div className="glass-violet rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1.5">
                Penonton Utama
              </label>
              <GlassSelect
                value={targetAudience}
                onChange={setTargetAudience}
                options={audienceOptions}
                ariaLabel="Penonton Utama"
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
            </div>

            <div className="glass-pink rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-slate-900 dark:text-sky-200 mb-1.5">
                Mau Upload di Mana?
              </label>
              <GlassSelect
                value={platform}
                onChange={setPlatform}
                options={SOCIAL_PLATFORMS}
                ariaLabel="Mau Upload di Mana"
                className="w-full px-3.5 py-2.5 text-sm rounded-2xl"
              />
            </div>
          </div>

          {analyzing && retryStatus && (
            <div className="glass-sky p-3 rounded-xl text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#0F7682] dark:text-[#57C2CE]" />
                <span className="truncate">{retryStatus}</span>
              </div>
              <button
                type="button"
                onClick={() => analyzeAbortRef.current?.abort()}
                className="px-2.5 py-1 rounded-lg bg-[#0F7682]/10 hover:bg-[#0F7682]/20 dark:bg-[#25A4B2]/15 dark:hover:bg-[#25A4B2]/25 text-xs font-semibold cursor-pointer shrink-0"
              >
                Batalkan
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="glass-rose p-3.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void runAnalyze()}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {successMsg && (
            <div className="glass-emerald p-3 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-[#0F7682] hover:bg-[#0B606B] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sedang Mencari Tren...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-current" />
                <span>Cari Tren Viral Sekarang</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Right Result Panel */}
      <div className="xl:col-span-7">
        {!activeResult ? (
          <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-10 text-center min-h-[420px] flex flex-col items-center justify-center">
            <PresentationIllustration className="w-20 h-20 mb-4" />
            <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mb-1.5">
              Siap Mencari Ide Konten yang Ramai Ditonton?
            </h3>
            <p className="text-sm text-[#45606A] dark:text-[#9FB4BC] max-w-md leading-relaxed">
              Klik <strong className="text-[#1B2B31] dark:text-[#EAF2F4] font-semibold">Cari Tren Viral Sekarang</strong> di sebelah kiri untuk melihat topik populer, contoh judul pendek, hingga saran jam upload.
            </p>
          </div>
        ) : (
          <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5">
            {/* Header & Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/60 dark:border-white/10 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-1">
                  <p className="text-xs font-semibold text-[#0F7682] dark:text-[#57C2CE]">
                    {viewingSaved
                      ? `${viewingSaved.curriculum} · ${viewingSaved.subject}`
                      : `${platform} · ${targetAudience}`}
                  </p>
                  {(() => {
                    const targetAnl =
                      viewingSaved ||
                      (savedCurrentId ? analyses.find((a) => a.id === savedCurrentId) : undefined);
                    if (!targetAnl) return null;
                    const st = getAnalysisContentStatus(
                      targetAnl,
                      ideas,
                      plannerItems,
                      scripts,
                      audios,
                    );
                    return <ContentStatusLabel label={st.label} tone={st.tone} />;
                  })()}
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{activeResult.title}</h2>
                {activeResult.verificationNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{activeResult.verificationNote}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {!viewingSaved && (
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    disabled={saving || Boolean(savedCurrentId)}
                    className="glass-sky inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hover:brightness-95 disabled:opacity-60 text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savedCurrentId ? 'Tersimpan' : saving ? 'Menyimpan...' : 'Simpan Hasil'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGenerateIdeas}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Lanjut: Buat Ide Video</span>
                </button>
              </div>
            </div>

            {/* Colored Liquid Glass Output Columns */}
            <div className="space-y-4">
              {/* Column 1: Dunia Sosmed Sekarang */}
              <div className="glass-sky rounded-2xl p-5">
                <h4 className="text-sm font-bold text-[#0B5C66] dark:text-[#7CD8E1] mb-2">
                  1. Tren Sosmed Saat Ini
                </h4>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                  {activeResult.learningOutcomes}
                </p>
              </div>

              {/* Column 2 & 3 Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="glass-sky rounded-2xl p-5">
                  <h4 className="text-sm font-bold text-sky-950 dark:text-sky-200 mb-2.5">
                    2. Topik yang Banyak Dicari
                  </h4>
                  <ul className="space-y-2 pl-4 list-disc text-sm text-slate-800 dark:text-slate-200">
                    {activeResult.relevantMaterials.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="glass-pink rounded-2xl p-5">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-sky-200 mb-2.5">
                    3. Kenapa Berpotensi Ramai
                  </h4>
                  <ul className="space-y-2 pl-4 list-disc text-sm text-slate-800 dark:text-slate-200">
                    {activeResult.dailyLifeConnections.map((item, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Column 4: Rekomendasi Konten Saran */}
              <div className="glass-violet rounded-2xl p-5">
                <h4 className="text-sm font-bold text-blue-950 dark:text-sky-200 mb-2.5">
                  4. Ide Konten Siap Dibuat
                </h4>
                <ul className="space-y-2 pl-4 list-disc text-sm text-slate-800 dark:text-slate-200">
                  {activeResult.videoOpportunities.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 5: Hook & Tips Eksekusi */}
              <div className="glass-emerald rounded-2xl p-5">
                <h4 className="text-sm font-bold text-emerald-950 dark:text-emerald-200 mb-2.5">
                  5. Kalimat Pembuka (3 Detik Pertama)
                </h4>
                <ul className="space-y-2 pl-4 list-disc text-sm text-slate-800 dark:text-slate-200">
                  {activeResult.learningObjectives.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Column 6: Saran Judul Singkat & Menarik Penonton */}
              {activeResult.conceptMap && activeResult.conceptMap.length > 0 && (
                <div className="glass-cyan rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="text-sm font-bold text-cyan-950 dark:text-cyan-200">
                        6. Pilihan Judul Singkat & Menarik Penonton
                      </h4>
                      <p className="text-xs text-cyan-900/80 dark:text-cyan-300/80">
                        Klik tombol Salin untuk memakai judul singkat yang memancing rasa penasaran.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeResult.conceptMap.map((titleItem, idx) => (
                      <div
                        key={idx}
                        className="glass-input flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl"
                      >
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {titleItem}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyShortTitle(titleItem, idx)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F4F5] hover:bg-[#DCE4F4] dark:bg-[#25A4B2]/15 dark:hover:bg-[#25A4B2]/25 text-[#43588A] dark:text-[#A9BBE6] text-xs font-semibold cursor-pointer"
                          title="Salin judul singkat"
                        >
                          {copiedTitleIdx === idx ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Column 7: Saran & Pengingat Jadwal Upload Asisten */}
              {activeResult.studentDifficulties && activeResult.studentDifficulties.length > 0 && (
                <div className="glass-indigo rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h4 className="text-sm font-bold text-blue-950 dark:text-sky-200">
                      7. Saran Jam Upload (TikTok · IG · Shorts)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveModule('planner')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-sm cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Atur Jadwal Upload</span>
                    </button>
                  </div>
                  <ul className="space-y-2.5">
                    {activeResult.studentDifficulties.map((sched, idx) => (
                      <li
                        key={idx}
                        className="glass-input p-3 rounded-xl text-sm text-slate-800 dark:text-slate-200 leading-relaxed"
                      >
                        {sched}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Bottom Step-by-Step CTA */}
            <div className="pt-4 border-t border-white/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sudah cocok dengan topik ini? Lanjutkan langsung ke pembuatan ide video.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                {!viewingSaved && (
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    disabled={saving || Boolean(savedCurrentId)}
                    className="glass-sky inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hover:brightness-95 disabled:opacity-60 text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1] cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savedCurrentId ? 'Tersimpan' : saving ? 'Menyimpan...' : 'Simpan Hasil'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGenerateIdeas}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Lanjut: Buat Ide Video →</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Riwayat Riset Modal */}
      {showSavedModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Riset tersimpan"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45"
          onClick={() => setShowSavedModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-shell w-full max-w-lg rounded-3xl p-6 space-y-4 max-h-[80vh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Riwayat Riset Tren ({analyses.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowSavedModal(false)}
                className="p-2 rounded-xl glass-input text-slate-500 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                aria-label="Tutup riwayat riset"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 overflow-y-auto pr-1">
              {analyses.map((item) => {
                const st = getAnalysisContentStatus(item, ideas, plannerItems, scripts, audios);
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl transition-all flex items-center justify-between gap-2 ${
                      viewingSaved?.id === item.id
                        ? 'glass-sky ring-1 ring-[#0F7682]/35 dark:ring-[#25A4B2]/45'
                        : 'glass-input hover:bg-[#E6F4F5]/75 dark:hover:bg-[#25A4B2]/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setViewingSaved(item);
                        setDraft(null);
                        setSuccessMsg('');
                        setShowSavedModal(false);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </p>
                        <ContentStatusLabel label={st.label} tone={st.tone} />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {item.curriculum} · {item.subject}
                        {st.hasBeenUsed ? ` · ${st.detail}` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        requestDeleteConfirm({
                          title: 'Hapus Hasil Riset?',
                          itemName: item.title,
                          onConfirm: async () => {
                            await deleteAnalysis(item.id);
                            if (viewingSaved?.id === item.id) setViewingSaved(null);
                          },
                        })
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer shrink-0"
                      aria-label="Hapus riset"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
