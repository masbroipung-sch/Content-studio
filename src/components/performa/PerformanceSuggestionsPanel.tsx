import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  Lightbulb,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ApiError, callProtectedApi } from '../../lib/apiClient';
import type { InstagramDashboardPayload } from '../../lib/instagramClient';
import {
  buildLinkedPerformanceSummary,
  loadStoredSocialLogs,
  loadStoredSocialSnapshots,
  type StoredSocialLogItem,
} from '../../lib/socialPerformanceSnapshot';
import type { TikTokDashboardPayload } from '../../lib/tiktokClient';
import type { YouTubeDashboardData } from '../../lib/youtubeClient';
import { IDEA_FORMATS, type IdeaFormat } from '../../types';

export interface MaterialImprovementRecommendation {
  materialTopic: string;
  targetIdeaTitle: string;
  recommendedAction: string;
  performanceReason: string;
  concreteImprovement: string;
  suggestedTitle: string;
  suggestedHook: string;
  suggestedFormat: string;
  suggestedPlatform: string;
}

export interface PerformanceRecommendationsResult {
  overallDiagnosis: string;
  winningSignals: string[];
  gapFindings: string[];
  materialRecommendations: MaterialImprovementRecommendation[];
}

interface PerformanceSuggestionsPanelProps {
  /** Live data when rendered inside PerformaSosmedModule; otherwise falls back to cached snapshots */
  ytData?: YouTubeDashboardData | null;
  igData?: InstagramDashboardPayload | null;
  ttData?: TikTokDashboardPayload | null;
  manualLogs?: StoredSocialLogItem[];
  /** Optional topic from Ide Konten / Research selection */
  focusTopic?: string;
  /** Compact mode for embedding inside BankIdeModule */
  compact?: boolean;
}

function normalizeFormat(raw: string): IdeaFormat {
  const lower = (raw || '').toLowerCase();
  const exact = IDEA_FORMATS.find((f) => f.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('story')) return 'Storytelling';
  if (lower.includes('fakta')) return 'Fakta menarik';
  if (lower.includes('konsep')) return 'Penjelasan konsep';
  if (lower.includes('tips')) return 'Tips pembelajaran';
  if (lower.includes('animasi')) return 'Animasi edukatif';
  if (lower.includes('panjang')) return 'Video edukasi berdurasi panjang';
  return 'Video edukasi singkat';
}

function getAdviceStorageKey(uid: string | undefined) {
  return `educontent_perf_advice_${uid || 'default'}`;
}

