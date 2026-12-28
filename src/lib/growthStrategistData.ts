import type { InstagramDashboardPayload } from './instagramClient';
import type { StoredSocialLogItem } from './socialPerformanceSnapshot';
import type { TikTokDashboardPayload } from './tiktokClient';
import type { YouTubeDashboardData } from './youtubeClient';
import type { GrowthPeriodFilter } from '../types';

export type GrowthPlatformKey = 'youtube' | 'instagram' | 'tiktok' | 'manual';

export interface MetricAvailabilityFlags {
  views: boolean;
  reach: boolean;
  likes: boolean;
  comments: boolean;
  shares: boolean;
  saves: boolean;
  retention: boolean;
  duration: boolean;
}

export interface NormalizedContentItem {
  id: string;
  platformKey: GrowthPlatformKey;
  platformLabel: string;
  title: string;
  captionOrDesc: string;
  publishedAt: string;
  url: string;
  thumbnailUrl: string;
  durationSec: number | null;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  retentionPct: number | null;
  avgViewDurationSec: number | null;
  estimatedMinutesWatched: number | null;
  engagementTotal: number | null;
  engagementRatePct: number | null;
  hasMissingViews: boolean;
}

export interface PlatformAccountStatus {
  key: GrowthPlatformKey;
  label: string;
  connected: boolean;
  accountName: string;
  fetchedAt: string | null;
  followers: number | null;
  totalProfileContentCount: number | null;
  totalProfileViews: number | null;
  loadedPostCount: number;
  periodPostCount: number;
  periodViews: number | null;
  periodReach: number | null;
  periodLikes: number | null;
  periodComments: number | null;
  periodShares: number | null;
  periodSaves: number | null;
  avgRetentionPct: number | null;
  avgDurationSec: number | null;
  avgEngagementRatePct: number | null;
  metricAvailability: MetricAvailabilityFlags;
  scopeNote: string;
}

export interface PeriodComparisonSummary {
  period: GrowthPeriodFilter;
  hasHistoricalComparison: boolean;
  currentCount: number;
  previousCount: number;
  currentViews: number | null;
  previousViews: number | null;
  viewsDeltaPct: number | null;
  currentInteractions: number | null;
  previousInteractions: number | null;
  interactionsDeltaPct: number | null;
  currentAvgEngagementRatePct: number | null;
  previousAvgEngagementRatePct: number | null;
  summaryNote: string;
}

export interface GrowthAnalyticsBundle {
  period: GrowthPeriodFilter;
  hasAnyData: boolean;
  connectedPlatformCount: number;
  latestFetchedAt: string | null;
  platformStatuses: PlatformAccountStatus[];
  allItems: NormalizedContentItem[];
  filteredItems: NormalizedContentItem[];
  topItems: NormalizedContentItem[];
  evaluationItems: NormalizedContentItem[];
  periodComparison: PeriodComparisonSummary;
  totals: {
    followers: number | null;
    followersKnownPlatforms: number;
    periodViews: number | null;
    periodViewsKnownCount: number;
    periodReach: number | null;
    periodInteractions: number | null;
    periodLikes: number | null;
    periodComments: number | null;
    periodShares: number | null;
    periodSaves: number | null;
    avgRetentionPct: number | null;
    avgEngagementRatePct: number | null;
    contentCount: number;
  };
  apiCoverageNotices: string[];
  manualEvaluationNotes: string[];
}

export const PERIOD_LABELS: Record<GrowthPeriodFilter, string> = {
  '7d': '7 Hari',
  '30d': '30 Hari',
  '90d': '90 Hari',
  all: 'Semua Data',
};

function parseIsoDayMs(dateStr: string): number | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(ms) ? ms : null;
}

function getPeriodDays(period: GrowthPeriodFilter): number | null {
  if (period === '7d') return 7;
  if (period === '30d') return 30;
  if (period === '90d') return 90;
  return null;
}

function sumNullable(values: Array<number | null>): { total: number | null; knownCount: number } {
  let total = 0;
  let knownCount = 0;
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += v;
      knownCount += 1;
    }
  }
  return {
    total: knownCount > 0 ? total : null,
    knownCount,
  };
}

