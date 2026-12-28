import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { getIndonesianDayName } from '../lib/uploadAssistantHelpers';

const INDONESIAN_MONTHS_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

export function formatIndoDisplayDate(iso: string, includeYear = true): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dayName = getIndonesianDayName(parsed);
  const dateNum = parsed.getDate();
  const monthShort = INDONESIAN_MONTHS_SHORT[parsed.getMonth()] || '';
  return includeYear
    ? `${dayName}, ${dateNum} ${monthShort} ${parsed.getFullYear()}`
    : `${dayName}, ${dateNum} ${monthShort}`;
}

export function MonthDatePopupPicker({
  value,
  onChange,
  placeholder = 'Pilih tanggal di kalender',
  allowClear = false,
  clearLabel = 'Otomatis (Fleksibel / Hari Ini)',
  ariaLabel = 'Pilih tanggal',
  className = '',
}: {
  value: string;
  onChange: (nextIso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  const todayIso = useMemo(() => toLocalIso(new Date()), []);
  const initialDate = useMemo(() => parseIsoDate(value) || new Date(), [value]);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (open) {
      const target = parseIsoDate(value) || new Date();
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday = 0, ..., Sunday = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: { iso: string; dayNum: number; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(viewYear, viewMonth, 1 - startOffset + i);
      cells.push({
        iso: toLocalIso(d),
        dayNum: d.getDate(),
        inCurrentMonth: d.getMonth() === viewMonth && d.getFullYear() === viewYear,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayLabel = value ? formatIndoDisplayDate(value, true) : placeholder;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
        className={`glass-input w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium rounded-lg text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#F5FAFA] dark:hover:bg-[#22323A] transition-colors cursor-pointer ${className}`}
      >
        <span className={`truncate ${!value ? 'text-[#587078] dark:text-[#98AEB6]' : ''}`}>
          {displayLabel}
        </span>
        <CalendarDays className="w-4 h-4 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0E1619]/45"
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-lg"
            >
              {/* Header: Month Navigation & Close */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    className="p-2 rounded-xl glass-input text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Bulan sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 px-2 min-w-[132px] text-center">
                    {INDONESIAN_MONTHS_FULL[viewMonth]} {viewYear}
                  </h4>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    className="p-2 rounded-xl glass-input text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Bulan berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-xl glass-input text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Tutup kalender"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_HEADERS.map((day, idx) => (
                  <div
                    key={day}
                    className={`text-[11px] font-bold py-1 ${
                      idx >= 5
                        ? 'text-rose-600 dark:text-rose-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day}
                  </div>
                ))}

                {/* 1-Month Day Grid */}
                {calendarCells.map((cell) => {
                  const isSelected = value === cell.iso;
                  const isToday = todayIso === cell.iso;
                  const isPast = cell.iso < todayIso;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        onChange(cell.iso);
                        setOpen(false);
                      }}
                      className={`h-9 rounded-lg text-xs font-medium font-mono-num flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F7682] dark:bg-[#25A4B2] text-white dark:text-[#14171D] font-semibold'
                          : isToday
                          ? 'bg-[#E6F4F5] dark:bg-[#25A4B2]/15 text-[#3E589A] dark:text-[#AEC1EB] ring-1 ring-[#B4DCE0] dark:ring-[#25A4B2]/35 font-semibold'
                          : !cell.inCurrentMonth
                          ? 'text-[#587078]/50 dark:text-[#98AEB6]/40 hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E]'
                          : isPast
                          ? 'text-[#587078] dark:text-[#98AEB6] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E]'
                          : 'text-[#1B2B31] dark:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E]'
                      }`}
                    >
                      <span>{cell.dayNum}</span>
                      {isToday && !isSelected && (
                        <span className="w-1 h-1 rounded-full bg-[#0F7682] dark:bg-[#25A4B2] absolute bottom-1" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Footer Quick Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/60 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayIso);
                    setOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-xl glass-sky text-xs font-semibold text-sky-900 dark:text-sky-200 hover:brightness-95 cursor-pointer"
                >
                  Pilih Hari Ini
                </button>

                {allowClear && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setOpen(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl glass-input text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{clearLabel}</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