function loadSavedAdvice(uid: string | undefined): PerformanceRecommendationsResult | null {
  try {
    const raw = localStorage.getItem(getAdviceStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PerformanceRecommendationsResult;
    if (
      parsed &&
      typeof parsed.overallDiagnosis === 'string' &&
      Array.isArray(parsed.materialRecommendations)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function PerformanceSuggestionsPanel({
  ytData,
  igData,
  ttData,
  manualLogs,
  focusTopic = '',
  compact = false,
}: PerformanceSuggestionsPanelProps) {
  const {
    user,
    analyses,
    ideas,
    saveIdea,
    setSelectedIdeaForScript,
    setActiveModule,
  } = useWorkspace();

  const [topicInput, setTopicInput] = useState(focusTopic);
  const [advice, setAdvice] = useState<PerformanceRecommendationsResult | null>(() =>
    loadSavedAdvice(user?.uid),
  );
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [savedIndices, setSavedIndices] = useState<Set<number>>(new Set());
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(!compact);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (focusTopic.trim()) {
      setTopicInput(focusTopic.trim());
    }
  }, [focusTopic]);

  useEffect(() => {
    setAdvice(loadSavedAdvice(user?.uid));
  }, [user?.uid]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const performanceSummary = useMemo(() => {
    const cached = loadStoredSocialSnapshots(user?.uid);
    const logs = manualLogs ?? loadStoredSocialLogs(user?.uid);
    return buildLinkedPerformanceSummary({
      ytData: ytData !== undefined ? ytData : cached.youtube,
      igData: igData !== undefined ? igData : cached.instagram,
      ttData: ttData !== undefined ? ttData : cached.tiktok,
      manualLogs: logs,
    });
  }, [user?.uid, ytData, igData, ttData, manualLogs]);

  const materialTopics = useMemo(() => {
    const set = new Set<string>();
    if (topicInput.trim()) set.add(topicInput.trim());
    for (const a of analyses) {
      if (a.topic?.trim()) set.add(a.topic.trim());
      if (a.title?.trim() && set.size < 8) set.add(a.title.trim());
    }
    for (const i of ideas) {
      if (i.mainTopic?.trim() && set.size < 10) set.add(i.mainTopic.trim());
    }
    return Array.from(set).slice(0, 8);
  }, [topicInput, analyses, ideas]);

  const handleAnalyze = async () => {
    if (loading) return;
    if (!performanceSummary.hasAnyData && materialTopics.length === 0 && ideas.length === 0) {
      setErrorMsg('Hubungkan akun sosmed atau pilih materi/topik terlebih dahulu.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setErrorMsg('');
    setStatusMsg('Membaca performa akun tertaut & memetakan saran materi...');
    setSavedIndices(new Set());
    if (compact) setExpanded(true);

    try {
      const res = await callProtectedApi<{ recommendations: PerformanceRecommendationsResult }>(
        '/api/ai/performance-recommendations',
        {
          performanceSummary,
          focusTopic: topicInput.trim(),
          materialTopics,
          existingIdeas: ideas.slice(0, 12).map((i) => ({
            title: i.title,
            mainTopic: i.mainTopic,
            format: i.format,
            hook: i.hook,
            status: i.status,
          })),
        },
        {
          onStatus: (msg) => setStatusMsg(msg),
          signal: controller.signal,
        },
      );

      setAdvice(res.recommendations);
      try {
        localStorage.setItem(getAdviceStorageKey(user?.uid), JSON.stringify(res.recommendations));
      } catch {
        // Ignore storage quota errors
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun saran peningkatan. Silakan coba lagi.',
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoading(false);
      setStatusMsg('');
    }
  };

  const handleSaveAsIdea = async (
    rec: MaterialImprovementRecommendation,
    idx: number,
    openScriptAfter = false,
  ) => {
    if (savingIdx !== null) return;
    setSavingIdx(idx);
    setErrorMsg('');
    try {
      const saved = await saveIdea({
        analysisId: analyses[0]?.id || '',
        title: rec.suggestedTitle || rec.targetIdeaTitle || rec.materialTopic,
        mainTopic: rec.materialTopic || topicInput.trim() || 'Materi Edukasi',
        targetAudience: 'Siswa SD & Orang Tua Indonesia',
        hook: rec.suggestedHook,
        angle: `[Peningkatan: ${rec.recommendedAction} · ${rec.suggestedPlatform}] ${rec.concreteImprovement}`,
        summary: `${rec.concreteImprovement} (Berdasarkan performa akun tertaut: ${rec.performanceReason})`,
        keyMessage: rec.materialTopic,
        format: normalizeFormat(rec.suggestedFormat),
        estimatedDuration: rec.suggestedFormat.includes('panjang') ? '3–5 menit' : '30–45 detik',
        visualSuggestions: `Optimalkan untuk ${rec.suggestedPlatform}: visual pembuka cepat di 3 detik awal sesuai hook.`,
        whyWorthCreating: rec.performanceReason,
        status: openScriptAfter ? 'in_production' : 'draft',
      });
      setSavedIndices((prev) => new Set(prev).add(idx));
      if (openScriptAfter) {
        setSelectedIdeaForScript(saved);
        setActiveModule('naskah');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan saran menjadi ide.');
    } finally {
      setSavingIdx(null);
    }
  };

  const connectedNames = performanceSummary.connectedAccounts.map((a) => `${a.platform} (${a.accountName})`);

  return (
    <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="text-sm sm:text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Saran Peningkatan Konten &amp; Ide
              </h3>
              <span className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                ·{' '}
                {performanceSummary.hasAnyData
                  ? connectedNames.length > 0
                    ? `${connectedNames.length} akun tertaut terbaca`
                    : 'Catatan performa terbaca'
                  : 'Belum ada akun tertaut'}
              </span>
            </div>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5">
              {connectedNames.length > 0
                ? `Mengkaitkan performa ${connectedNames.join(', ')} dengan materi & ide konten Anda.`
                : 'Hubungkan akun YouTube, Instagram, atau TikTok agar saran peningkatan mengacu ke performa nyata akun Anda.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!performanceSummary.hasAnyData && compact && (
            <button
              type="button"
              onClick={() => setActiveModule('performa')}
              className="glass-input inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Link2 className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
              <span>Hubungkan Akun</span>
            </button>
          )}
          {compact && advice && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="glass-input px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {expanded ? 'Ringkas' : `Lihat ${advice.materialRecommendations.length} Saran`}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleAnalyze()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Menganalisa...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>{advice ? 'Perbarui Saran' : 'Analisa Saran Peningkatan'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Topic focus bar */}
      <div className="glass-sky rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <label className="text-[11px] font-bold text-sky-950 dark:text-sky-200 whitespace-nowrap shrink-0">
          Fokus Materi / Topik:
        </label>
        <input
          type="text"
          value={topicInput}
          onChange={(e) => setTopicInput(e.target.value)}
          placeholder="Contoh: Daily English - Ways to Say Thank You, atau Pecahan Sederhana"
          className="glass-input flex-1 px-3 py-1.5 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F7682]/35"
        />
        {materialTopics.length > 0 && !topicInput.trim() && (
          <button
            type="button"
            onClick={() => setTopicInput(materialTopics[0])}
            className="px-2.5 py-1.5 rounded-xl glass-input text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            Pakai: {materialTopics[0].slice(0, 28)}
          </button>
        )}
      </div>

      {loading && statusMsg && (
        <div className="glass-sky rounded-2xl p-3 text-xs text-[#0B5C66] dark:text-[#9BE2E8] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span className="truncate">{statusMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="px-2.5 py-1 rounded-lg bg-[#0F7682]/10 hover:bg-[#0F7682]/20 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Batalkan
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="glass-rose rounded-2xl p-3.5 text-xs text-rose-900 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleAnalyze()}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {advice && expanded && (
        <div className="space-y-4 pt-1">
          {/* Account Diagnosis Summary */}
          <div className="glass-indigo rounded-2xl p-4 space-y-3">
            <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
              {advice.overallDiagnosis}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {advice.winningSignals.length > 0 && (
                <div className="glass-emerald rounded-xl p-3 space-y-1.5">
                  <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                    Pola yang Sudah Kuat di Akun Anda
                  </p>
                  <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200">
                    {advice.winningSignals.map((sig, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-emerald-600 dark:text-emerald-300 font-bold">•</span>
                        <span>{sig}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {advice.gapFindings.length > 0 && (
                <div className="glass-sky rounded-xl p-3 space-y-1.5">
                  <p className="text-[11px] font-bold text-[#0B5C66] dark:text-[#7CD8E1]">
                    Celah yang Perlu Ditingkatkan
                  </p>
                  <ul className="space-y-1 text-xs text-slate-800 dark:text-slate-200">
                    {advice.gapFindings.map((gap, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-[#0F7682] dark:text-[#57C2CE] font-bold">•</span>
                        <span>{gap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Actionable Material + Performance Improvements */}
          {advice.materialRecommendations.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {advice.materialRecommendations.map((rec, idx) => {
                const isSaved = savedIndices.has(idx);
                const isBusy = savingIdx === idx;
                return (
                  <div
                    key={idx}
                    className="glass-input rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                          {rec.recommendedAction}
                        </span>
                        <span className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                          {rec.suggestedPlatform} · {rec.suggestedFormat}
                        </span>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                          Materi: {rec.materialTopic}
                        </p>
                        <h4 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mt-0.5">
                          {rec.suggestedTitle}
                        </h4>
                        {rec.targetIdeaTitle && (
                          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                            Target: {rec.targetIdeaTitle}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 text-xs text-[#1B2B31] dark:text-[#EAF2F4] leading-relaxed">
                        <p>
                          <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                            Kaitan Performa Akun:{' '}
                          </span>
                          <span className="text-[#587078] dark:text-[#98AEB6]">{rec.performanceReason}</span>
                        </p>
                        <p>
                          <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                            Saran Peningkatan:{' '}
                          </span>
                          <span className="text-[#587078] dark:text-[#98AEB6]">{rec.concreteImprovement}</span>
                        </p>
                        <div className="bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] rounded-lg px-3 py-2.5">
                          <span className="block text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                            Contoh hook pembuka 3 detik
                          </span>
                          <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] mt-0.5">
                            "{rec.suggestedHook}"
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#D5E6E7] dark:border-[#253740] flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaved || isBusy}
                        onClick={() => void handleSaveAsIdea(rec, idx, false)}
                        className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Tersimpan di Bank Ide</span>
                          </>
                        ) : isBusy ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                            <span>Simpan Jadi Ide</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveAsIdea(rec, idx, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Tulis Naskah</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!advice && !loading && !compact && (
        <div className="glass-sky rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <Lightbulb className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
            <span>
              Klik <strong>Analisa Saran Peningkatan</strong> untuk membandingkan data performa akun tertaut dengan materi dan ide konten Anda.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
