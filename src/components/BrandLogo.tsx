import React, { useEffect, useState } from 'react';

export const BRAND_NAME = 'EDUCONTENT STUDIO';
export const BRAND_PRIMARY = 'EDUCONTENT';
export const BRAND_SECONDARY = 'STUDIO';
export const BRAND_USER_NAME = 'BOSS!';
export const BRAND_USER_INITIALS = 'B!';

export const BRAND_COLORS = {
  studioBlue: '#0F7682',
  deepSlate: '#1B2B31',
  softPaper: '#E6F2F3',
  white: '#FFFFFF',
} as const;

type MarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type MarkTone = 'brand' | 'slate' | 'soft' | 'mono-light' | 'mono-dark';

const MARK_SIZE_CLASSES: Record<MarkSize, string> = {
  xs: 'w-6 h-6',
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-10 h-10',
  xl: 'w-12 h-12',
  '2xl': 'w-16 h-16',
};

export const BRAND_ICON_SRC = '/assets/aistudio/Ecos_Logo_-_Armenia_30a70ce3.jpg';

/**
 * Official EDUCONTENT STUDIO application icon mark.
 * Frameless transparent geometric Folded-E SVG harmonized with the oceanic teal palette.
 */
export function FoldedEMark({
  className = 'w-8 h-8',
  tone = 'brand',
  shape = 'bare',
  animated = false,
}: {
  className?: string;
  tone?: MarkTone;
  shape?: 'rounded' | 'circle' | 'bare';
  animated?: boolean;
}) {
  const isMonoLight = tone === 'mono-light';
  const isMonoDark = tone === 'mono-dark';
  const radiusClass = shape === 'circle' ? 'rounded-full' : '';
  const uid = React.useId().replace(/:/g, '');

  const spineGradA = isMonoLight
    ? '#FFFFFF'
    : isMonoDark
    ? '#334155'
    : '#0D6E7A';
  const spineGradB = isMonoLight
    ? 'rgba(255,255,255,0.72)'
    : isMonoDark
    ? '#475569'
    : '#1997A3';
  const topWing = isMonoLight
    ? '#FFFFFF'
    : isMonoDark
    ? '#1E293B'
    : '#128592';
  const midWing = isMonoLight
    ? 'rgba(255,255,255,0.82)'
    : isMonoDark
    ? '#64748B'
    : '#38C3CE';
  const botWing = isMonoLight
    ? 'rgba(255,255,255,0.62)'
    : isMonoDark
    ? '#0F172A'
    : '#0B5560';

  return (
    <span
      role="img"
      aria-label={BRAND_NAME}
      className={`inline-flex items-center justify-center shrink-0 select-none ${radiusClass} ${
        animated ? 'animate-paper-sheet' : ''
      } ${className}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`e-spine-${uid}`} x1="8" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={topWing} />
            <stop offset="52%" stopColor={spineGradB} />
            <stop offset="100%" stopColor={spineGradA} />
          </linearGradient>
        </defs>
        {/* Top folded ribbon wing + curved spine */}
        <path
          d="M23.5 6.8C25.3 5.7 27.6 5.7 29.4 6.8L38.6 12.1C40.1 13 40.1 15.1 38.6 16L25.6 23.5C23.4 24.8 22.1 27.1 22.1 29.7V41.2C22.1 42.1 21.1 42.6 20.3 42.2L11.4 37C9.5 35.9 8.4 33.9 8.4 31.7V17.4C8.4 15.2 9.5 13.2 11.4 12.1L23.5 6.8Z"
          fill={`url(#e-spine-${uid})`}
        />
        {/* Middle aqua ribbon wing */}
        <path
          d="M24.2 25.4L34.7 19.3C36.2 18.4 38.1 19.5 38.1 21.2V23.2C38.1 24.4 37.5 25.5 36.4 26.1L24.2 33.1V25.4Z"
          fill={midWing}
        />
        {/* Bottom deep oceanic teal wing */}
        <path
          d="M24.2 34.9L36.4 27.9C37.5 27.3 38.8 28.1 38.8 29.4V31.4C38.8 32.6 38.1 33.7 37 34.3L24.2 41.7V34.9Z"
          fill={botWing}
        />
      </svg>
    </span>
  );
}

/**
 * Back-compatible export alias pointing to FoldedEMark.
 */
export const FoldedPaperMark = FoldedEMark;

/**
 * Single canonical EDUCONTENT STUDIO wordmark.
 * - EDUCONTENT: Inter Bold
 * - STUDIO: Inter Medium, smaller secondary label
 */
export function BrandWordmark({
  size = 'md',
  layout = 'inline',
  tone = 'auto',
  className = '',
}: {
  size?: MarkSize;
  layout?: 'inline' | 'stacked';
  tone?: 'auto' | 'dark' | 'light';
  className?: string;
}) {
  const primarySize =
    size === '2xl'
      ? 'text-lg'
      : size === 'xl'
      ? 'text-[16px]'
      : size === 'lg'
      ? 'text-[15px]'
      : size === 'sm'
      ? 'text-[12px]'
      : size === 'xs'
      ? 'text-[11px]'
      : 'text-[12.5px]';

  const secondarySize =
    size === '2xl'
      ? 'text-[12px]'
      : size === 'xl'
      ? 'text-[11px]'
      : size === 'lg'
      ? 'text-[10.5px]'
      : size === 'sm'
      ? 'text-[9px]'
      : size === 'xs'
      ? 'text-[8.5px]'
      : 'text-[9.5px]';

  const primaryColor =
    tone === 'light'
      ? 'text-white'
      : tone === 'dark'
      ? 'text-[#1B2B31]'
      : 'text-[#1B2B31] dark:text-[#FFFFFF]';

  const secondaryColor =
    tone === 'light'
      ? 'text-[#D7F0F2]'
      : tone === 'dark'
      ? 'text-[#0F7682]'
      : 'text-[#0F7682] dark:text-[#57C2CE]';

  if (layout === 'stacked') {
    return (
      <span
        className={`inline-flex flex-col items-center leading-none select-none whitespace-nowrap ${className}`}
      >
        <span className={`font-bold tracking-[0.04em] ${primarySize} ${primaryColor}`}>
          {BRAND_PRIMARY}
        </span>
        <span
          className={`font-medium tracking-[0.18em] mt-1 ${secondarySize} ${secondaryColor}`}
        >
          {BRAND_SECONDARY}
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-baseline gap-1.5 leading-none select-none whitespace-nowrap ${className}`}
    >
      <span className={`font-bold tracking-[0.02em] ${primarySize} ${primaryColor}`}>
        {BRAND_PRIMARY}
      </span>
      <span className={`font-medium tracking-[0.09em] ${secondarySize} ${secondaryColor}`}>
        {BRAND_SECONDARY}
      </span>
    </span>
  );
}

/**
 * Reusable official brand logo supporting all 6 identity applications:
 *  - 'horizontal': Folded E mark + EDUCONTENT STUDIO inline wordmark
 *  - 'stacked':    Folded E mark above centered EDUCONTENT STUDIO stacked wordmark
 *  - 'icon':       Standalone Folded E icon mark
 *  - 'compact':    Tight icon-only mark for narrow mobile headers
 *  - 'avatar':     Circular social profile avatar (Deep Slate / Studio Blue)
 *  - 'watermark':  Monochrome low-detail watermark lockup for media overlays
 */
export function BrandLogo({
  variant = 'horizontal',
  size = 'md',
  tone = 'brand',
  watermarkTone = 'light',
  className = '',
}: {
  variant?: 'icon' | 'horizontal' | 'stacked' | 'compact' | 'avatar' | 'watermark';
  size?: MarkSize;
  tone?: MarkTone;
  watermarkTone?: 'light' | 'dark';
  className?: string;
}) {
  if (variant === 'icon') {
    return <FoldedEMark tone={tone} className={`${MARK_SIZE_CLASSES[size]} ${className}`} />;
  }

  if (variant === 'compact') {
    return (
      <span className={`inline-flex items-center shrink-0 ${className}`} title={BRAND_NAME}>
        <FoldedEMark tone={tone} className={MARK_SIZE_CLASSES[size === 'md' ? 'sm' : size]} />
      </span>
    );
  }

  if (variant === 'avatar') {
    return (
      <FoldedEMark
        tone={tone === 'brand' ? 'slate' : tone}
        shape="circle"
        className={`${MARK_SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  if (variant === 'watermark') {
    const isLight = watermarkTone === 'light';
    return (
      <div
        className={`inline-flex items-center gap-2 select-none opacity-75 ${className}`}
        aria-label={`Watermark ${BRAND_NAME}`}
      >
        <FoldedEMark
          tone={isLight ? 'mono-light' : 'mono-dark'}
          shape="bare"
          className={MARK_SIZE_CLASSES[size === 'md' ? 'xs' : size]}
        />
        <BrandWordmark size={size === 'md' ? 'xs' : size} tone={isLight ? 'light' : 'dark'} />
      </div>
    );
  }

  if (variant === 'stacked') {
    return (
      <div className={`inline-flex flex-col items-center gap-2.5 select-none ${className}`}>
        <FoldedEMark tone={tone} className={MARK_SIZE_CLASSES[size === 'md' ? 'lg' : size]} />
        <BrandWordmark size={size} layout="stacked" />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 select-none ${className}`}>
      <FoldedEMark tone={tone} className={MARK_SIZE_CLASSES[size]} />
      <BrandWordmark size={size} layout="inline" className="min-w-0" />
    </div>
  );
}

/**
 * Pure SVG markup generators for downloadable brand kit assets.
 */
export function buildBrandAssetSvg(
  asset: 'horizontal' | 'stacked' | 'icon' | 'favicon' | 'avatar' | 'watermark-light' | 'watermark-dark',
): string {
  const foldedEPaths = (spine: string, middle: string, top: string) =>
    `<path d="M10 15.5L16 10.5V26.5H30L27 32H10V15.5Z" fill="${spine}"/>` +
    `<path d="M10 22.75L16 17.25H25.5L22.5 22.75H10Z" fill="${middle}"/>` +
    `<path d="M10 8H30L27 13.5H16L10 19V8Z" fill="${top}"/>`;

  if (asset === 'icon' || asset === 'favicon') {
    const dim = asset === 'favicon' ? 512 : 256;
    const scale = dim / 40;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" fill="none">`,
      `<g transform="scale(${scale})">${foldedEPaths('#38C3CE', '#128592', '#0B5560')}</g>`,
      `</svg>`,
    ].join('');
  }

  if (asset === 'avatar') {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" fill="none">`,
      `<circle cx="256" cy="256" r="256" fill="#34415F"/>`,
      `<g transform="translate(80,80) scale(8.8)">${foldedEPaths('#E9EDF5', '#0F7682', '#FFFFFF')}</g>`,
      `</svg>`,
    ].join('');
  }

  if (asset === 'stacked') {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="280" viewBox="0 0 420 280" fill="none">`,
      `<g transform="translate(158,36) scale(2.6)">`,
      `<rect width="40" height="40" rx="10" fill="#0F7682"/>`,
      foldedEPaths('#E9EDF5', '#34415F', '#FFFFFF'),
      `</g>`,
      `<text x="210" y="192" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="1.2" fill="#34415F">EDUCONTENT</text>`,
      `<text x="210" y="222" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="500" letter-spacing="4.2" fill="#0F7682">STUDIO</text>`,
      `</svg>`,
    ].join('');
  }

  if (asset === 'watermark-light' || asset === 'watermark-dark') {
    const isLight = asset === 'watermark-light';
    const spine = isLight ? 'rgba(255,255,255,0.72)' : 'rgba(52,65,95,0.68)';
    const middle = isLight ? 'rgba(255,255,255,0.48)' : 'rgba(52,65,95,0.45)';
    const top = isLight ? '#FFFFFF' : '#34415F';
    const textMain = isLight ? '#FFFFFF' : '#34415F';
    const textSub = isLight ? '#E9EDF5' : '#0F7682';
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="72" viewBox="0 0 380 72" fill="none">`,
      `<g opacity="0.72">`,
      `<g transform="translate(12,12) scale(1.2)">${foldedEPaths(spine, middle, top)}</g>`,
      `<text x="72" y="43" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="0.6" fill="${textMain}">EDUCONTENT</text>`,
      `<text x="244" y="43" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="500" letter-spacing="1.8" fill="${textSub}">STUDIO</text>`,
      `</g>`,
      `</svg>`,
    ].join('');
  }

  // Horizontal lockup
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="96" viewBox="0 0 440 96" fill="none">`,
    `<g transform="translate(16,16) scale(1.6)">`,
    `<rect width="40" height="40" rx="10" fill="#0F7682"/>`,
    foldedEPaths('#E9EDF5', '#34415F', '#FFFFFF'),
    `</g>`,
    `<text x="98" y="57" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="0.8" fill="#34415F">EDUCONTENT</text>`,
    `<text x="306" y="57" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="500" letter-spacing="2" fill="#0F7682">STUDIO</text>`,
    `</svg>`,
  ].join('');
}

/**
 * Reusable real-user circular avatar preserving the authentic photo URL.
 * Automatically falls back to "B!" initials if the photo is missing or fails to load.
 */
export function UserProfileAvatar({
  photoURL,
  alt = BRAND_USER_NAME,
  size = 'md',
  className = '',
}: {
  photoURL?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoURL]);

  const sizeClass =
    size === 'lg'
      ? 'w-11 h-11 text-[13px]'
      : size === 'sm'
      ? 'w-8 h-8 text-[11px]'
      : 'w-10 h-10 text-xs';

  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-[#D5E6E7] dark:border-[#3A4250] bg-[#EDF6F6] dark:bg-[#1B282E] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className={`${sizeClass} rounded-full bg-[#E6F4F5] dark:bg-[#25A4B2]/18 text-[#34415F] dark:text-[#E9EDF5] border border-[#B4DCE0] dark:border-[#25A4B2]/35 font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {BRAND_USER_INITIALS}
    </div>
  );
}

/**
 * Minimal calm loading state featuring the Folded E mark.
 * Respects prefers-reduced-motion automatically via CSS.
 */
export function PaperFoldLoader({
  label = `Menyiapkan ruang kerja...`,
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center ${
        compact ? 'py-14 gap-3' : 'min-h-screen gap-4 px-6 bg-[#EDF6F6] dark:bg-[#0E1619]'
      }`}
      role="status"
      aria-live="polite"
    >
      <FoldedEMark className={compact ? 'w-9 h-9' : 'w-12 h-12'} animated />
      <div className="flex flex-col items-center gap-1.5 text-center">
        {!compact && <BrandWordmark size="md" layout="inline" />}
        <p className="text-xs font-medium text-[#587078] dark:text-[#98AEB6]">{label}</p>
      </div>
    </div>
  );
}
