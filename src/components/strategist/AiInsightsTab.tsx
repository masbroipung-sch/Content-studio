import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  FileText,
  Lightbulb,
  Loader2,
  Plus,
  Share2,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import type { GrowthStrategistReport, NextContentPredictionItem } from '../../types';

interface AiInsightsTabProps {
  report: GrowthStrategistReport | null;
  analyzing: boolean;
  onRunAnalysis: () => void;
  onSendPredictionToPipeline: (
    prediction: NextContentPredictionItem,
    titleIndex: number,
    hookIndex: number,
    target: 'idea' | 'planner' | 'script',
  ) => Promise<void>;
}

export function AiInsightsTab({
  report,
  analyzing,
  onRunAnalysis,
  onSendPredictionToPipeline,
}: AiInsightsTabProps) {
  const [selectedTitleIdx, setSelectedTitleIdx] = useState<Record<number, number>>({});
  const [selectedHookIdx, setSelectedHookIdx] = useState<Record<number, number>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [doneMap, setDoneMap] = useState<Record<string, 'idea' | 'planner' | 'script'>>({});

  if (!report) {
    return (
      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl mx-auto bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            AI Insights &amp; Next Content Predictor Belum Dibuat
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
            Jalankan analisis agar AI membaca performa akun Anda dan merumuskan temuan pola, peluang trafik, serta ide konten berikutnya yang siap diproduksi.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer transition-colors"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{analyzing ? 'Menganalisis Data...' : 'Jalankan Analisis AI'}</span>
        </button>
      </div>
    );
  }

  const { performanceAnalyst, trafficFinder, nextContentPredictor } = report;

  const handleAction = async (
    prediction: NextContentPredictionItem,
    idx: number,
    target: 'idea' | 'planner' | 'script',
  ) => {
    const tIdx = selectedTitleIdx[idx] ?? 0;
    const hIdx = selectedHookIdx[idx] ?? 0;
    const key = `${idx}_${target}`;
    setBusyKey(key);
    try {
      await onSendPredictionToPipeline(prediction, tIdx, hIdx, target);
      setDoneMap((prev) => ({ ...prev, [idx]: target }));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Content Performance Analyst */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Content Performance Analyst
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Analisis performa menyeluruh, perbandingan antarperiode, dan pola tema/format.
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-[13px] text-[#1B2B31] dark:text-[#EAF2F4] leading-relaxed bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] rounded-lg p-3.5">
          {performanceAnalyst.executiveSummary}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Konten Terbaik &amp; Pendorong Performa
            </p>
            <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
              {performanceAnalyst.bestPerformersSummary}
            </p>
          </div>
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Konten Terendah &amp; Titik Lemah
            </p>
            <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
              {performanceAnalyst.lowestPerformersSummary}
            </p>
          </div>
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Perbandingan Antarperiode
            </p>
            <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
              {performanceAnalyst.periodComparison}
            </p>
          </div>
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Engagement &amp; Jangkauan
            </p>
            <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
              {performanceAnalyst.engagementAndReachTakeaway}
            </p>
          </div>
        </div>

        {performanceAnalyst.winningPatterns.length > 0 && (
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Pola Terdeteksi (Tema, Format, Judul &amp; Platform)
            </p>
            <ul className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
              {performanceAnalyst.winningPatterns.map((pattern, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#0F7682] dark:text-[#25A4B2] font-bold">•</span>
                  <span>{pattern}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 2. Traffic Opportunity Finder */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <Share2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Traffic Opportunity Finder
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Peluang peningkatan views, tema jangkauan tinggi, pola share/save, dan distribusi lintas platform.
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-[13px] text-[#1B2B31] dark:text-[#EAF2F4] leading-relaxed">
          {trafficFinder.viewsOpportunitySummary}
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Tema Berpotensi Jangkauan Tinggi
            </p>
            <ul className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
              {trafficFinder.highReachThemes.map((t, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Pola Share &amp; Save
            </p>
            <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
              {trafficFinder.shareSavePatterns}
            </p>
          </div>

          <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Kemungkinan Faktor Penurunan Trafik
            </p>
            <ul className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
              {trafficFinder.trafficDropFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#0F7682] dark:text-[#57C2CE] font-bold">•</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {trafficFinder.crossPlatformOpportunities.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Peluang Distribusi Lintas Platform
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {trafficFinder.crossPlatformOpportunities.map((opp, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                    <span>{opp.fromPlatform}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>{opp.toPlatform}</span>
                  </div>
                  <p className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                    {opp.angle}
                  </p>
                  <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
                    {opp.reason}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. Next Content Predictor + Pipeline Handoff */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Next Content Predictor (Siap Lanjut ke Produksi)
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              {nextContentPredictor.rationaleSummary}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {nextContentPredictor.predictions.map((pred, idx) => {
            const activeTitleIdx = selectedTitleIdx[idx] ?? 0;
            const activeHookIdx = selectedHookIdx[idx] ?? 0;
            const savedTarget = doneMap[idx];

            return (
              <div
                key={idx}
                className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                      {pred.recommendedPlatform} · {pred.format}
                    </span>
                    <span className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
                      Est. {pred.estimatedDuration}
                    </span>
                  </div>

                  <div>
                    <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                      Topik: {pred.mainTopic}
                    </p>
                    <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mt-0.5">
                      {pred.titleOptions[activeTitleIdx] || pred.mainTopic}
                    </p>
                  </div>

                  {/* Title Alternatives */}
                  {pred.titleOptions.length > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                        Pilih Alternatif Judul:
                      </p>
                      <div className="space-y-1">
                        {pred.titleOptions.map((tOpt, tI) => (
                          <button
                            key={tI}
                            type="button"
                            onClick={() =>
                              setSelectedTitleIdx((prev) => ({ ...prev, [idx]: tI }))
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                              activeTitleIdx === tI
                                ? 'bg-white dark:bg-[#162126] border-[#0F7682] dark:border-[#25A4B2] text-[#1B2B31] dark:text-[#EAF2F4] font-medium'
                                : 'border-[#D5E6E7] dark:border-[#253740] text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                            }`}
                          >
                            {tOpt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Hook Alternatives */}
                  {pred.hookOptions.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                        Pilih Alternatif Hook Pembuka:
                      </p>
                      <div className="space-y-1">
                        {pred.hookOptions.map((hOpt, hI) => (
                          <button
                            key={hI}
                            type="button"
                            onClick={() =>
                              setSelectedHookIdx((prev) => ({ ...prev, [idx]: hI }))
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                              activeHookIdx === hI
                                ? 'bg-white dark:bg-[#162126] border-[#0F7682] dark:border-[#25A4B2] text-[#1B2B31] dark:text-[#EAF2F4]'
                                : 'border-[#D5E6E7] dark:border-[#253740] text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                            }`}
                          >
                            "{hOpt}"
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
                    <p>
                      <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                        Alasan Rekomendasi:{' '}
                      </span>
                      {pred.whyPredictedToPerform}
                    </p>
                    <p>
                      <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                        Dasar Data Akun:{' '}
                      </span>
                      {pred.basisEvidence}
                    </p>
                  </div>
                </div>

                {/* Production Workflow Handoff Actions */}
                <div className="pt-3 border-t border-[#D5E6E7] dark:border-[#253740] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleAction(pred, idx, 'idea')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {busyKey === `${idx}_idea` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : savedTarget === 'idea' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                    )}
                    <span>{savedTarget === 'idea' ? 'Tersimpan di Ide' : 'Simpan Ide'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleAction(pred, idx, 'planner')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    {busyKey === `${idx}_planner` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CalendarPlus className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                    )}
                    <span>Jadwalkan</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleAction(pred, idx, 'script')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium disabled:opacity-60 cursor-pointer transition-colors ml-auto"
                  >
                    {busyKey === `${idx}_script` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>Buat Naskah</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
