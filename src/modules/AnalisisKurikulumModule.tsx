import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Lightbulb,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import { GlassSelect } from '../components/GlassSelect';
import { useWorkspace } from '../context/WorkspaceContext';
import type { EnglishResearchSelection } from '../data/englishContentLibrary';
import { callProtectedApi } from '../lib/apiClient';
import type { CurriculumAnalysis, GeneratedAnalysisDraft } from '../types';

const ENGLISH_AUDIENCE_LABEL = 'Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD)';

const TARGET_AUDIENCES = [
  'Semua Siswa SD & Orang Tua',
  'Siswa SD Kelas 1–3',
  'Siswa SD Kelas 4–6',
  ENGLISH_AUDIENCE_LABEL,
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
}: {
  englishResearch?: EnglishResearchSelection | null;
}) {
  const {
    workspace,
    analyses,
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
      setTopic(`${englishResearch.topicTitle} (${englishResearch.contextLabel})`);
      setTargetAudience(ENGLISH_AUDIENCE_LABEL);
    }
  }, [englishResearch]);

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
  const [copiedTitleIdx, setCopiedTitleIdx] = useState<number | null>(null);

  const analyzingLockRef = useRef(false);

  const handleCopyShortTitle = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedTitleIdx(idx);
    setTimeout(() => setCopiedTitleIdx(null), 1600);
  };

  const runAnalyze = async () => {
    if (analyzingLockRef.current || analyzing) return;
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
          model: workspace?.aiModelText || 'gemini-4-hydrogen',
        },
        {
          onStatus: (msg) => setRetryStatus(msg),
        },
      );
      setViewingSaved(null);
      setSavedCurrentId(null);
      setDraft(res.analysis);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI sementara tidak tersedia. Silakan coba kembali.',
      );
    } finally {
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
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-2xl bg-[#FCD34D] text-slate-900 shadow-sm flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Cari Topik yang Sedang Ramai
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Tidak perlu bingung mau bikin konten apa — biarkan AI mencarikan trennya.
              </p>
            </div>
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
                className="glass-input w-full px-3.5 py-2.5 text-sm rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>

            <div className="glass-violet rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-violet-950 dark:text-violet-200 mb-1.5">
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
              <label className="block text-xs font-bold text-pink-950 dark:text-pink-200 mb-1.5">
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
            <div className="glass-amber p-3 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-amber-700 dark:text-amber-300" />
              <span>{retryStatus}</span>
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
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-[#FCD34D] hover:bg-amber-400 disabled:opacity-60 text-slate-900 text-sm font-bold shadow-lg shadow-amber-500/20 transition-colors cursor-pointer"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sedang Mencari Tren...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-slate-900" />
                <span>Cari Tren Viral Sekarang</span>
              </>
            )}
          </button>
        </form>

        {/* Saved Analyses History */}
        <div className="glass-panel rounded-3xl p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
            Riset Tersimpan ({analyses.length})
          </h3>
          {analyses.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Belum ada riset tersimpan.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {analyses.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-2xl transition-all flex items-center justify-between gap-2 ${
                    viewingSaved?.id === item.id
                      ? 'glass-amber'
                      : 'glass-input hover:bg-amber-50/80 dark:hover:bg-amber-500/15'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setViewingSaved(item);
                      setDraft(null);
                      setSuccessMsg('');
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {item.curriculum} · {item.subject}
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
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Result Panel with Colored Liquid Glass Columns */}
      <div className="xl:col-span-7">
        {!activeResult ? (
          <div className="glass-amber rounded-3xl p-10 text-center min-h-[420px] flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-[#FCD34D] text-slate-900 shadow-md shadow-amber-500/20 flex items-center justify-center mb-4">
              <Flame className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              Siap Mencari Ide Konten yang Ramai Ditonton?
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 max-w-md">
              Klik <strong>Cari Tren Viral Sekarang</strong> di sebelah kiri untuk melihat topik populer, contoh judul pendek, hingga saran jam upload.
            </p>
          </div>
        ) : (
          <div className="glass-panel rounded-3xl p-6 sm:p-7 space-y-5">
            {/* Header & Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-white/60 dark:border-white/10 pb-4">
              <div>
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-1">
                  {viewingSaved
                    ? `${viewingSaved.curriculum} · ${viewingSaved.subject}`
                    : `${platform} · ${targetAudience}`}
                </p>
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
                    className="glass-amber inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hover:brightness-95 disabled:opacity-60 text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savedCurrentId ? 'Tersimpan' : saving ? 'Menyimpan...' : 'Simpan Hasil'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleGenerateIdeas}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F472B6] hover:bg-pink-500 text-white text-xs font-semibold shadow-md shadow-pink-500/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Lanjut: Buat Ide Video</span>
                </button>
              </div>
            </div>

            {/* Colored Liquid Glass Output Columns */}
            <div className="space-y-4">
              {/* Column 1: Dunia Sosmed Sekarang */}
              <div className="glass-amber rounded-2xl p-5">
                <h4 className="text-sm font-bold text-amber-950 dark:text-amber-200 mb-2">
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
                  <h4 className="text-sm font-bold text-pink-950 dark:text-pink-200 mb-2.5">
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
                <h4 className="text-sm font-bold text-violet-950 dark:text-violet-200 mb-2.5">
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
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-100 hover:bg-cyan-200 dark:bg-cyan-500/20 dark:hover:bg-cyan-500/30 text-cyan-950 dark:text-cyan-200 text-xs font-semibold cursor-pointer"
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
                    <h4 className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                      7. Saran Jam Upload (TikTok · IG · Shorts)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveModule('planner')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#8B5CF6] hover:bg-violet-600 text-white text-xs font-semibold shadow-sm cursor-pointer"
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
          </div>
        )}
      </div>
    </div>
  );
}
