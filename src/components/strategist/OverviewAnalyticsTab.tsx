import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  Info,
  Instagram,
  Music2,
  Percent,
  TrendingUp,
  Users,
  Wand2,
  Youtube,
} from 'lucide-react';
import {
  formatDurationCompact,
  formatFetchedTimestamp,
  formatNullableMetric,
  PERIOD_LABELS,
  type GrowthAnalyticsBundle,
  type GrowthPlatformKey,
  type NormalizedContentItem,
} from '../../lib/growthStrategistData';
import type { GrowthStrategistReport } from '../../types';

interface OverviewAnalyticsTabProps {
  bundle: GrowthAnalyticsBundle;
  report: GrowthStrategistReport | null;
  analyzing: boolean;
  onRunAnalysis: () => void;
  onNavigateTab: (tab: 'insights' | 'diagnosis' | 'strategy' | 'chat') => void;
  onConnectAccounts: () => void;
  onInspectAccount?: (account: 'youtube' | 'instagram' | 'tiktok') => void;
}

type TrendMetric = 'views' | 'engagement' | 'retention';

const PLATFORM_COLOR_MAP: Record<GrowthPlatformKey, string> = {
  youtube: '#0F7682',
  instagram: '#8B7CF6',
  tiktok: '#23B5C2',
  manual: '#F28B82',
};

function PlatformIcon({ source }: { source: GrowthPlatformKey }) {
  if (source === 'youtube') return <Youtube className="w-3.5 h-3.5" />;
  if (source === 'instagram') return <Instagram className="w-3.5 h-3.5" />;
  if (source === 'tiktok') return <Music2 className="w-3.5 h-3.5" />;
  return <BarChart3 className="w-3.5 h-3.5" />;
}

function formatAxisCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)} jt`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)} rb`;
  return num.toLocaleString('id-ID');
}

function formatShortDay(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso ? iso.slice(0, 6) : '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const idx = Number(m[2]) - 1;
  return `${Number(m[3])} ${months[idx] || m[2]}`;
}

