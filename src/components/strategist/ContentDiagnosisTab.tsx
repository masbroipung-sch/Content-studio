import React, { useState } from 'react';
import { FileText, Loader2, Stethoscope, Wand2 } from 'lucide-react';
import type { ContentDoctorAuditItem, GrowthStrategistReport } from '../../types';

interface ContentDiagnosisTabProps {
  report: GrowthStrategistReport | null;
  analyzing: boolean;
  onRunAnalysis: () => void;
  onCreateRevisionScript: (audit: ContentDoctorAuditItem) => Promise<void>;
}

export function ContentDiagnosisTab({
  report,
  analyzing,
  onRunAnalysis,
  onCreateRevisionScript,
}: ContentDiagnosisTabProps) {
  const [busyIdx, setBusyIdx] = useState<number | null>(null);

  if (!report) {
    return (
      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl mx-auto bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center">
          <Stethoscope className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Content Doctor Belum Dijalankan
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
            Jalankan analisis AI untuk mengevaluasi kekuatan judul &amp; hook, struktur narasi, durasi/tempo (jika tersedia), serta CTA dan relevansi visual tiap konten.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer transition-colors"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{analyzing ? 'Menganalisis...' : 'Jalankan Diagnosis Konten'}</span>
        </button>
      </div>
    );
  }

  const { contentDoctor } = report;

  const handleRevise = async (audit: ContentDoctorAuditItem, idx: number) => {
    setBusyIdx(idx);
    try {
      await onCreateRevisionScript(audit);
    } finally {
      setBusyIdx(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Global 3-Pillar Diagnosis */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Diagnosis Judul &amp; Hook
          </h3>
          <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
            {contentDoctor.overallHookDiagnosis}
          </p>
        </div>

        <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Struktur Narasi, Durasi &amp; Tempo
          </h3>
          <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
            {contentDoctor.narrativeAndPacingDiagnosis}
          </p>
        </div>

        <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-4 space-y-2">
          <h3 className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Evaluasi CTA &amp; Relevansi Visual
          </h3>
          <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
            {contentDoctor.ctaAndVisualDiagnosis}
          </p>
        </div>
      </div>

      {/* Per-Content Audits */}
      <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Bedah Konten Spesifik &amp; Saran Perbaikan
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Audit langsung pada konten yang memiliki celah performa atau peluang perbaikan storytelling.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {contentDoctor.contentAudits.map((audit, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-[#0F7682] dark:text-[#25A4B2]">
                      {audit.platform}
                    </span>
                    <span className="text-[#587078] dark:text-[#98AEB6]">·</span>
                    <span
                      className={`font-semibold ${
                        audit.priority === 'Tinggi'
                          ? 'text-rose-600 dark:text-rose-400'
                          : audit.priority === 'Sedang'
                            ? 'text-[#0F7682] dark:text-[#57C2CE]'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      Prioritas {audit.priority}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] mt-0.5">
                    {audit.contentTitle}
                  </h4>
                </div>

                <button
                  type="button"
                  disabled={busyIdx !== null}
                  onClick={() => void handleRevise(audit, idx)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium disabled:opacity-60 cursor-pointer transition-colors shrink-0"
                >
                  {busyIdx === idx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Buat Versi Perbaikan</span>
                </button>
              </div>

              <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6]">
                <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                  Temuan Diagnosis:{' '}
                </span>
                {audit.diagnosticIssue}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1">
                  <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    Perbaikan Judul &amp; Hook
                  </p>
                  <p className="text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                    {audit.hookFix}
                  </p>
                </div>
                <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1">
                  <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    Storytelling, Durasi &amp; Tempo
                  </p>
                  <p className="text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                    {audit.narrativeAndDurationFix}
                  </p>
                </div>
                <div className="rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] p-3 space-y-1">
                  <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                    CTA &amp; Visual Pembuka
                  </p>
                  <p className="text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                    {audit.ctaAndVisualFix}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