function avgNullable(values: Array<number | null>, decimals = 1): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  const factor = Math.pow(10, decimals);
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * factor) / factor;
}

function computeInteractionTotal(parts: Array<number | null>): number | null {
  let sum = 0;
  let hasAny = false;
  for (const p of parts) {
    if (typeof p === 'number' && Number.isFinite(p)) {
      sum += p;
      hasAny = true;
    }
  }
  return hasAny ? sum : null;
}

function computeEngagementRate(views: number | null, interactions: number | null): number | null {
  if (views === null || interactions === null || views <= 0) return null;
  return Math.round((interactions / views) * 1000) / 10;
}

function normalizeUrlForMatch(raw: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return `${parsed.hostname.replace(/^www\./, '').toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

export function formatNullableMetric(value: number | null, suffix = ''): string {
  if (value === null || !Number.isFinite(value)) return 'Tidak tersedia';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} jt${suffix}`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)} rb${suffix}`;
  return `${value.toLocaleString('id-ID')}${suffix}`;
}

export function formatFetchedTimestamp(iso: string | null): string {
  if (!iso) return 'Belum disinkronkan';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Tidak tercatat';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationCompact(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return 'Tidak tersedia';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildGrowthAnalyticsBundle({
  ytData,
  igData,
  ttData,
  manualLogs = [],
  period = '30d',
  nowMs = Date.now(),
}: {
  ytData: YouTubeDashboardData | null;
  igData: InstagramDashboardPayload | null;
  ttData: TikTokDashboardPayload | null;
  manualLogs: StoredSocialLogItem[];
  period: GrowthPeriodFilter;
  nowMs?: number;
}): GrowthAnalyticsBundle {
  const allItems: NormalizedContentItem[] = [];
  const liveUrlSet = new Set<string>();
  const liveTitleSet = new Set<string>();
  const apiCoverageNotices: string[] = [];
  const manualEvaluationNotes: string[] = [];

  // 1. Normalize YouTube / Shorts
  if (ytData) {
    for (const v of ytData.videos) {
      const interactions = computeInteractionTotal([v.likeCount, v.commentCount]);
      const er = computeEngagementRate(v.viewCount, interactions);
      const normUrl = normalizeUrlForMatch(v.url);
      if (normUrl) liveUrlSet.add(normUrl);
      liveTitleSet.add(`youtube:${v.title.trim().toLowerCase()}`);

      allItems.push({
        id: `yt_${v.id}`,
        platformKey: 'youtube',
        platformLabel: v.isShortCandidate ? 'YouTube Shorts' : 'YouTube',
        title: v.title,
        captionOrDesc: '',
        publishedAt: v.publishedAt,
        url: v.url,
        thumbnailUrl: v.thumbnailUrl,
        durationSec: v.durationSec > 0 ? v.durationSec : null,
        views: v.viewCount,
        reach: null,
        likes: v.likeCount,
        comments: v.commentCount,
        shares: null,
        saves: null,
        retentionPct: v.avgViewPercentage,
        avgViewDurationSec: v.avgViewDurationSec,
        estimatedMinutesWatched: v.estimatedMinutesWatched,
        engagementTotal: interactions,
        engagementRatePct: er,
        hasMissingViews: false,
      });
    }

    if (!ytData.analyticsAvailable) {
      apiCoverageNotices.push(
        ytData.analyticsNote ||
          'YouTube Analytics v2 (retensi & durasi tonton rata-rata) belum tersedia untuk periode ini.',
      );
    }
    apiCoverageNotices.push(
      'YouTube API mencakup hingga 15 video terbaru pada daftar upload; metrik shares dan saves tidak tersedia dari API YouTube.',
    );
  }

  // 2. Normalize Instagram
  if (igData) {
    let missingViewsItems = 0;
    for (const m of igData.media) {
      const hasViewsMetric = m.viewsCount !== null || m.reachCount !== null;
      const resolvedViews = m.viewsCount !== null ? m.viewsCount : m.reachCount;
      if (!hasViewsMetric) missingViewsItems += 1;

      const interactions = computeInteractionTotal([
        m.likeCount,
        m.commentsCount,
        m.sharesCount,
        m.savedCount,
      ]);
      const er = computeEngagementRate(resolvedViews, interactions);
      const normUrl = normalizeUrlForMatch(m.permalink);
      if (normUrl) liveUrlSet.add(normUrl);
      liveTitleSet.add(`instagram:${m.caption.trim().slice(0, 80).toLowerCase()}`);

      const titleLine = m.caption
        ? m.caption.split('\n')[0].trim().slice(0, 120)
        : 'Postingan Instagram';

      allItems.push({
        id: `ig_${m.id}`,
        platformKey: 'instagram',
        platformLabel: m.mediaType === 'VIDEO' || m.mediaType === 'REELS' ? 'Instagram Reels' : 'Instagram',
        title: titleLine || 'Postingan Instagram',
        captionOrDesc: m.caption,
        publishedAt: m.publishedAt,
        url: m.permalink,
        thumbnailUrl: m.thumbnailUrl,
        durationSec: null,
        views: m.viewsCount,
        reach: m.reachCount,
        likes: m.likeCount,
        comments: m.commentsCount,
        shares: m.sharesCount,
        saves: m.savedCount,
        retentionPct: null,
        avgViewDurationSec: null,
        estimatedMinutesWatched: null,
        engagementTotal: interactions,
        engagementRatePct: er,
        hasMissingViews: !hasViewsMetric,
      });
    }

    if (!igData.insightsAvailable) {
      apiCoverageNotices.push(
        igData.note ||
          'Instagram Insights (views, reach, shares, saved) belum tersedia karena keterbatasan izin/scope Meta Graph API.',
      );
    } else if (missingViewsItems > 0) {
      apiCoverageNotices.push(
        `Instagram memuat hingga 15 media terbaru; ${missingViewsItems} media di antaranya tidak memiliki metrik views/reach (ditandai "Tidak tersedia", bukan 0).`,
      );
    }
  }

  // 3. Normalize TikTok
  if (ttData) {
    const hasStatsScope = Boolean(
      ttData.hasDisplayApiScopes ||
        ttData.grantedScopes?.includes('user.info.stats') ||
        ttData.videoListAvailable,
    );

    for (const v of ttData.videos) {
      const interactions = computeInteractionTotal([v.likeCount, v.commentCount, v.shareCount]);
      const er = computeEngagementRate(v.viewCount, interactions);
      const normUrl = normalizeUrlForMatch(v.shareUrl);
      if (normUrl) liveUrlSet.add(normUrl);
      liveTitleSet.add(`tiktok:${v.title.trim().toLowerCase()}`);

      allItems.push({
        id: `tt_${v.id}`,
        platformKey: 'tiktok',
        platformLabel: 'TikTok',
        title: v.title || 'Video TikTok',
        captionOrDesc: v.description || '',
        publishedAt: v.publishedAt,
        url: v.shareUrl,
        thumbnailUrl: v.coverImageUrl,
        durationSec: v.durationSec > 0 ? v.durationSec : null,
        views: v.viewCount,
        reach: null,
        likes: v.likeCount,
        comments: v.commentCount,
        shares: v.shareCount,
        saves: null,
        retentionPct: null,
        avgViewDurationSec: null,
        estimatedMinutesWatched: null,
        engagementTotal: interactions,
        engagementRatePct: er,
        hasMissingViews: false,
      });
    }

    if (!hasStatsScope || !ttData.videoListAvailable) {
      apiCoverageNotices.push(
        ttData.note ||
          'TikTok terhubung melalui Login Kit dasar; statistik pengikut & daftar video Display API tidak tersedia.',
      );
    } else {
      apiCoverageNotices.push(
        'TikTok Display API mencakup hingga 15 video terbaru; metrik reach, saves, dan retensi penonton tidak disediakan oleh API TikTok.',
      );
    }
  }

  // 4. Deduplicated Manual Evaluation Logs
  const extraManualLogs = manualLogs.filter((log) => {
    const normUrl = normalizeUrlForMatch(log.postUrl);
    if (normUrl && liveUrlSet.has(normUrl)) return false;
    const prefix =
      log.platform === 'YouTube Shorts'
        ? 'youtube'
        : log.platform === 'Instagram Reels'
          ? 'instagram'
          : 'tiktok';
    return !liveTitleSet.has(`${prefix}:${log.title.trim().toLowerCase()}`);
  });

  for (const log of extraManualLogs) {
    const interactions = computeInteractionTotal([log.likes, log.comments]);
    allItems.push({
      id: `manual_${log.id}`,
      platformKey: 'manual',
      platformLabel: `${log.platform} (Manual)`,
      title: log.title,
      captionOrDesc: log.note || '',
      publishedAt: log.publishedDate,
      url: log.postUrl,
      thumbnailUrl: '',
      durationSec: null,
      views: log.views,
      reach: null,
      likes: log.likes,
      comments: log.comments,
      shares: null,
      saves: null,
      retentionPct: log.avgRetentionPct,
      avgViewDurationSec: null,
      estimatedMinutesWatched: null,
      engagementTotal: interactions,
      engagementRatePct: computeEngagementRate(log.views, interactions),
      hasMissingViews: false,
    });
    if (log.note?.trim()) {
      manualEvaluationNotes.push(`[${log.platform} · ${log.title}]: ${log.note.trim()}`);
    }
  }

  // 5. Filter items by period
  const days = getPeriodDays(period);
  const cutoffMs = days !== null ? nowMs - days * 86_400_000 : null;
  const prevCutoffMs = days !== null ? nowMs - days * 2 * 86_400_000 : null;

  const filteredItems =
    cutoffMs === null
      ? [...allItems]
      : allItems.filter((item) => {
          const itemMs = parseIsoDayMs(item.publishedAt);
          if (itemMs === null) return true;
          return itemMs >= cutoffMs;
        });

  const previousPeriodItems =
    cutoffMs !== null && prevCutoffMs !== null
      ? allItems.filter((item) => {
          const itemMs = parseIsoDayMs(item.publishedAt);
          if (itemMs === null) return false;
          return itemMs >= prevCutoffMs && itemMs < cutoffMs;
        })
      : [];

  // Sort filtered items chronologically asc for charts, and by performance for rankings
  const byPerformanceDesc = [...filteredItems].sort((a, b) => {
    const viewScoreA = a.views ?? a.reach ?? -1;
    const viewScoreB = b.views ?? b.reach ?? -1;
    if (viewScoreA !== viewScoreB && (viewScoreA >= 0 || viewScoreB >= 0)) {
      if (viewScoreA < 0) return 1;
      if (viewScoreB < 0) return -1;
      if (viewScoreB !== viewScoreA) return viewScoreB - viewScoreA;
    }
    const engA = a.engagementTotal ?? 0;
    const engB = b.engagementTotal ?? 0;
    return engB - engA;
  });

  const topItems = byPerformanceDesc.slice(0, 6);
  const evaluationItems =
    byPerformanceDesc.length > 2
      ? [...byPerformanceDesc].reverse().slice(0, Math.min(6, Math.max(2, Math.floor(byPerformanceDesc.length / 2))))
      : [...byPerformanceDesc].reverse();

  // 6. Build per-platform status cards (preserving null vs 0)
  const platformStatuses: PlatformAccountStatus[] = [];

  if (ytData) {
    const ytItems = filteredItems.filter((i) => i.platformKey === 'youtube');
    const viewsSum = sumNullable(ytItems.map((i) => i.views));
    const likesSum = sumNullable(ytItems.map((i) => i.likes));
    const commentsSum = sumNullable(ytItems.map((i) => i.comments));
    platformStatuses.push({
      key: 'youtube',
      label: 'YouTube',
      connected: true,
      accountName: ytData.channel.customUrl || ytData.channel.title,
      fetchedAt: ytData.fetchedAt || null,
      followers: ytData.channel.subscriberCount,
      totalProfileContentCount: ytData.channel.videoCount,
      totalProfileViews: ytData.channel.viewCount,
      loadedPostCount: allItems.filter((i) => i.platformKey === 'youtube').length,
      periodPostCount: ytItems.length,
      periodViews: ytItems.length > 0 ? viewsSum.total : ytData.videos.length === 0 ? 0 : 0,
      periodReach: null,
      periodLikes: ytItems.length > 0 ? likesSum.total : 0,
      periodComments: ytItems.length > 0 ? commentsSum.total : 0,
      periodShares: null,
      periodSaves: null,
      avgRetentionPct: avgNullable(ytItems.map((i) => i.retentionPct)) ?? (period === 'all' || period === '90d' ? ytData.avgRetentionPct : null),
      avgDurationSec: avgNullable(ytItems.map((i) => i.durationSec), 0),
      avgEngagementRatePct: avgNullable(ytItems.map((i) => i.engagementRatePct)),
      metricAvailability: {
        views: true,
        reach: false,
        likes: true,
        comments: true,
        shares: false,
        saves: false,
        retention: ytData.analyticsAvailable || ytItems.some((i) => i.retentionPct !== null),
        duration: ytItems.some((i) => i.durationSec !== null),
      },
      scopeNote: ytData.analyticsAvailable
        ? 'Data channel, 15 video terbaru, dan retensi YouTube Analytics aktif.'
        : 'Data channel & video aktif; retensi YouTube Analytics belum tersedia.',
    });
  }

  if (igData) {
    const igItems = filteredItems.filter((i) => i.platformKey === 'instagram');
    const viewsSum = sumNullable(igItems.map((i) => i.views));
    const reachSum = sumNullable(igItems.map((i) => i.reach));
    const likesSum = sumNullable(igItems.map((i) => i.likes));
    const commentsSum = sumNullable(igItems.map((i) => i.comments));
    const sharesSum = sumNullable(igItems.map((i) => i.shares));
    const savesSum = sumNullable(igItems.map((i) => i.saves));

    platformStatuses.push({
      key: 'instagram',
      label: 'Instagram',
      connected: true,
      accountName: igData.profile.username ? `@${igData.profile.username}` : igData.profile.name,
      fetchedAt: igData.fetchedAt || null,
      followers: igData.profile.followersCount,
      totalProfileContentCount: igData.profile.mediaCount,
      totalProfileViews: sumNullable(allItems.filter((i) => i.platformKey === 'instagram').map((i) => i.views)).total,
      loadedPostCount: allItems.filter((i) => i.platformKey === 'instagram').length,
      periodPostCount: igItems.length,
      periodViews: viewsSum.total,
      periodReach: reachSum.total,
      periodLikes: igItems.length > 0 ? likesSum.total : 0,
      periodComments: igItems.length > 0 ? commentsSum.total : 0,
      periodShares: sharesSum.total,
      periodSaves: savesSum.total,
      avgRetentionPct: null,
      avgDurationSec: null,
      avgEngagementRatePct: avgNullable(igItems.map((i) => i.engagementRatePct)),
      metricAvailability: {
        views: viewsSum.knownCount > 0,
        reach: reachSum.knownCount > 0,
        likes: true,
        comments: true,
        shares: sharesSum.knownCount > 0,
        saves: savesSum.knownCount > 0,
        retention: false,
        duration: false,
      },
      scopeNote: igData.insightsAvailable
        ? 'Profil, like/komentar, dan Insights (views/reach/shares/saved) aktif hingga 10 media terbaru.'
        : 'Profil & like/komentar aktif; views/reach/shares/saved tidak tersedia tanpa izin Insights Meta.',
    });
  }

  if (ttData) {
    const ttItems = filteredItems.filter((i) => i.platformKey === 'tiktok');
    const hasStats = Boolean(ttData.hasDisplayApiScopes || ttData.grantedScopes?.includes('user.info.stats'));
    const hasVideoList = Boolean(ttData.videoListAvailable);
    const viewsSum = sumNullable(ttItems.map((i) => i.views));
    const likesSum = sumNullable(ttItems.map((i) => i.likes));
    const commentsSum = sumNullable(ttItems.map((i) => i.comments));
    const sharesSum = sumNullable(ttItems.map((i) => i.shares));

    platformStatuses.push({
      key: 'tiktok',
      label: 'TikTok',
      connected: true,
      accountName: ttData.profile.displayName || 'Akun TikTok',
      fetchedAt: ttData.fetchedAt || null,
      followers: hasStats ? ttData.profile.followerCount : null,
      totalProfileContentCount: hasStats ? ttData.profile.videoCount : null,
      totalProfileViews: hasVideoList
        ? sumNullable(allItems.filter((i) => i.platformKey === 'tiktok').map((i) => i.views)).total
        : null,
      loadedPostCount: allItems.filter((i) => i.platformKey === 'tiktok').length,
      periodPostCount: ttItems.length,
      periodViews: hasVideoList ? (ttItems.length > 0 ? viewsSum.total : 0) : null,
      periodReach: null,
      periodLikes: hasVideoList ? (ttItems.length > 0 ? likesSum.total : 0) : hasStats ? ttData.profile.likesCount : null,
      periodComments: hasVideoList ? (ttItems.length > 0 ? commentsSum.total : 0) : null,
      periodShares: hasVideoList ? (ttItems.length > 0 ? sharesSum.total : 0) : null,
      periodSaves: null,
      avgRetentionPct: null,
      avgDurationSec: avgNullable(ttItems.map((i) => i.durationSec), 0),
      avgEngagementRatePct: avgNullable(ttItems.map((i) => i.engagementRatePct)),
      metricAvailability: {
        views: hasVideoList,
        reach: false,
        likes: hasVideoList || hasStats,
        comments: hasVideoList,
        shares: hasVideoList,
        saves: false,
        retention: false,
        duration: hasVideoList && ttItems.some((i) => i.durationSec !== null),
      },
      scopeNote: hasVideoList
        ? 'Profil & daftar hingga 15 video Display API aktif (reach, saves, dan retensi tidak tersedia di API TikTok).'
        : 'Login Kit dasar aktif; statistik pengikut & video Display API tidak tersedia.',
    });
  }

  if (extraManualLogs.length > 0) {
    const manItems = filteredItems.filter((i) => i.platformKey === 'manual');
    platformStatuses.push({
      key: 'manual',
      label: 'Catatan Manual',
      connected: false,
      accountName: `${extraManualLogs.length} entri tersimpan`,
      fetchedAt: null,
      followers: null,
      totalProfileContentCount: extraManualLogs.length,
      totalProfileViews: sumNullable(allItems.filter((i) => i.platformKey === 'manual').map((i) => i.views)).total,
      loadedPostCount: allItems.filter((i) => i.platformKey === 'manual').length,
      periodPostCount: manItems.length,
      periodViews: manItems.length > 0 ? sumNullable(manItems.map((i) => i.views)).total : 0,
      periodReach: null,
      periodLikes: manItems.length > 0 ? sumNullable(manItems.map((i) => i.likes)).total : 0,
      periodComments: manItems.length > 0 ? sumNullable(manItems.map((i) => i.comments)).total : 0,
      periodShares: null,
      periodSaves: null,
      avgRetentionPct: avgNullable(manItems.map((i) => i.retentionPct)),
      avgDurationSec: null,
      avgEngagementRatePct: avgNullable(manItems.map((i) => i.engagementRatePct)),
      metricAvailability: {
        views: true,
        reach: false,
        likes: true,
        comments: true,
        shares: false,
        saves: false,
        retention: manItems.some((i) => i.retentionPct !== null),
        duration: false,
      },
      scopeNote: 'Diinput manual dari menu Catat Hasil Tayang.',
    });
  }

  // 7. Period Comparison calculation
  const currViews = sumNullable(filteredItems.map((i) => i.views ?? i.reach));
  const prevViews = sumNullable(previousPeriodItems.map((i) => i.views ?? i.reach));
  const currInteractions = sumNullable(filteredItems.map((i) => i.engagementTotal));
  const prevInteractions = sumNullable(previousPeriodItems.map((i) => i.engagementTotal));
  const hasHistoricalComparison =
    period !== 'all' && filteredItems.length > 0 && previousPeriodItems.length > 0;

  const viewsDeltaPct =
    hasHistoricalComparison &&
    currViews.total !== null &&
    prevViews.total !== null &&
    prevViews.total > 0
      ? Math.round(((currViews.total - prevViews.total) / prevViews.total) * 1000) / 10
      : null;

  const interactionsDeltaPct =
    hasHistoricalComparison &&
    currInteractions.total !== null &&
    prevInteractions.total !== null &&
    prevInteractions.total > 0
      ? Math.round(((currInteractions.total - prevInteractions.total) / prevInteractions.total) * 1000) / 10
      : null;

  const periodComparison: PeriodComparisonSummary = {
    period,
    hasHistoricalComparison,
    currentCount: filteredItems.length,
    previousCount: previousPeriodItems.length,
    currentViews: currViews.total,
    previousViews: prevViews.total,
    viewsDeltaPct,
    currentInteractions: currInteractions.total,
    previousInteractions: prevInteractions.total,
    interactionsDeltaPct,
    currentAvgEngagementRatePct: avgNullable(filteredItems.map((i) => i.engagementRatePct)),
    previousAvgEngagementRatePct: avgNullable(previousPeriodItems.map((i) => i.engagementRatePct)),
    summaryNote:
      period === 'all'
        ? 'Menampilkan seluruh konten terbaru yang berhasil ditarik dari API platform (maks. 15 per platform) & catatan manual.'
        : hasHistoricalComparison
          ? `Membandingkan ${filteredItems.length} konten pada ${PERIOD_LABELS[period]} terakhir terhadap ${previousPeriodItems.length} konten pada ${PERIOD_LABELS[period]} sebelumnya.`
          : `Data konten pada periode pembanding (${PERIOD_LABELS[period]} sebelumnya) belum mencukupi dari snapshot API terbaru untuk menghitung delta antarperiode.`,
  };

  // 8. Global Totals (strictly preserving null vs 0)
  const followerTotals = sumNullable(platformStatuses.map((s) => s.followers));
  const reachTotals = sumNullable(filteredItems.map((i) => i.reach));
  const likesTotals = sumNullable(filteredItems.map((i) => i.likes));
  const commentsTotals = sumNullable(filteredItems.map((i) => i.comments));
  const sharesTotals = sumNullable(filteredItems.map((i) => i.shares));
  const savesTotals = sumNullable(filteredItems.map((i) => i.saves));
  const interactionTotals = sumNullable(filteredItems.map((i) => i.engagementTotal));

  const fetchedTimestamps = platformStatuses
    .map((s) => s.fetchedAt)
    .filter((v): v is string => Boolean(v))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

  const connectedPlatformCount = platformStatuses.filter((s) => s.connected).length;

  return {
    period,
    hasAnyData: connectedPlatformCount > 0 || allItems.length > 0,
    connectedPlatformCount,
    latestFetchedAt: fetchedTimestamps[0] || null,
    platformStatuses,
    allItems,
    filteredItems,
    topItems,
    evaluationItems,
    periodComparison,
    totals: {
      followers: followerTotals.total,
      followersKnownPlatforms: followerTotals.knownCount,
      periodViews: currViews.total,
      periodViewsKnownCount: currViews.knownCount,
      periodReach: reachTotals.total,
      periodInteractions: interactionTotals.total,
      periodLikes: likesTotals.total,
      periodComments: commentsTotals.total,
      periodShares: sharesTotals.total,
      periodSaves: savesTotals.total,
      avgRetentionPct: avgNullable(filteredItems.map((i) => i.retentionPct)),
      avgEngagementRatePct: avgNullable(filteredItems.map((i) => i.engagementRatePct)),
      contentCount: filteredItems.length,
    },
    apiCoverageNotices: Array.from(new Set(apiCoverageNotices)),
    manualEvaluationNotes: manualEvaluationNotes.slice(0, 8),
  };
}
