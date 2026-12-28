import React, { useEffect, useState } from 'react';
import { CalendarClock, Loader2, RefreshCw, X } from 'lucide-react';
import { ContentStatusLabel } from './ContentStatusLabel';
import { MonthDatePopupPicker } from './MonthDatePopupPicker';
import {
  formatPlannerDateLabel,
  getPlannerStatusMeta,
  isFixedScheduleDate,
  plannerStatusToTone,
} from '../lib/uploadAssistantHelpers';
import type { PlannerItem, PlannerStatus } from '../types';

export interface DuplicateScheduleRequest {
  existingMatches: PlannerItem[];
  proposed: {
    ideaId: string;
    analysisId: string;
    title: string;
    format: string;
    scheduledDate: string;
    deadlineDate: string;
    weekLabel: string;
    monthKey: string;
    status: PlannerStatus;
    notes: string;
  };
  onResolve: (
    decision:
      | { action: 'update'; targetId: string; scheduledDate: string }
      | { action: 'cancel' },
  ) => Promise<void> | void;
}

export function DuplicateScheduleModal({
  request,
}: {
  request: DuplicateScheduleRequest | null;
}) {
  const [nextDate, setNextDate] = useState('');
  const [selectedExistingId, setSelectedExistingId] = useState('');
  const [submitting, setSubmitting] = useState<'update' | null>(null);

  useEffect(() => {
    if (!request) return;
    setNextDate(
      isFixedScheduleDate(request.proposed.scheduledDate)
        ? request.proposed.scheduledDate
        : new Date().toISOString().slice(0, 10),
    );
    setSelectedExistingId(request.existingMatches[0]?.id || '');
    setSubmitting(null);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        void request.onResolve({ action: 'cancel' });
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [request, submitting]);

  if (!request) return null;

  const primaryMatch =
    request.existingMatches.find((m) => m.id === selectedExistingId) ||
    request.existingMatches[0];
  const extraCount = Math.max(0, request.existingMatches.length - 1);
  const dateChanged = Boolean(primaryMatch && primaryMatch.scheduledDate !== nextDate);

  const handleAction = async (action: 'update' | 'cancel') => {
    if (submitting) return;
    if (action === 'cancel') {
      await request.onResolve({ action: 'cancel' });
      return;
    }
    setSubmitting('update');
    try {
      if (primaryMatch) {
        await request.onResolve({
          action: 'update',
          targetId: primaryMatch.id,
          scheduledDate: nextDate || request.proposed.scheduledDate,
        });
      } else {
        await request.onResolve({ action: 'cancel' });
      }
    } finally {
      setSubmitting(null);
    }
  };

  const existingMeta = primaryMatch ? getPlannerStatusMeta(primaryMatch.status) : null;

  return (
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-[#0E1619]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duplicate-schedule-title"
      onClick={() => {
        if (!submitting) void handleAction('cancel');
      }}
    >
      <div
        className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E6F4F5] dark:bg-[#25A4B2]/15 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="duplicate-schedule-title"
                className="text-sm sm:text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]"
              >
                Ide / Judul Sudah Ada di Jadwal
              </h3>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6] mt-0.5 leading-relaxed">
                Satu ide hanya boleh memiliki 1 jadwal agar tidak ganda. Perbarui tanggal pada jadwal yang sudah ada ini atau batalkan.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => void handleAction('cancel')}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Existing Schedule Preview */}
        {primaryMatch && existingMeta && (
          <div className="glass-sky rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-sky-900 dark:text-sky-200">
                Jadwal yang Sudah Ada
                {extraCount > 0 ? ` (+${extraCount} jadwal lain)` : ''}
              </span>
              <ContentStatusLabel
                label={existingMeta.label}
                tone={plannerStatusToTone(primaryMatch.status)}
              />
            </div>

            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
              {primaryMatch.title}
            </p>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
              <span>
                Tanggal:{' '}
                <strong className="font-mono-num">
                  {formatPlannerDateLabel(primaryMatch.scheduledDate)}
                </strong>
              </span>
              <span>·</span>
              <span>{primaryMatch.format}</span>
            </div>

            {primaryMatch.notes && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                {primaryMatch.notes}
              </p>
            )}

            {request.existingMatches.length > 1 && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {request.existingMatches.map((match) => (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => setSelectedExistingId(match.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium font-mono-num cursor-pointer transition-colors ${
                      match.id === primaryMatch.id
                        ? 'bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#14171D]'
                        : 'glass-input text-[#1B2B31] dark:text-[#EAF2F4]'
                    }`}
                  >
                    {formatPlannerDateLabel(match.scheduledDate, 'Tanpa tgl')}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* New Proposed Date Picker */}
        <div className="glass-panel rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4]">
              Tanggal Jadwal Baru
            </label>
            <span className="text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2]">
              {dateChanged ? 'Tanggal berubah' : 'Tanggal sama'}
            </span>
          </div>
          <MonthDatePopupPicker
            value={nextDate}
            onChange={setNextDate}
            ariaLabel="Tanggal Jadwal Baru"
            className="py-2 text-xs"
          />
          {dateChanged && primaryMatch && (
            <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] font-mono-num">
              {formatPlannerDateLabel(primaryMatch.scheduledDate)} →{' '}
              <strong className="text-[#1B2B31] dark:text-[#EAF2F4]">{nextDate}</strong>
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => void handleAction('update')}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer transition-colors"
          >
            {submitting === 'update' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>
              {dateChanged
                ? 'Perbarui Tanggal ke Jadwal Ini'
                : 'Gunakan & Gabungkan ke Jadwal Ini'}
            </span>
          </button>

          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={() => void handleAction('cancel')}
            className="w-full glass-input min-h-[40px] inline-flex items-center justify-center py-2 px-3 rounded-lg text-xs font-medium text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] disabled:opacity-60 cursor-pointer transition-colors"
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}
