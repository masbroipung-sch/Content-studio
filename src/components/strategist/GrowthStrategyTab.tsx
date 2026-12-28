import React, { useState } from 'react';
import {
  CalendarHeart,
  CalendarPlus,
  Check,
  Compass,
  Clock,
  Layers,
  Loader2,
  Wand2,
} from 'lucide-react';
import type { GrowthPlan7DayItem, GrowthStrategistReport } from '../../types';

interface GrowthStrategyTabProps {
  report: GrowthStrategistReport | null;
  analyzing: boolean;
  onRunAnalysis: () => void;
  onAdd7DayActionToPlanner: (item: GrowthPlan7DayItem) => Promise<void>;
}

export function GrowthStrategyTab({
  report,
  analyzing,
  onRunAnalysis,
  onAdd7DayActionToPlanner,
}: GrowthStrategyTabProps) {
  const [busyIdx, setBusyIdx] = useState<number | null>(null);
  const [doneIdx, setDoneIdx] = useState<Set<number>>(new Set());

  if (!report) {
    return (
      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl mx-auto bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center">
          <Compass className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Growth Strategy Advisor Belum Dibuat
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
            Jalankan analisis AI untuk menyusun prioritas perbaikan, variasi format, serta rencana tindakan 7 hari dan 30 hari berbasis data akun Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer transition-colors"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{analyzing ? 'Menyusun Strategi...' : 'Susun Growth Strategy'}</span>
        </button>
      </div>
    );
  }

  const { growthAdvisor } = report;

  const handlePlan = async (item: GrowthPlan7DayItem, idx: number) => {
    setBusyIdx(idx);
    try {
      await onAdd7DayActionToPlanner(item);
      setDoneIdx((prev) => new Set(prev).add(idx));
    } finally {
      setBusyIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Strategic Direction, Cadence & Format Variations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2]" />
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Arah Strategi Utama
            </h3>
          </div>
          <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
            {growthAdvisor.strategicDirection}
          </p>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2]" />
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Frekuensi &amp; Waktu Publikasi
            </h3>
          </div>
          <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
            {growthAdvisor.postingCadenceAndTiming}
          </p>
        </div>

        <div className="lg:col-span-3 bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2]" />
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Variasi Format Disarankan
            </h3>
          </div>
          <ul className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
            {growthAdvisor.formatVariations.map((fmt, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-[#0F7682] dark:text-[#25A4B2] font-bold">•</span>
                <span>{fmt}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Improvement Priorities */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
          Urutan Prioritas Perbaikan
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {growthAdvisor.improvementPriorities.map((prio, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-1.5"
            >
              <span className="text-[11px] font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums">
                Prioritas #{prio.priorityRank || idx + 1}
              </span>
              <h4 className="text-xs sm:text-[13px] font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                {prio.focusArea}
              </h4>
              <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                {prio.whyItMatters}
              </p>
              <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] pt-1 border-t border-[#D5E6E7] dark:border-[#253740]">
                Sinyal dipantau: {prio.expectedSignal}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 7-Day Action Plan */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <CalendarHeart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Rencana Tindakan 7 Hari
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Langkah taktis jangka pendek yang bisa langsung dikirim ke Content Planner.
            </p>
          </div>
        </div>

        <div className="divide-y divide-[#D5E6E7] dark:divide-[#253740]">
          {growthAdvisor.plan7Days.map((step, idx) => {
            const isSaved = doneIdx.has(idx);
            const isBusy = busyIdx === idx;
            return (
              <div
                key={idx}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                      {step.dayRange}
                    </span>
                    <span className="text-[#587078] dark:text-[#98AEB6]">·</span>
                    <span className="text-[#587078] dark:text-[#98AEB6]">
                      Output: {step.deliverable}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
                    {step.action}
                  </p>
                  <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                    Indikator: {step.successMetric}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusy || isSaved}
                  onClick={() => void handlePlan(step, idx)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#1B282E] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isSaved ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <CalendarPlus className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                  )}
                  <span>{isSaved ? 'Masuk ke Planner' : 'Jadwalkan'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 30-Day Growth Plan */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Rencana Pertumbuhan 30 Hari
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
            Peta eksekusi mingguan untuk membangun konsistensi topik, format, dan retensi audiens.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {growthAdvisor.plan30Days.map((wk, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                  {wk.weekLabel}
                </span>
                <span className="text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                  Target: {wk.targetKpi}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                {wk.focus}
              </p>
              <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                {wk.actionPlan}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
