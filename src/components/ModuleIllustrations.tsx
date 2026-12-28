import React from 'react';

/**
 * Minimal Editorial Geometric Line Illustrations
 * Single unified system: 1.4px outline stroke, rounded caps/joins,
 * neutral slate linework with subtle single-hue accent (#0F7682 / dark #25A4B2).
 * Zero drop shadows, zero cartoon clutter.
 */

const STROKE_BASE = 'stroke-[#587078] dark:stroke-[#98AEB6]';
const STROKE_ACCENT = 'stroke-[#0F7682] dark:stroke-[#3CC0CE]';
const FILL_ACCENT_SOFT = 'fill-[#E3F3F4] dark:fill-[#25A4B2]/18';
const FILL_SURFACE = 'fill-white dark:fill-[#18242A]';

export function DashboardEditorialMotif({ className = 'w-28 h-20' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 96"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      {/* Subtle architectural grid lines */}
      <line x1="12" y1="82" x2="128" y2="82" className={STROKE_BASE} strokeOpacity="0.35" strokeWidth="1" />
      <line x1="12" y1="54" x2="128" y2="54" className={STROKE_BASE} strokeOpacity="0.2" strokeWidth="1" strokeDasharray="3 3" />
      <line x1="12" y1="26" x2="128" y2="26" className={STROKE_BASE} strokeOpacity="0.15" strokeWidth="1" strokeDasharray="3 3" />

      {/* Geometric editorial cards / blocks */}
      <rect x="20" y="42" width="22" height="40" rx="3" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.3" />
      <rect x="50" y="28" width="22" height="54" rx="3" className={`${FILL_ACCENT_SOFT} ${STROKE_ACCENT}`} strokeWidth="1.3" />
      <rect x="80" y="50" width="22" height="32" rx="3" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.3" />

      {/* Minimal ascending rhythm line */}
      <path
        d="M31 36 L61 20 L91 40 L118 16"
        className={STROKE_ACCENT}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="31" cy="36" r="2.6" className={`${FILL_SURFACE} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <circle cx="61" cy="20" r="2.6" className={`${FILL_SURFACE} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <circle cx="91" cy="40" r="2.6" className={`${FILL_SURFACE} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <circle cx="118" cy="16" r="3.2" className="fill-[#0F7682] dark:fill-[#3CC0CE]" />
    </svg>
  );
}

export function LampIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <circle cx="40" cy="32" r="20" className={`${FILL_ACCENT_SOFT}`} />
      <path
        d="M28 32c0-6.627 5.373-12 12-12s12 5.373 12 12c0 4.55-2.535 8.51-6.272 10.548-.445.243-.728.71-.728 1.216V48H35v-4.236c0-.506-.283-.973-.728-1.216C30.535 40.51 28 36.55 28 32Z"
        className={`${FILL_SURFACE} ${STROKE_ACCENT}`}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="35" y1="53" x2="45" y2="53" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="37" y1="58" x2="43" y2="58" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="40" y1="10" x2="40" y2="14" className={STROKE_ACCENT} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="18" y1="32" x2="22" y2="32" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="58" y1="32" x2="62" y2="32" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function PresentationIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <rect x="14" y="18" width="52" height="36" rx="4" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.4" />
      <circle cx="30" cy="36" r="8" className={`${FILL_ACCENT_SOFT} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <path d="M30 28 A8 8 0 0 1 38 36" className={STROKE_ACCENT} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="45" y1="31" x2="58" y2="31" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="45" y1="37" x2="54" y2="37" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="45" y1="43" x2="57" y2="43" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="40" y1="54" x2="40" y2="63" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="28" y1="63" x2="52" y2="63" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function BrainWireframeIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <polygon
        points="40,14 63,27 63,53 40,66 17,53 17,27"
        className={`${FILL_ACCENT_SOFT} ${STROKE_BASE}`}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <line x1="40" y1="14" x2="40" y2="66" className={STROKE_BASE} strokeWidth="1" strokeOpacity="0.4" />
      <line x1="17" y1="27" x2="63" y2="53" className={STROKE_BASE} strokeWidth="1" strokeOpacity="0.4" />
      <line x1="63" y1="27" x2="17" y2="53" className={STROKE_BASE} strokeWidth="1" strokeOpacity="0.4" />
      <circle cx="40" cy="40" r="8" className={`${FILL_SURFACE} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <circle cx="40" cy="14" r="2.2" className="fill-[#0F7682] dark:fill-[#3CC0CE]" />
      <circle cx="63" cy="53" r="2.2" className="fill-[#0F7682] dark:fill-[#3CC0CE]" />
      <circle cx="17" cy="53" r="2.2" className="fill-[#0F7682] dark:fill-[#3CC0CE]" />
    </svg>
  );
}

export function ScriptFolderIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <rect x="20" y="14" width="40" height="52" rx="4" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.4" />
      <rect x="27" y="23" width="18" height="4" rx="1.5" className={FILL_ACCENT_SOFT} />
      <line x1="27" y1="34" x2="53" y2="34" className={STROKE_ACCENT} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="27" y1="42" x2="49" y2="42" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="27" y1="49" x2="53" y2="49" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
      <line x1="27" y1="56" x2="42" y2="56" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function VoiceMicIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <circle cx="40" cy="40" r="24" className={FILL_ACCENT_SOFT} />
      <rect x="33" y="19" width="14" height="24" rx="7" className={`${FILL_SURFACE} ${STROKE_ACCENT}`} strokeWidth="1.4" />
      <path d="M26 37c0 7.732 6.268 14 14 14s14-6.268 14-14" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="40" y1="51" x2="40" y2="60" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="33" y1="60" x2="47" y2="60" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="18" y1="35" x2="18" y2="41" className={STROKE_ACCENT} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="62" y1="33" x2="62" y2="43" className={STROKE_ACCENT} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function RocketIllustration({ className = 'w-16 h-16' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <rect x="18" y="20" width="44" height="40" rx="4" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.4" />
      <line x1="18" y1="32" x2="62" y2="32" className={STROKE_BASE} strokeWidth="1.3" />
      <line x1="30" y1="15" x2="30" y2="23" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <line x1="50" y1="15" x2="50" y2="23" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
      <rect x="25" y="39" width="8" height="8" rx="1.5" className={`${FILL_ACCENT_SOFT} ${STROKE_ACCENT}`} strokeWidth="1.3" />
      <rect x="36" y="39" width="8" height="8" rx="1.5" className={STROKE_BASE} strokeOpacity="0.4" strokeWidth="1.1" />
      <rect x="47" y="39" width="8" height="8" rx="1.5" className={STROKE_BASE} strokeOpacity="0.4" strokeWidth="1.1" />
      <line x1="25" y1="53" x2="43" y2="53" className={STROKE_ACCENT} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Editorial Geometric Thumbnail for Content Archive & Topic/Idea Cards
 */
export type EditorialThumbnailKind = 'riset' | 'ide' | 'jadwal' | 'naskah' | 'audio';

export function EditorialThumbnail({
  kind,
  size = 'md',
}: {
  kind: EditorialThumbnailKind;
  size?: 'sm' | 'md';
}) {
  const dims = size === 'sm' ? 'w-10 h-10 rounded-lg' : 'w-12 h-12 rounded-lg';

  return (
    <div
      className={`${dims} shrink-0 bg-white/75 dark:bg-[#1B282E]/80 border border-white/80 dark:border-white/10 flex items-center justify-center`}
      aria-hidden="true"
    >
      {kind === 'riset' && (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="14" cy="14" r="7" className={`${FILL_ACCENT_SOFT} ${STROKE_ACCENT}`} strokeWidth="1.4" />
          <line x1="19.5" y1="19.5" x2="25" y2="25" className={STROKE_BASE} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="11" y1="14" x2="17" y2="14" className={STROKE_ACCENT} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )}
      {kind === 'ide' && (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <rect x="6" y="7" width="20" height="18" rx="2.5" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.3" />
          <circle cx="12" cy="14" r="3" className={`${FILL_ACCENT_SOFT} ${STROKE_ACCENT}`} strokeWidth="1.3" />
          <line x1="18" y1="13" x2="22" y2="13" className={STROKE_BASE} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="10" y1="20" x2="22" y2="20" className={STROKE_ACCENT} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )}
      {kind === 'jadwal' && (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <rect x="6" y="8" width="20" height="18" rx="2.5" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.3" />
          <line x1="6" y1="13.5" x2="26" y2="13.5" className={STROKE_BASE} strokeWidth="1.2" />
          <line x1="11" y1="5.5" x2="11" y2="9.5" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="21" y1="5.5" x2="21" y2="9.5" className={STROKE_BASE} strokeWidth="1.4" strokeLinecap="round" />
          <rect x="10.5" y="17" width="4.5" height="4.5" rx="1" className="fill-[#0F7682] dark:fill-[#3CC0CE]" />
          <rect x="17" y="17" width="4.5" height="4.5" rx="1" className={`${FILL_ACCENT_SOFT} ${STROKE_BASE}`} strokeWidth="0.8" />
        </svg>
      )}
      {kind === 'naskah' && (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <rect x="8" y="6" width="16" height="20" rx="2" className={`${FILL_SURFACE} ${STROKE_BASE}`} strokeWidth="1.3" />
          <line x1="12" y1="11.5" x2="20" y2="11.5" className={STROKE_ACCENT} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="12" y1="16" x2="20" y2="16" className={STROKE_BASE} strokeWidth="1.2" strokeLinecap="round" />
          <line x1="12" y1="20.5" x2="17" y2="20.5" className={STROKE_BASE} strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      )}
      {kind === 'audio' && (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <line x1="7" y1="14" x2="7" y2="18" className={STROKE_BASE} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="11.5" y1="10" x2="11.5" y2="22" className={STROKE_ACCENT} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="16" y1="7" x2="16" y2="25" className={STROKE_ACCENT} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="20.5" y1="11" x2="20.5" y2="21" className={STROKE_ACCENT} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="25" y1="14" x2="25" y2="18" className={STROKE_BASE} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