function ContentRow({
  item,
  rank,
  variant,
}: {
  item: NormalizedContentItem;
  rank: number;
  variant: 'top' | 'eval';
}) {
  return (
    <div className="py-2.5 flex items-start justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <span className="w-5 text-xs font-medium text-[#587078] dark:text-[#98AEB6] tabular-nums shrink-0 mt-0.5">
          {rank}.
        </span>
        <div className="w-7 h-7 rounded-lg bg-[#EDF6F6] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0 mt-0.5">
          <PlatformIcon source={item.platformKey} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#1B2B31] dark:text-[#EAF2F4] truncate">
            {item.title}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums mt-0.5">
            <span className="font-medium text-[#0F7682] dark:text-[#25A4B2]">
              {item.platformLabel}
            </span>
            <span>·</span>
            <span>
              {item.views !== null
                ? `${formatNullableMetric(item.views)} tayangan`
                : item.reach !== null
                  ? `${formatNullableMetric(item.reach)} jangkauan`
                  : 'Tayangan tidak tersedia'}
            </span>
            <span>·</span>
            <span>
              {item.engagementTotal !== null
                ? `${formatNullableMetric(item.engagementTotal)} interaksi`
                : 'Interaksi tidak tersedia'}
            </span>
            {item.engagementRatePct !== null && (
              <>
                <span>·</span>
                <span className={variant === 'top' ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-[#0F7682] dark:text-[#57C2CE] font-medium'}>
                  ER {item.engagementRatePct}%
                </span>
              </>
            )}
            {item.retentionPct !== null && (
              <>
                <span>·</span>
                <span>Retensi {item.retentionPct}%</span>
              </>
            )}
            {item.publishedAt && (
              <>
                <span>·</span>
                <span>{formatShortDay(item.publishedAt)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {item.url && (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1.5 rounded-lg text-[#587078] hover:text-[#0F7682] dark:text-[#98AEB6] dark:hover:text-[#25A4B2] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] cursor-pointer transition-colors shrink-0"
          title="Buka postingan asli"
          aria-label="Buka postingan asli"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </div>
  );
}

export function OverviewAnalyticsTab({
  bundle,
  report,
  analyzing,
  onRunAnalysis,
  onNavigateTab,
  onConnectAccounts,
  onInspectAccount,
}: OverviewAnalyticsTabProps) {
  const hasViewsSeries = useMemo(
    () => bundle.filteredItems.some((i) => (i.views ?? i.reach) !== null),
    [bundle.filteredItems],
  );
  const hasRetentionSeries = useMemo(
    () => bundle.filteredItems.some((i) => i.retentionPct !== null),
    [bundle.filteredItems],
  );

  const [metricMode, setMetricMode] = useState<TrendMetric>(
    hasViewsSeries ? 'views' : 'engagement',
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMetric: TrendMetric =
    metricMode === 'retention' && !hasRetentionSeries
      ? hasViewsSeries
        ? 'views'
        : 'engagement'
      : metricMode === 'views' && !hasViewsSeries
        ? 'engagement'
        : metricMode;

  const chartPoints = useMemo(() => {
    const eligible = bundle.filteredItems
      .filter((item) => {
        if (activeMetric === 'retention') return item.retentionPct !== null;
        if (activeMetric === 'engagement') return item.engagementTotal !== null;
        return (item.views ?? item.reach) !== null;
      })
      .sort((a, b) => (a.publishedAt || '').localeCompare(b.publishedAt || ''))
      .slice(-14);

    const width = 640;
    const height = 220;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 32;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = eligible.map((item) => {
      if (activeMetric === 'retention') return item.retentionPct ?? 0;
      if (activeMetric === 'engagement') return item.engagementTotal ?? 0;
      return item.views ?? item.reach ?? 0;
    });

    const rawMax = Math.max(...values, 0);
    const maxVal =
      activeMetric === 'retention'
        ? 100
        : rawMax <= 0
          ? 4
          : Math.ceil(rawMax * 1.15);

    const ticks =
      activeMetric === 'retention'
        ? [0, 25, 50, 75, 100]
        : [0, Math.round(maxVal / 3), Math.round((maxVal * 2) / 3), maxVal];

    const count = eligible.length;
    const slotW = count > 0 ? plotW / count : plotW;
    const barW = Math.min(26, Math.max(10, slotW * 0.42));

    const pts = eligible.map((item, idx) => {
      const val = values[idx];
      const cx = count === 1 ? padLeft + plotW / 2 : padLeft + slotW * idx + slotW / 2;
      const ratio = maxVal > 0 ? Math.min(1, Math.max(0, val / maxVal)) : 0;
      const cy = padTop + plotH * (1 - ratio);
      const barH = val > 0 ? Math.max(3, plotH * ratio) : 0;
      return {
        item,
        val,
        cx,
        cy,
        barX: cx - barW / 2,
        barY: padTop + plotH - barH,
        barW,
        barH,
        color: PLATFORM_COLOR_MAP[item.platformKey],
      };
    });

    const linePath =
      pts.length > 1
        ? pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ')
        : '';

    const yTicks = ticks.map((t) => ({
      y: padTop + plotH * (1 - (maxVal > 0 ? t / maxVal : 0)),
      label: activeMetric === 'retention' ? `${t}%` : formatAxisCompact(t),
    }));

    return { width, height, padLeft, padRight, padTop, plotH, pts, linePath, yTicks };
  }, [bundle.filteredItems, activeMetric]);

  if (!bundle.hasAnyData) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-full mx-auto bg-[#E6F4F5] dark:bg-[#25A4B2]/14 border border-[#B4DCE0] dark:border-[#25A4B2]/30 text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            Belum Ada Data Analitik Akun
          </h3>
          <p className="text-xs text-[#587078] dark:text-[#98AEB6] leading-relaxed">
            AI Growth Strategist membaca langsung akun YouTube Shorts, Instagram, TikTok, atau catatan tayang yang sudah terhubung di Analitik Sosmed.
          </p>
        </div>
        <button
          type="button"
          onClick={onConnectAccounts}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] text-white dark:text-[#14171D] text-xs font-medium cursor-pointer transition-colors"
        >
          <span>Buka Pengaturan Koneksi Sosmed</span>
        </button>
      </div>
    );
  }

  const hoveredPoint = hoveredIdx !== null ? chartPoints.pts[hoveredIdx] || null : null;

  return (
    <div className="space-y-5">
      {/* 4-Column KPI Summary Strip (strictly distinguishing null vs 0) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl glass-panel p-4 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
            <span className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-violet-500/15 dark:bg-violet-400/20 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
                <Eye className="w-3.5 h-3.5" />
              </span>
              Tayangan ({PERIOD_LABELS[bundle.period]})
            </span>
            {bundle.periodComparison.viewsDeltaPct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                  bundle.periodComparison.viewsDeltaPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {bundle.periodComparison.viewsDeltaPct >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {Math.abs(bundle.periodComparison.viewsDeltaPct)}%
              </span>
            )}
          </div>
          <p className="text-2xl font-bold tracking-tight text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
            {formatNullableMetric(bundle.totals.periodViews)}
          </p>
          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
            {bundle.totals.periodViews !== null
              ? `Dari ${bundle.totals.periodViewsKnownCount} konten dengan data tayangan`
              : 'Metrik tayangan belum tersedia di cakupan API'}
          </p>
        </div>

        <div className="rounded-2xl glass-panel p-4 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
            <span className="w-7 h-7 rounded-full bg-pink-500/15 dark:bg-pink-400/20 text-pink-600 dark:text-pink-300 flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
            <span>Total Pengikut Terbaca</span>
          </div>
          <p className="text-2xl font-bold tracking-tight text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
            {formatNullableMetric(bundle.totals.followers)}
          </p>
          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
            {bundle.totals.followersKnownPlatforms} platform menyediakan jumlah pengikut
          </p>
        </div>

        <div className="rounded-2xl glass-panel p-4 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
            <span className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-cyan-500/15 dark:bg-cyan-400/20 text-[#0F7682] dark:text-[#57C2CE] flex items-center justify-center shrink-0">
                <Heart className="w-3.5 h-3.5" />
              </span>
              Interaksi ({PERIOD_LABELS[bundle.period]})
            </span>
            {bundle.periodComparison.interactionsDeltaPct !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                  bundle.periodComparison.interactionsDeltaPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {bundle.periodComparison.interactionsDeltaPct >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {Math.abs(bundle.periodComparison.interactionsDeltaPct)}%
              </span>
            )}
          </div>
          <p className="text-2xl font-semibold tracking-tight text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
            {formatNullableMetric(bundle.totals.periodInteractions)}
          </p>
          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums truncate">
            {bundle.totals.avgEngagementRatePct !== null
              ? `Rata-rata ER ${bundle.totals.avgEngagementRatePct}%`
              : `${bundle.totals.contentCount} konten di periode ini`}
          </p>
        </div>

        <div className="rounded-2xl glass-panel p-4 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#587078] dark:text-[#98AEB6]">
            <span className="w-7 h-7 rounded-full bg-[#0F7682]/15 dark:bg-[#25A4B2]/20 text-[#0F7682] dark:text-[#57C2CE] flex items-center justify-center shrink-0">
              <Percent className="w-3.5 h-3.5" />
            </span>
            <span>Retensi &amp; Share/Save</span>
          </div>
          <p className="text-2xl font-bold tracking-tight text-[#1B2B31] dark:text-[#EAF2F4] tabular-nums">
            {bundle.totals.avgRetentionPct !== null
              ? `${bundle.totals.avgRetentionPct}%`
              : 'Tidak tersedia'}
          </p>
          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums truncate">
            Share: {formatNullableMetric(bundle.totals.periodShares)} · Save:{' '}
            {formatNullableMetric(bundle.totals.periodSaves)}
          </p>
        </div>
      </div>

      {/* Period Comparison Note & Trend Chart + Cross-Platform Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Grafik Tren Views &amp; Engagement Konten
              </h3>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
                {bundle.periodComparison.summaryNote}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Pilih metrik tren"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EDF6F6] dark:bg-[#0E1619] border border-[#D5E6E7] dark:border-[#253740] shrink-0"
            >
              {hasViewsSeries && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMetric === 'views'}
                  onClick={() => setMetricMode('views')}
                  className={`px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    activeMetric === 'views'
                      ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border border-[#D5E6E7] dark:border-[#253740]'
                      : 'text-[#587078] dark:text-[#98AEB6]'
                  }`}
                >
                  Tayangan
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={activeMetric === 'engagement'}
                onClick={() => setMetricMode('engagement')}
                className={`px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeMetric === 'engagement'
                    ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border border-[#D5E6E7] dark:border-[#253740]'
                    : 'text-[#587078] dark:text-[#98AEB6]'
                }`}
              >
                Interaksi
              </button>
              {hasRetentionSeries && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMetric === 'retention'}
                  onClick={() => setMetricMode('retention')}
                  className={`px-3 py-1 min-h-[30px] rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    activeMetric === 'retention'
                      ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border border-[#D5E6E7] dark:border-[#253740]'
                      : 'text-[#587078] dark:text-[#98AEB6]'
                  }`}
                >
                  Retensi
                </button>
              )}
            </div>
          </div>

          {chartPoints.pts.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#587078] dark:text-[#98AEB6]">
              Tidak ada titik metrik pada periode {PERIOD_LABELS[bundle.period]} yang dapat diplot (kemungkinan belum ada unggahan dalam rentang tanggal ini atau metrik belum tersedia dari API).
            </div>
          ) : (
            <div className="relative w-full" onMouseLeave={() => setHoveredIdx(null)}>
              <svg
                viewBox={`0 0 ${chartPoints.width} ${chartPoints.height}`}
                className="w-full h-auto max-h-[240px] select-none"
                role="img"
                aria-label="Grafik tren performa konten"
              >
                {chartPoints.yTicks.map((tick, idx) => (
                  <g key={idx}>
                    <line
                      x1={chartPoints.padLeft}
                      y1={tick.y}
                      x2={chartPoints.width - chartPoints.padRight}
                      y2={tick.y}
                      stroke="currentColor"
                      strokeOpacity={idx === 0 ? 0.22 : 0.1}
                      strokeDasharray={idx === 0 ? undefined : '3 3'}
                      className="text-[#587078]"
                    />
                    <text
                      x={chartPoints.padLeft - 8}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      fill="currentColor"
                      className="text-[#587078] dark:text-[#98AEB6] tabular-nums"
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                {chartPoints.linePath && (
                  <path
                    d={chartPoints.linePath}
                    fill="none"
                    stroke="#0F7682"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {chartPoints.pts.map((pt, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const step = chartPoints.pts.length <= 7 ? 1 : Math.ceil(chartPoints.pts.length / 6);
                  const showLabel = idx === 0 || idx === chartPoints.pts.length - 1 || idx % step === 0;
                  return (
                    <g
                      key={pt.item.id}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={pt.cx - Math.max(16, pt.barW)}
                        y={chartPoints.padTop}
                        width={Math.max(32, pt.barW * 2)}
                        height={chartPoints.plotH + 24}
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
                          fillOpacity={isHovered ? 0.9 : 0.38}
                        />
                      )}
                      <circle
                        cx={pt.cx}
                        cy={pt.cy}
                        r={isHovered ? 5 : 3.5}
                        fill={pt.color}
                        stroke="#FFFFFF"
                        strokeWidth={isHovered ? 2 : 1.5}
                      />
                      {showLabel && (
                        <text
                          x={pt.cx}
                          y={chartPoints.height - 9}
                          textAnchor="middle"
                          fontSize="10"
                          fill="currentColor"
                          className="text-[#587078] dark:text-[#98AEB6] tabular-nums"
                        >
                          {formatShortDay(pt.item.publishedAt)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredPoint && (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#162126] px-2.5 py-2 text-[11px] max-w-[220px]"
                  style={{
                    left: `${Math.min(Math.max((hoveredPoint.cx / chartPoints.width) * 100, 18), 78)}%`,
                    transform: 'translateX(-50%)',
                  }}
                >
                  <p className="font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                    {hoveredPoint.item.title}
                  </p>
                  <p className="text-[#587078] dark:text-[#98AEB6] tabular-nums">
                    {hoveredPoint.item.platformLabel} · {hoveredPoint.item.publishedAt || 'Tanggal —'}
                  </p>
                  <p className="font-semibold text-[#0F7682] dark:text-[#25A4B2] mt-0.5 tabular-nums">
                    {activeMetric === 'retention'
                      ? `Retensi ${hoveredPoint.val}%`
                      : activeMetric === 'engagement'
                        ? `${hoveredPoint.val.toLocaleString('id-ID')} interaksi`
                        : `${hoveredPoint.val.toLocaleString('id-ID')} tayangan`}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cross-Platform Comparison Table */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Perbandingan Antarplatform
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Metrik yang tidak tersedia dari API ditandai eksplisit agar tidak tertukar dengan nilai 0.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D5E6E7] dark:border-[#253740] text-[11px] font-medium text-[#587078] dark:text-[#98AEB6]">
                  <th className="py-2 pr-2">Platform</th>
                  <th className="py-2 px-2 text-right">Konten</th>
                  <th className="py-2 px-2 text-right">Tayangan</th>
                  <th className="py-2 px-2 text-right">ER%</th>
                  <th className="py-2 pl-2 text-right">Durasi/Retensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D5E6E7] dark:divide-[#253740] text-xs">
                {bundle.platformStatuses.map((p) => {
                  const canInspect = Boolean(onInspectAccount && p.connected && p.key !== 'manual');
                  return (
                  <tr
                    key={p.key}
                    onClick={canInspect ? () => onInspectAccount?.(p.key as 'youtube' | 'instagram' | 'tiktok') : undefined}
                    className={canInspect ? 'cursor-pointer hover:bg-[#F5FAFA] dark:hover:bg-[#1B282E] transition-colors' : ''}
                    title={canInspect ? `Lihat detail konten ${p.label}` : undefined}
                  >
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: PLATFORM_COLOR_MAP[p.key] }}
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                            {p.label}
                          </p>
                          <p className="text-[11px] text-[#587078] dark:text-[#98AEB6] truncate max-w-[130px]">
                            {p.accountName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-[#1B2B31] dark:text-[#EAF2F4]">
                      {p.periodPostCount}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-[#1B2B31] dark:text-[#EAF2F4]">
                      {p.periodViews !== null ? formatNullableMetric(p.periodViews) : (
                        <span className="text-[11px] text-[#587078] dark:text-[#98AEB6]">Tidak tersedia</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-[#1B2B31] dark:text-[#EAF2F4]">
                      {p.avgEngagementRatePct !== null ? `${p.avgEngagementRatePct}%` : (
                        <span className="text-[11px] text-[#587078] dark:text-[#98AEB6]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums text-[#587078] dark:text-[#98AEB6]">
                      {p.avgRetentionPct !== null
                        ? `${p.avgRetentionPct}% ret.`
                        : p.avgDurationSec !== null
                          ? formatDurationCompact(p.avgDurationSec)
                          : 'Tidak tersedia'}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Per-Platform Freshness Footer */}
          <div className="pt-2 border-t border-[#D5E6E7] dark:border-[#253740] space-y-1">
            {bundle.platformStatuses.filter((p) => p.fetchedAt).map((p) => (
              <div key={p.key} className="flex items-center justify-between text-[11px] text-[#587078] dark:text-[#98AEB6]">
                <span>Sinkron {p.label}</span>
                <span className="tabular-nums inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatFetchedTimestamp(p.fetchedAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Content vs Content Needing Evaluation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Konten Terbaik ({PERIOD_LABELS[bundle.period]})
              </h3>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
                Urutan teratas berdasarkan tayangan &amp; interaksi aktual.
              </p>
            </div>
          </div>
          {bundle.topItems.length === 0 ? (
            <p className="text-xs text-[#587078] dark:text-[#98AEB6] py-4">
              Belum ada konten pada periode yang dipilih.
            </p>
          ) : (
            <div className="divide-y divide-[#D5E6E7] dark:divide-[#253740]">
              {bundle.topItems.map((item, idx) => (
                <ContentRow key={item.id} item={item} rank={idx + 1} variant="top" />
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-6 glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Konten Membutuhkan Evaluasi
              </h3>
              <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
                Kandidat prioritas untuk perbaikan hook, judul, dan distribusi.
              </p>
            </div>
            {report && (
              <button
                type="button"
                onClick={() => onNavigateTab('diagnosis')}
                className="text-xs font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer shrink-0"
              >
                Lihat Content Doctor →
              </button>
            )}
          </div>
          {bundle.evaluationItems.length === 0 ? (
            <p className="text-xs text-[#587078] dark:text-[#98AEB6] py-4">
              Belum cukup pembanding pada periode ini.
            </p>
          ) : (
            <div className="divide-y divide-[#D5E6E7] dark:divide-[#253740]">
              {bundle.evaluationItems.map((item, idx) => (
                <ContentRow key={item.id} item={item} rank={idx + 1} variant="eval" />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Priority Highlights / Prompt CTA */}
      <div
        className={`rounded-2xl p-5 space-y-4 ${
          report ? 'glass-panel' : 'teal-callout-banner'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3
              className={`text-sm font-bold ${
                report ? 'text-[#1B2B31] dark:text-[#EAF2F4]' : 'text-white'
              }`}
            >
              Peluang Pertumbuhan &amp; Rekomendasi Prioritas AI
            </h3>
            <p
              className={`text-xs ${
                report ? 'text-[#587078] dark:text-[#98AEB6]' : 'text-white/85'
              }`}
            >
              {report
                ? `Ringkasan analisis berbasis data (${formatFetchedTimestamp(report.generatedAt)}).`
                : 'Jalankan Analisis AI Growth Strategist untuk membedah peluang views, diagnosis konten, dan rencana 7–30 hari.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={analyzing}
            className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl disabled:opacity-60 text-xs font-semibold cursor-pointer transition-all ${
              report
                ? 'qp-btn-primary'
                : 'bg-white text-[#0B606B] hover:bg-[#EDF8F8] shadow-sm'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{analyzing ? 'Menganalisis...' : report ? 'Perbarui Analisis AI' : 'Jalankan Analisis AI'}</span>
          </button>
        </div>

        {report && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Ringkasan Performa Utama
              </p>
              <p className="text-xs text-[#5A6475] dark:text-[#C5CCD6] leading-relaxed">
                {report.performanceAnalyst.executiveSummary}
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('insights')}
                className="text-xs font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer"
              >
                Buka AI Insights &amp; Prediksi Ide →
              </button>
            </div>

            <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                Prioritas Tindakan Tertinggi
              </p>
              <ul className="space-y-1.5 text-xs text-[#5A6475] dark:text-[#C5CCD6]">
                {report.growthAdvisor.improvementPriorities.slice(0, 3).map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-semibold text-[#0F7682] dark:text-[#25A4B2] tabular-nums shrink-0">
                      #{item.priorityRank || i + 1}
                    </span>
                    <span>{item.focusArea}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigateTab('strategy')}
                className="text-xs font-medium text-[#0F7682] dark:text-[#25A4B2] hover:underline cursor-pointer"
              >
                Lihat Rencana 7 Hari &amp; 30 Hari →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* API Scope & Nullability Transparency Notices */}
      {bundle.apiCoverageNotices.length > 0 && (
        <div className="rounded-xl border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
            <Info className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
            <span>Catatan Cakupan Data API Platform</span>
          </div>
          <ul className="space-y-1 text-xs text-[#587078] dark:text-[#98AEB6]">
            {bundle.apiCoverageNotices.map((notice, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <AlertTriangle className="w-3 h-3 text-[#0F7682] dark:text-[#57C2CE] shrink-0 mt-1" />
                <span>{notice}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
