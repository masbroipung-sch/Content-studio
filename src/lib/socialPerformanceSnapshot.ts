import type { InstagramDashboardPayload } from './instagramClient';
import type { TikTokDashboardPayload } from './tiktokClient';
import type { YouTubeDashboardData } from './youtubeClient';

export interface CompactPostMetric {
  platform: 'YouTube' | 'YouTube Shorts' | 'Instagram Reels' | 'TikTok';
  title: string;
  views: number;
  likes: number;
  comments: number;
  retentionPct: number | null;
  durationSec: number | null;
  publishedAt: string;
}

export interface CompactAccountOverview {
  platform: 'YouTube' | 'Instagram' | 'TikTok';
  accountName: string;
  followers: number;
  totalViews: number;
  contentCount: number;
  avgRetentionPct: number | null;
  note: string;
}

export interface LinkedPerformanceSummary {
  hasAnyData: boolean;
  connectedAccounts: CompactAccountOverview[];
  topPosts: CompactPostMetric[];
  underperformingPosts: CompactPostMetric[];
  manualEvaluationNotes: string[];
}

export interface StoredSocialLogItem {
  id: string;
  title: string;
  platform: 'YouTube Shorts' | 'Instagram Reels' | 'TikTok';
  publishedDate: string;
  postUrl: string;
  views: number;
  likes: number;
  comments: number;
  avgRetentionPct: number | null;
  note: string;
}

export interface StoredSocialSnapshots {
  youtube: YouTubeDashboardData | null;
  instagram: InstagramDashboardPayload | null;
  tiktok: TikTokDashboardPayload | null;
}

export function loadStoredSocialSnapshots(uid: string | undefined): StoredSocialSnapshots {
  try {
    const raw = localStorage.getItem(`educontent_social_snapshot_${uid || 'default'}`);
    if (!raw) return { youtube: null, instagram: null, tiktok: null };
    const parsed = JSON.parse(raw) as Partial<StoredSocialSnapshots>;
    return {
      youtube: parsed?.youtube ?? null,
      instagram: parsed?.instagram ?? null,
      tiktok: parsed?.tiktok ?? null,
    };
  } catch {
    return { youtube: null, instagram: null, tiktok: null };
  }
}

export function loadStoredSocialLogs(uid: string | undefined): StoredSocialLogItem[] {
  try {
    const raw = localStorage.getItem(`educontent_social_logs_${uid || 'default'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildLinkedPerformanceSummary({
  ytData,
  igData,
  ttData,
  manualLogs = [],
}: {
  ytData?: YouTubeDashboardData | null;
  igData?: InstagramDashboardPayload | null;
  ttData?: TikTokDashboardPayload | null;
  manualLogs?: StoredSocialLogItem[];
}): LinkedPerformanceSummary {
  const connectedAccounts: CompactAccountOverview[] = [];
  const allPosts: CompactPostMetric[] = [];
  const manualEvaluationNotes: string[] = [];

  if (ytData) {
    const retentions = ytData.videos
      .map((v) => v.avgViewPercentage)
      .filter((r): r is number => typeof r === 'number' && Number.isFinite(r));
    const avgRetentionPct =
      retentions.length > 0
        ? Math.round(retentions.reduce((sum, r) => sum + r, 0) / retentions.length)
        : null;

    connectedAccounts.push({
      platform: 'YouTube',
      accountName: ytData.channel.title || 'Channel YouTube',
      followers: ytData.channel.subscriberCount || 0,
      totalViews: ytData.channel.viewCount || 0,
      contentCount: Math.max(ytData.channel.videoCount || 0, ytData.videos.length),
      avgRetentionPct,
      note: ytData.analyticsAvailable
        ? 'Statistik video & retensi YouTube Analytics aktif.'
        : 'Statistik dasar channel & video aktif.',
    });

    for (const v of ytData.videos) {
      allPosts.push({
        platform: v.isShortCandidate ? 'YouTube Shorts' : 'YouTube',
        title: v.title,
        views: v.viewCount,
        likes: v.likeCount,
        comments: v.commentCount,
        retentionPct: v.avgViewPercentage,
        durationSec: v.durationSec,
        publishedAt: v.publishedAt,
      });
    }
  }

  if (igData) {
    let igTotalViews = 0;
    for (const item of igData.media) {
      const views = item.viewsCount ?? item.reachCount ?? 0;
      igTotalViews += views;
      allPosts.push({
        platform: 'Instagram Reels',
        title: item.caption || 'Postingan Instagram',
        views,
        likes: item.likeCount,
        comments: item.commentsCount,
        retentionPct: null,
        durationSec: null,
        publishedAt: item.publishedAt,
      });
    }

    connectedAccounts.push({
      platform: 'Instagram',
      accountName: igData.profile.username ? `@${igData.profile.username}` : 'Akun Instagram',
      followers: igData.profile.followersCount || 0,
      totalViews: igTotalViews,
      contentCount: Math.max(igData.profile.mediaCount || 0, igData.media.length),
      avgRetentionPct: null,
      note: igData.insightsAvailable
        ? 'Metrik tayangan/jangkauan Insights aktif.'
        : 'Data profil & like/komentar postingan aktif (metrik tayangan detail terbatas oleh izin Meta).',
    });
  }

  if (ttData) {
    let ttTotalViews = 0;
    for (const item of ttData.videos) {
      ttTotalViews += item.viewCount;
      allPosts.push({
        platform: 'TikTok',
        title: item.title || 'Video TikTok',
        views: item.viewCount,
        likes: item.likeCount,
        comments: item.commentCount,
        retentionPct: null,
        durationSec: item.durationSec,
        publishedAt: item.publishedAt,
      });
    }

    connectedAccounts.push({
      platform: 'TikTok',
      accountName: ttData.profile.displayName || 'Akun TikTok',
      followers: ttData.profile.followerCount || 0,
      totalViews: ttTotalViews,
      contentCount: Math.max(ttData.profile.videoCount || 0, ttData.videos.length),
      avgRetentionPct: null,
      note: ttData.hasDisplayApiScopes
        ? 'Profil & statistik video Display API aktif.'
        : 'Login Kit profil aktif (daftar video detail membutuhkan izin Display API tambahan).',
    });
  }

  for (const log of manualLogs.slice(0, 12)) {
    allPosts.push({
      platform: log.platform,
      title: log.title,
      views: log.views,
      likes: log.likes,
      comments: log.comments,
      retentionPct: log.avgRetentionPct,
      durationSec: null,
      publishedAt: log.publishedDate,
    });
    if (log.note.trim()) {
      manualEvaluationNotes.push(`[${log.platform} · ${log.title}]: ${log.note.trim()}`);
    }
  }

  const rankedByScore = [...allPosts].sort((a, b) => {
    const scoreA = a.views + a.likes * 10 + a.comments * 20;
    const scoreB = b.views + b.likes * 10 + b.comments * 20;
    return scoreB - scoreA;
  });

  const topPosts = rankedByScore.slice(0, 7);
  const underperformingPosts =
    rankedByScore.length > 3
      ? rankedByScore.slice(-Math.min(5, Math.floor(rankedByScore.length / 2))).reverse()
      : [];

  return {
    hasAnyData: connectedAccounts.length > 0 || allPosts.length > 0,
    connectedAccounts,
    topPosts,
    underperformingPosts,
    manualEvaluationNotes: manualEvaluationNotes.slice(0, 6),
  };
}
