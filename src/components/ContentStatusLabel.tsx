import React from 'react';
import { CONTENT_STATUS_TONES, type ContentStatusTone } from '../lib/uploadAssistantHelpers';

export function ContentStatusLabel({
  label,
  tone,
  prefix,
  className = '',
}: {
  label: string;
  tone: ContentStatusTone;
  prefix?: string;
  className?: string;
}) {
  const styles = CONTENT_STATUS_TONES[tone] || CONTENT_STATUS_TONES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-bold leading-tight whitespace-nowrap ${styles.textClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dotClass}`} aria-hidden="true" />
      <span>{prefix ? `${prefix}: ${label}` : label}</span>
    </span>
  );
}
