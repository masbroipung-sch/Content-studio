import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CheckCircle2, ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
  badgeText?: string;
  badgeClass?: string;
  dotClass?: string;
  isDarkBadge?: boolean;
  disabled?: boolean;
}

export function GlassSelect({
  value,
  onChange,
  options,
  placeholder = 'Pilih opsi...',
  className = '',
  menuMinWidth,
  ariaLabel,
  disabled = false,
  variant = 'input',
}: {
  value: string;
  onChange: (value: string) => void;
  options: (GlassSelectOption | string)[];
  placeholder?: string;
  className?: string;
  menuMinWidth?: number;
  ariaLabel?: string;
  disabled?: boolean;
  variant?: 'input' | 'badge';
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUpward: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const normalized: GlassSelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );
  const selectedOption = normalized.find((o) => o.value === value);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 230 && rect.top > 240;
    const minWidth = Math.min(
      window.innerWidth - 24,
      Math.max(rect.width, menuMinWidth || 220),
    );
    const measuredWidth = menuRef.current
      ? Math.min(window.innerWidth - 24, Math.max(minWidth, menuRef.current.offsetWidth))
      : minWidth;
    const maxLeft = Math.max(12, window.innerWidth - measuredWidth - 12);
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(12, rect.left), maxLeft),
      minWidth,
      openUpward,
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open]);

  const hasCoords = Boolean(coords);
  useLayoutEffect(() => {
    if (!open || !hasCoords || !menuRef.current) return;
    const menuRect = menuRef.current.getBoundingClientRect();
    const maxRight = window.innerWidth - 12;
    if (menuRect.right > maxRight) {
      const nextLeft = Math.max(12, maxRight - menuRect.width);
      setCoords((prev) =>
        prev && Math.abs(prev.left - nextLeft) > 1 ? { ...prev, left: nextLeft } : prev,
      );
    }
  }, [open, hasCoords, normalized.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (e.target && menuRef.current?.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  const isBadgeVariant = variant === 'badge' && Boolean(selectedOption?.badgeClass);
  const isDarkBadge = Boolean(isBadgeVariant && selectedOption?.isDarkBadge);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`${
          isBadgeVariant
            ? `${selectedOption?.badgeClass || ''} transition-colors duration-150`
            : 'glass-input hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors duration-150'
        } flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-sky-300/65 ${className}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1">
          {isDarkBadge ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
          ) : (
            selectedOption?.dotClass && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${selectedOption.dotClass}`}
                aria-hidden="true"
              />
            )
          )}
          <span
            className={`${
              isBadgeVariant
                ? isDarkBadge
                  ? 'truncate text-white font-bold'
                  : 'truncate text-current font-bold'
                : selectedOption
                ? 'whitespace-normal break-words leading-snug text-slate-900 dark:text-slate-100'
                : 'truncate text-slate-500 dark:text-slate-400'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            open
              ? isDarkBadge
                ? 'rotate-180 text-white'
                : 'rotate-180 text-sky-600 dark:text-sky-400'
              : isDarkBadge
              ? 'text-white/90'
              : isBadgeVariant
              ? 'text-current opacity-75'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : coords.top,
              bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              minWidth: coords.minWidth,
              width: 'max-content',
              maxWidth: 'calc(100vw - 24px)',
            }}
            className="glass-menu animate-panel-enter rounded-[20px] p-1.5 z-[120] max-h-64 overflow-y-auto overflow-x-auto"
          >
            <div className="space-y-0.5 min-w-max">
              {normalized.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    disabled={opt.disabled}
                    aria-selected={isSelected}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`group w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[14px] text-left text-xs whitespace-nowrap focus-visible:outline-none ${
                      opt.disabled
                        ? 'border border-transparent opacity-50 cursor-not-allowed text-slate-400 dark:text-slate-500 font-medium'
                        : isSelected
                        ? 'glass-option-active text-sky-950 dark:text-sky-100 font-bold cursor-pointer'
                        : 'glass-option text-slate-800 dark:text-slate-200 font-medium cursor-pointer hover:text-sky-950 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 shrink-0">
                      {opt.dotClass && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 transition-transform duration-150 ${
                            opt.disabled ? '' : 'group-hover:scale-125'
                          } ${opt.dotClass}`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="whitespace-nowrap leading-snug">
                        {opt.label}
                      </span>
                    </span>
                    {(opt.badgeText || isSelected) && (
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.badgeText && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap transition-all duration-150 ${
                              opt.disabled ? '' : 'group-hover:brightness-105'
                            } ${
                              opt.badgeClass ||
                              (opt.disabled
                                ? 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300')
                            }`}
                          >
                            {opt.badgeText}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function GlassCombobox({
  value,
  onChange,
  options,
  placeholder = 'Ketik atau pilih...',
  className = '',
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const updatePosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 230 && rect.top > 240;
    const minWidth = Math.min(window.innerWidth - 24, Math.max(rect.width, 160));
    const measuredWidth = menuRef.current
      ? Math.min(window.innerWidth - 24, Math.max(minWidth, menuRef.current.offsetWidth))
      : minWidth;
    const maxLeft = Math.max(12, window.innerWidth - measuredWidth - 12);
    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(12, rect.left), maxLeft),
      minWidth,
      openUpward,
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open]);

  const hasCoords = Boolean(coords);
  useLayoutEffect(() => {
    if (!open || !hasCoords || !menuRef.current) return;
    const menuRect = menuRef.current.getBoundingClientRect();
    const maxRight = window.innerWidth - 12;
    if (menuRect.right > maxRight) {
      const nextLeft = Math.max(12, maxRight - menuRect.width);
      setCoords((prev) =>
        prev && Math.abs(prev.left - nextLeft) > 1 ? { ...prev, left: nextLeft } : prev,
      );
    }
  }, [open, hasCoords, options.length]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleScrollOrResize = (e: Event) => {
      if (e.target && menuRef.current?.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open]);

  return (
    <>
      <div ref={containerRef} className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          className={`glass-input w-full pl-3.5 pr-9 py-2 text-sm rounded-2xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-300/65 ${className}`}
        />
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={ariaLabel ? `Daftar pilihan ${ariaLabel}` : 'Daftar pilihan'}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${
              open ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
            }`}
          />
        </button>
      </div>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.openUpward ? undefined : coords.top,
              bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
              left: coords.left,
              minWidth: coords.minWidth,
              width: 'max-content',
              maxWidth: 'calc(100vw - 24px)',
            }}
            className="glass-menu animate-panel-enter rounded-[20px] p-1.5 z-[120] max-h-60 overflow-y-auto overflow-x-auto"
          >
            <div className="space-y-0.5 min-w-max">
              {options.map((opt) => {
                const isSelected = opt.toLowerCase() === value.trim().toLowerCase();
                return (
                  <button
                    key={opt}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[14px] text-left text-xs whitespace-nowrap cursor-pointer focus-visible:outline-none ${
                      isSelected
                        ? 'glass-option-active text-sky-950 dark:text-sky-100 font-bold'
                        : 'glass-option text-slate-800 dark:text-slate-200 font-medium hover:text-sky-950 dark:hover:text-white'
                    }`}
                  >
                    <span className="whitespace-nowrap leading-snug">{opt}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
