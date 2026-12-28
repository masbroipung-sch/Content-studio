import React, { useMemo, useState } from 'react';
import { BarChart3, Eye, Heart, Percent } from 'lucide-react';

export interface ChartContentPoint {
  id: string;
  source: 'youtube' | 'instagram' | 'tiktok' | 'manual';
  platformLabel: string;
  title: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  retentionPct: number | null;
}

export interface ChartPlatformSummary {
  key: 'youtube' | 'instagram' | 'tiktok' | 'manual';
  label: string;
  followers: number;
  contentCount: number;
  views: number;
  likes: number;
  comments: number;
  interactions: number;
}

interface PerformanceChartsProps {
  allContent: ChartContentPoint[];
  platformRows: ChartPlatformSummary[];
  useInteractionsForShare: boolean;
}

type ChartMetricMode = 'views' | 'interactions' | 'retention';

const PLATFORM_COLORS: Record<ChartContentPoint['source'], { hex: string; label: string }> = {
  youtube: { hex: '#0F7682', label: 'YouTube' },
  instagram: { hex: '#8B7CF6', label: 'Instagram' },
  tiktok: { hex: '#23B5C2', label: 'TikTok' },
  manual: { hex: '#F28B82', label: 'Manual' },
};

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatCompactAxis(num: number): string {
  if (num >= 1_000_000) {
    const val = num / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)} jt`;
  }
  if (num >= 1_000) {
    const val = num / 1_000;
    return `${val >= 10 || val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)} rb`;
  }
  return num.toLocaleString('id-ID');
}

function formatCompactFull(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)} jt`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)} rb`;
  return num.toLocaleString('id-ID');
}

function parseDateParts(raw: string): { year: number; monthIdx: number; day: number } | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  return { year, monthIdx, day };
}

function formatShortDate(raw: string): string {
  const parts = parseDateParts(raw);
  if (parts) return `${parts.day} ${MONTHS_ID[parts.monthIdx]}`;
  if (!raw) return '—';
  return raw.slice(0, 6);
}

function formatFullDate(raw: string): string {
  const parts = parseDateParts(raw);
  if (parts) return `${parts.day} ${MONTHS_ID[parts.monthIdx]} ${parts.year}`;
  return raw || 'Tanggal tidak tercatat';
}

function computeNiceYScale(rawMax: number, isPercentage: boolean): { maxVal: number; tickValues: number[] } {
  if (isPercentage) {
    return { maxVal: 100, tickValues: [0, 25, 50, 75, 100] };
  }
  const safeMax = Math.max(0, rawMax);
  if (safeMax === 0) {
    return { maxVal: 3, tickValues: [0, 1, 2, 3] };
  }
  const segments = 3;
  const roughStep = safeMax / segments;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let niceNorm = 10;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 2.5 && magnitude >= 10) niceNorm = 2.5;
  else if (normalized <= 5) niceNorm = 5;
  const step = Math.ceil(niceNorm * magnitude);
  const maxVal = step * segments;
  return {
    maxVal,
    tickValues: [0, step, step * 2, maxVal],
  };
}

export function PerformanceCharts({
  allContent,
  platformRows,
  useInteractionsForShare,
}: PerformanceChartsProps) {
  const hasRetention = useMemo(
    () => allContent.some((c) => c.retentionPct !== null),
    [allContent],
  );
  const hasViews = useMemo(
    () => allContent.some((c) => c.views > 0),
    [allContent],
  );

  const [metricMode, setMetricMode] = useState<ChartMetricMode>(
    hasViews ? 'views' : 'interactions',
  );
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMetric: ChartMetricMode =
    metricMode === 'retention' && !hasRetention
      ? hasViews
        ? 'views'
        : 'interactions'
      : metricMode;

  const timelineItems = useMemo(() => {
    const filtered =
      activeMetric === 'retention'
        ? allContent.filter((c) => c.retentionPct !== null)
        : allContent;

    return [...filtered]
      .sort((a, b) => (a.publishedAt || '').localeCompare(b.publishedAt || ''))
      .slice(-12);
  }, [allContent, activeMetric]);

  const chartGeometry = useMemo(() => {
    const width = 600;
    const height = 228;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 20;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = timelineItems.map((item) => {
      if (activeMetric === 'retention') return item.retentionPct ?? 0;
      if (activeMetric === 'interactions') return item.likes + item.comments;
      return item.views;
    });

    const rawMax = Math.max(...values, 0);
    const { maxVal, tickValues } = computeNiceYScale(rawMax, activeMetric === 'retention');

    const count = timelineItems.length;
    const slotW = count > 0 ? plotW / count : plotW;
    const barW = Math.min(28, Math.max(10, slotW * 0.42));

    const points = timelineItems.map((item, i) => {
      const value = values[i];
      const cx =
        count === 1
          ? padLeft + plotW / 2
          : padLeft + slotW * i + slotW / 2;
      const ratio = maxVal > 0 ? Math.min(1, Math.max(0, value / maxVal)) : 0;
      const cy = padTop + plotH * (1 - ratio);
      const barH = value > 0 ? Math.max(3, plotH * ratio) : 0;
      const color = PLATFORM_COLORS[item.source].hex;
      return {
        item,
        value,
        cx,
        cy,
        barX: cx - barW / 2,
        barY: padTop + plotH - barH,
        barW,
        barH,
        color,
      };
    });

    const linePath =
      points.length > 1
        ? points
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`)
            .join(' ')
        : '';

    const yTicks = tickValues.map((val) => {
      const t = maxVal > 0 ? val / maxVal : 0;
      return {
        y: padTop + plotH * (1 - t),
        label:
          activeMetric === 'retention'
            ? `${Math.round(val)}%`
            : formatCompactAxis(val),
      };
    });

    const labelStep = count <= 6 ? 1 : Math.ceil(count / 6);

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      plotW,
      plotH,
      points,
      linePath,
      yTicks,
      labelStep,
    };
  }, [timelineItems, activeMetric]);

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : selectedIdx !== null && chartGeometry.points[selectedIdx]
        ? selectedIdx
        : chartGeometry.points.length > 0
          ? chartGeometry.points.length - 1
          : null;

  const activePoint = activeIdx !== null ? chartGeometry.points[activeIdx] || null : null;
  const tooltipPoint = hoveredIdx !== null ? chartGeometry.points[hoveredIdx] || null : null;

  // Donut + engagement comparison data per platform
  const donutData = useMemo(() => {
    const rows = platformRows.map((r) => {
      const shareMetric = useInteractionsForShare ? r.interactions : r.views;
      const engRate =
        r.views > 0
          ? Math.round((r.interactions / r.views) * 1000) / 10
          : null;
      const avgViewsPerPost =
        r.contentCount > 0 && r.views > 0
          ? Math.round(r.views / r.contentCount)
          : 0;
      return {
        ...r,
        shareMetric,
        engRate,
        avgViewsPerPost,
        colorHex: PLATFORM_COLORS[r.key].hex,
      };
    });

    const totalShare = rows.reduce((s, r) => s + r.shareMetric, 0);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offsetAcc = 0;

    const segments = rows
      .filter((r) => r.shareMetric > 0 && totalShare > 0)
      .map((r) => {
        const fraction = r.shareMetric / totalShare;
        const dashLen = fraction * circumference;
        const seg = {
          key: r.key,
          label: r.label,
          pct: Math.round(fraction * 100),
          colorHex: r.colorHex,
          dashArray: `${dashLen.toFixed(2)} ${(circumference - dashLen).toFixed(2)}`,
          dashOffset: (-offsetAcc).toFixed(2),
        };
        offsetAcc += dashLen;
        return seg;
      });

    return { rows, totalShare, radius, circumference, segments };
  }, [platformRows, useInteractionsForShare]);

  if (timelineItems.length === 0 && platformRows.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 pt-5 border-t border-[#D5E6E7] dark:border-[#253740] items-stretch">
      {/* Left: Interactive Content Performance Trend Chart */}
      <div className="xl:col-span-7 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Grafik Performa Konten Terbaru
            </h4>
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
              Arahkan atau klik titik grafik untuk melihat detail tiap konten.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Pilih metrik grafik"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E2EFF0] dark:bg-[#1E2229] shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMetric === 'views'}
              onClick={() => {
                setMetricMode('views');
                setSelectedIdx(null);
                setHoveredIdx(null);
              }}
              className={`inline-flex items-center gap-1 px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                activeMetric === 'views'
                  ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                  : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Tayangan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMetric === 'interactions'}
              onClick={() => {
                setMetricMode('interactions');
                setSelectedIdx(null);
                setHoveredIdx(null);
              }}
              className={`inline-flex items-center gap-1 px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                activeMetric === 'interactions'
                  ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                  : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>Interaksi</span>
            </button>
            {hasRetention && (
              <button
                type="button"
                role="tab"
                aria-selected={activeMetric === 'retention'}
                onClick={() => {
                  setMetricMode('retention');
                  setSelectedIdx(null);
                  setHoveredIdx(null);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                  activeMetric === 'retention'
                    ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border-[#D5E6E7] dark:border-[#253740]'
                    : 'border-transparent text-[#45606A] dark:text-[#9FB4BC] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                }`}
              >
                <Percent className="w-3.5 h-3.5" />
                <span>Retensi</span>
              </button>
            )}
          </div>
        </div>

        {timelineItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-10 text-center space-y-1.5">
            <BarChart3 className="w-6 h-6 text-[#45606A] dark:text-[#9FB4BC]" />
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
              Grafik akan tampil otomatis setelah daftar postingan termuat.
            </p>
          </div>
        ) : (
          <>
            <div
              className="relative w-full overflow-hidden"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <div className="flex flex-wrap gap-4 mb-2 text-xs text-[#45606A] dark:text-[#9FB4BC]">
                {Object.entries(PLATFORM_COLORS)
                  .filter(([key]) => timelineItems.some((item) => item.source === key))
                  .map(([key, p]) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: p.hex }} />
                      {p.label}
                    </span>
                  ))}
              </div>
              <svg
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="w-full h-auto max-h-[240px] select-none"
                role="img"
                aria-label="Grafik tren performa konten terbaru"
              >
                {/* Horizontal Gridlines & Accurate Y-Axis Labels */}
                {chartGeometry.yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={chartGeometry.padLeft}
                      y1={tick.y}
                      x2={chartGeometry.width - chartGeometry.padRight}
                      y2={tick.y}
                      stroke="currentColor"
                      strokeOpacity={idx === 0 ? 0.22 : 0.1}
                      strokeDasharray={idx === 0 ? undefined : '3 3'}
                      className="text-[#45606A]"
                    />
                    <text
                      x={chartGeometry.padLeft - 10}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      fontSize="10.5"
                      fontWeight="500"
                      fill="currentColor"
                      className="text-[#45606A] dark:text-[#9FB4BC] tabular-nums"
                      style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                {/* Per-Content Bars, Dots, and Interactive Hit Targets */}
                {chartGeometry.points.map((pt, idx) => {
                  const isActive = activePoint?.item.id === pt.item.id;
                  const showLabel =
                    idx === 0 ||
                    idx === chartGeometry.points.length - 1 ||
                    idx % chartGeometry.labelStep === 0;
                  return (
                    <g
                      key={pt.item.id}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setSelectedIdx(idx)}
                      className="cursor-pointer"
                    >
                      {/* Invisible wider hit zone */}
                      <rect
                        x={pt.cx - Math.max(18, pt.barW)}
                        y={chartGeometry.padTop}
                        width={Math.max(36, pt.barW * 2)}
                        height={chartGeometry.plotH + 26}
                        fill="transparent"
                      />
                      {pt.barH > 0 && (
                        <rect
                          x={pt.barX}
                          y={pt.barY}
                          width={pt.barW}
                          height={pt.barH}
                          rx={4}
                          fill={pt.color}
                          fillOpacity={isActive ? 0.92 : 0.42}
                          className="transition-all duration-150"
                        />
                      )}
                      <circle
                        cx={pt.cx}
                        cy={pt.cy}
                        r={isActive ? 5 : 3.5}
                        fill={pt.color}
                        stroke="#FFFFFF"
                        strokeWidth={isActive ? 2 : 1.5}
                      />
                      {showLabel && (
                        <text
                          x={pt.cx}
                          y={chartGeometry.height - 17}
                          textAnchor="middle"
                          fontSize="10"
                          fill="currentColor"
                          className={`tabular-nums ${
                            isActive
                              ? 'text-[#1B2B31] dark:text-[#EAF2F4] font-semibold'
                              : 'text-[#45606A] dark:text-[#9FB4BC] font-medium'
                          }`}
                          style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
                        >
                          {formatShortDate(pt.item.publishedAt)}
                          <tspan x={pt.cx} dy="12">
                            {PLATFORM_COLORS[pt.item.source].label}
                          </tspan>
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Interactive Floating Tooltip on Hover */}
              {tooltipPoint && (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] px-2.5 py-2 text-xs leading-snug max-w-[200px] shadow-xs"
                  style={{
                    left: `${Math.min(
                      Math.max((tooltipPoint.cx / chartGeometry.width) * 100, 18),
                      76,
                    )}%`,
                    transform: 'translateX(-50%)',
                  }}
                >
                  <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                    {tooltipPoint.item.title}
                  </p>
                  <p className="text-[#45606A] dark:text-[#9FB4BC] mt-0.5 tabular-nums">
                    {formatFullDate(tooltipPoint.item.publishedAt)} · {tooltipPoint.item.platformLabel}
                  </p>
                  <p className="font-semibold text-[#0F7682] dark:text-[#25A4B2] mt-0.5 tabular-nums">
                    {activeMetric === 'retention'
                      ? `Retensi ${tooltipPoint.value}%`
                      : activeMetric === 'interactions'
                        ? `${tooltipPoint.value.toLocaleString('id-ID')} interaksi`
                        : `${tooltipPoint.value.toLocaleString('id-ID')} tayangan`}
                  </p>
                </div>
              )}
            </div>

            {/* Active Data Point Readout */}
            {activePoint && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#D5E6E7] dark:border-[#253740] text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                    {activePoint.item.title}
                  </p>
                  <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
                    {activePoint.item.platformLabel} · {formatFullDate(activePoint.item.publishedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums shrink-0">
                  <span>{formatCompactFull(activePoint.item.views)} tayangan</span>
                  <span>{formatCompactFull(activePoint.item.likes)} suka</span>
                  <span>{formatCompactFull(activePoint.item.comments)} komentar</span>
                  {activePoint.item.retentionPct !== null && (
                    <span className="text-[#0F7682] dark:text-[#25A4B2]">
                      Retensi {activePoint.item.retentionPct}%
                    </span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right: Balanced Platform Distribution Donut & Legend */}
      <div className="xl:col-span-5 rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 sm:p-5 flex flex-col gap-4">
        <div className="space-y-0.5">
          <h4 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Porsi &amp; Efektivitas Platform
          </h4>
          <p className="text-xs text-[#45606A] dark:text-[#9FB4BC]">
            {useInteractionsForShare
              ? 'Kontribusi interaksi & rasio respons tiap platform.'
              : 'Kontribusi tayangan & rasio interaksi tiap platform.'}
          </p>
        </div>

        {donutData.totalShare === 0 ? (
          <div className="flex-1 flex items-center justify-center py-8 text-center">
            <p className="text-xs text-[#45606A] dark:text-[#9FB4BC] max-w-[240px] leading-relaxed">
              Belum ada data {useInteractionsForShare ? 'interaksi' : 'tayangan'} yang cukup untuk menampilkan perbandingan porsi platform.
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col sm:flex-row items-center justify-center gap-6 my-auto">
            {/* SVG Donut Ring */}
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" role="img" aria-label="Porsi performa per platform">
                <circle
                  cx="70"
                  cy="70"
                  r={donutData.radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="14"
                  className="text-[#D5E6E7] dark:text-[#253740]"
                />
                {donutData.segments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={donutData.radius}
                    fill="none"
                    stroke={seg.colorHex}
                    strokeWidth="14"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="butt"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                <span className="text-lg font-semibold text-[#1B2B31] dark:text-[#EAF2F4] leading-tight tabular-nums">
                  {formatCompactFull(donutData.totalShare)}
                </span>
                <span className="text-xs font-medium text-[#45606A] dark:text-[#9FB4BC] mt-0.5">
                  {useInteractionsForShare ? 'Interaksi' : 'Tayangan'}
                </span>
              </div>
            </div>

            {/* Platform Legend + Proportional Bars */}
            <div className="w-full flex-1 space-y-3 min-w-0">
              {donutData.rows.map((row) => {
                const sharePct =
                  donutData.totalShare > 0
                    ? Math.round((row.shareMetric / donutData.totalShare) * 100)
                    : 0;
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: row.colorHex }}
                        />
                        <span className="font-medium text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                          {row.label}
                        </span>
                      </div>
                      <span className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums shrink-0">
                        {sharePct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#D5E6E7] dark:bg-[#253740] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(sharePct, row.shareMetric > 0 ? 4 : 0)}%`,
                          backgroundColor: row.colorHex,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#45606A] dark:text-[#9FB4BC] tabular-nums">
                      <span>
                        {row.avgViewsPerPost > 0
                          ? `~${formatCompactFull(row.avgViewsPerPost)}/konten`
                          : `${row.contentCount} konten`}
                      </span>
                      <span>
                        {row.engRate !== null
                          ? `Interaksi ${row.engRate}%`
                          : `${formatCompactFull(row.interactions)} interaksi`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
