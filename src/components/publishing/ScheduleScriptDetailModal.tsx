import React, { useEffect } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageCircleHeart,
  Mic,
  X,
} from 'lucide-react';
import { formatPlannerDateLabel } from '../../lib/uploadAssistantHelpers';
import type { ScriptProject } from '../../types';

export interface ScheduleScriptDetailModalProps {
  title: string;
  subtitle?: string;
  statusLabel: string;
  scheduledDate?: string;
  weekLabel?: string;
  notes?: string;
  linkedScript: ScriptProject | null;
  hasAudio?: boolean;
  canMarkPublished?: boolean;
  markingPublished?: boolean;
  onClose: () => void;
  onOpenScript: (script: ScriptProject) => void;
  onCreateCaption?: () => void;
  onMarkPublished?: () => void;
}

export function ScheduleScriptDetailModal({
  title,
  subtitle,
  statusLabel,
  scheduledDate,
  weekLabel,
  notes,
  linkedScript,
  hasAudio = false,
  canMarkPublished = false,
  markingPublished = false,
  onClose,
  onOpenScript,
  onCreateCaption,
  onMarkPublished,
}: ScheduleScriptDetailModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const narrationPreview = (linkedScript?.narrationText || '').trim();
  const wordCount = narrationPreview
    ? narrationPreview.split(/\s+/).filter(Boolean).length
    : 0;
  const snippet =
    narrationPreview.length > 340
      ? `${narrationPreview.slice(0, 340).trimEnd()}...`
      : narrationPreview;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Detail jadwal ${title}`}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#D5E6E7] dark:border-[#253740] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold text-[#0F7682] dark:text-[#25A4B2]">
              Detail Jadwal &amp; Tracking Naskah
            </p>
            <h3 className="text-base font-bold text-[#1B2B31] dark:text-[#EAF2F4] leading-snug">
              {title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#587078] dark:text-[#98AEB6]">
              {scheduledDate && (
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <CalendarDays className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                  {formatPlannerDateLabel(scheduledDate, 'Belum ada tanggal')}
                  {weekLabel && weekLabel !== 'Belum Ditanggali' ? ` · ${weekLabel}` : ''}
                </span>
              )}
              {subtitle && (
                <>
                  {scheduledDate && <span>·</span>}
                  <span>{subtitle}</span>
                </>
              )}
              <span>·</span>
              <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                {statusLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#587078] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] cursor-pointer shrink-0"
            aria-label="Tutup detail jadwal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[68vh] overflow-y-auto">
          {notes && notes.trim().length > 0 && (
            <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-[#587078] dark:text-[#98AEB6] mb-0.5">
                Catatan Jadwal
              </p>
              <p className="text-xs text-[#1B2B31] dark:text-[#EAF2F4] whitespace-pre-line">
                {notes}
              </p>
            </div>
          )}

          {/* Script Tracking Section */}
          <div className="rounded-2xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
                <span className="text-xs font-bold text-[#1B2B31] dark:text-[#EAF2F4]">
                  {linkedScript ? 'Naskah Terhubung' : 'Naskah Belum Tersedia'}
                </span>
              </div>
              {linkedScript && (
                <div className="flex items-center gap-2 text-[11px] text-[#587078] dark:text-[#98AEB6] font-medium">
                  <span>v{linkedScript.latestVersionNumber || 1}</span>
                  {wordCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="font-mono-num">{wordCount} kata</span>
                    </>
                  )}
                  {hasAudio && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <Mic className="w-3 h-3" />
                        Suara AI
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {linkedScript ? (
              <>
                <p className="text-xs font-semibold text-[#0B5C66] dark:text-[#7CD8E1]">
                  {linkedScript.title}
                </p>
                {snippet ? (
                  <p className="text-xs text-[#3F535B] dark:text-[#C0D2D8] leading-relaxed whitespace-pre-line bg-white/80 dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-3">
                    {snippet}
                  </p>
                ) : (
                  <p className="text-xs text-[#587078] dark:text-[#98AEB6] italic">
                    Naskah sudah dibuat namun isi narasi belum terisi.
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-[#587078] dark:text-[#98AEB6] leading-relaxed">
                Belum ada naskah yang terhubung dengan jadwal ini. Susun naskah di menu Studio Naskah agar status produksi bisa dilacak otomatis.
              </p>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E]/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canMarkPublished && onMarkPublished && (
              <button
                type="button"
                disabled={markingPublished}
                onClick={onMarkPublished}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9E3D7] dark:border-emerald-500/30 bg-[#F1F8F5] dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Sudah Tayang</span>
              </button>
            )}
            {onCreateCaption && (
              <button
                type="button"
                onClick={onCreateCaption}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] hover:border-[#0F7682] text-[#1B2B31] dark:text-[#EAF2F4] text-xs font-semibold cursor-pointer"
              >
                <MessageCircleHeart className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                <span>Buat Caption</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#587078] dark:text-[#98AEB6] hover:bg-white/80 dark:hover:bg-[#162126] cursor-pointer"
            >
              Tutup
            </button>
            {linkedScript && (
              <button
                type="button"
                onClick={() => {
                  onOpenScript(linkedScript);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-semibold cursor-pointer transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Buka Naskah</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
