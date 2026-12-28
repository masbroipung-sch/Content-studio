import {
  getInstagramSession,
  INSTAGRAM_SESSION_COOKIE_NAME,
  type InstagramSessionEntry,
} from './instagramOAuth.ts';
import {
  getTikTokSession,
  TIKTOK_SESSION_COOKIE_NAME,
  type TikTokSessionEntry,
} from './tiktokOAuth.ts';
import {
  getYouTubeSession,
  YOUTUBE_SESSION_COOKIE_NAME,
  type YouTubeSessionEntry,
} from './youtubeOAuth.ts';

export type PublishingPlatformKey = 'instagram_reels' | 'tiktok' | 'youtube_shorts';
export type PublishingModeKey = 'auto' | 'manual_handoff' | 'simulated';

export interface PlatformCapabilityPayload {
  platform: PublishingPlatformKey;
  label: string;
  connected: boolean;
  canAutoPublish: boolean;
  recommendedMode: PublishingModeKey;
  grantedScopes: string[];
  requiredScopes: string[];
  transportNote: string;
  reason: string;
}

export interface PublishingCapabilitiesResponse {
  checkedAt: string;
  storagePolicy: 'local_first_no_cloud_storage';
  platforms: PlatformCapabilityPayload[];
}

function readCookieString(cookies: Record<string, unknown> | undefined, name: string): string | undefined {
  const val = cookies?.[name];
  return typeof val === 'string' && val.trim().length > 0 ? val : undefined;
}

function normalizeScopes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((s) => s.trim());
}

/**
 * Inspects existing encrypted OAuth sessions without modifying any OAuth flow,
 * without touching analytics logic, and without exposing any tokens to clients.
 */
export function buildPublishingCapabilities(
  cookies: Record<string, unknown> | undefined,
): PublishingCapabilitiesResponse {
  const igSession = getInstagramSession(
    readCookieString(cookies, INSTAGRAM_SESSION_COOKIE_NAME),
  ) as (InstagramSessionEntry & { grantedScopes?: string[] }) | null;

  const ttSession = getTikTokSession(
    readCookieString(cookies, TIKTOK_SESSION_COOKIE_NAME),
  ) as TikTokSessionEntry | null;

  const ytSession = getYouTubeSession(
    readCookieString(cookies, YOUTUBE_SESSION_COOKIE_NAME),
  ) as (YouTubeSessionEntry & { grantedScopes?: string[] }) | null;

  // --- Instagram Reels ---
  const igGranted = igSession
    ? normalizeScopes(igSession.grantedScopes).length > 0
      ? normalizeScopes(igSession.grantedScopes)
      : igSession.mode === 'facebook'
      ? ['instagram_basic', 'pages_show_list']
      : ['instagram_business_basic', 'instagram_business_manage_insights']
    : [];
  const igHasPublishScope = igGranted.some(
    (s) => s === 'instagram_business_content_publish' || s === 'instagram_content_publish',
  );
  const instagramCapability: PlatformCapabilityPayload = {
    platform: 'instagram_reels',
    label: 'Instagram Reels',
    connected: Boolean(igSession),
    canAutoPublish: false, // Meta Graph API requires public HTTPS video_url (unavailable without Cloud Storage)
    recommendedMode: 'manual_handoff',
    grantedScopes: igGranted,
    requiredScopes: ['instagram_business_content_publish', 'public_https_video_url'],
    transportNote:
      'Meta Graph API memerlukan URL video HTTPS publik. Tanpa Firebase Storage / hosting video publik, jalur default adalah Manual Handoff.',
    reason: !igSession
      ? 'Akun Instagram belum terhubung pada sesi browser ini. Gunakan Manual Handoff atau hubungkan melalui menu Performa.'
      : igHasPublishScope
      ? 'Izin publish terdeteksi, namun publikasi otomatis Instagram membutuhkan URL video HTTPS publik sehingga tetap diarahkan ke Manual Handoff.'
      : 'Koneksi Instagram existing aktif untuk analitik (read-only). Tanpa izin publish dan URL video publik, gunakan Manual Handoff.',
  };

  // --- TikTok ---
  const ttGranted = ttSession ? normalizeScopes(ttSession.grantedScopes) : [];
  const ttHasPublishScope = ttGranted.some(
    (s) => s === 'video.publish' || s === 'video.upload',
  );
  const tiktokCapability: PlatformCapabilityPayload = {
    platform: 'tiktok',
    label: 'TikTok',
    connected: Boolean(ttSession),
    canAutoPublish: Boolean(ttSession && ttHasPublishScope),
    recommendedMode: ttSession && ttHasPublishScope ? 'auto' : 'manual_handoff',
    grantedScopes: ttGranted,
    requiredScopes: ['video.publish'],
    transportNote:
      'Jika izin video.publish aktif di TikTok Developer App, adapter direct FILE_UPLOAD (streaming biner, bukan Base64 JSON) dapat diaktifkan secara opt-in.',
    reason: !ttSession
      ? 'Akun TikTok belum terhubung pada sesi browser ini. Gunakan Manual Handoff atau hubungkan melalui menu Performa.'
      : ttHasPublishScope
      ? 'Izin publish TikTok terdeteksi. Adapter direct FILE_UPLOAD siap diaktifkan secara opt-in (default tetap meminta konfirmasi sebelum kirim).'
      : 'Koneksi TikTok existing aktif untuk profil/analitik (read-only). Izin video.publish belum diberikan, sehingga jalur default adalah Manual Handoff.',
  };

  // --- YouTube Shorts ---
  const ytGranted = ytSession
    ? normalizeScopes(ytSession.grantedScopes).length > 0
      ? normalizeScopes(ytSession.grantedScopes)
      : ['youtube.readonly', 'yt-analytics.readonly']
    : [];
  const ytHasUploadScope = ytGranted.some(
    (s) =>
      s === 'youtube.upload' ||
      s === 'https://www.googleapis.com/auth/youtube.upload',
  );
  const youtubeCapability: PlatformCapabilityPayload = {
    platform: 'youtube_shorts',
    label: 'YouTube Shorts',
    connected: Boolean(ytSession),
    canAutoPublish: Boolean(ytSession && ytHasUploadScope),
    recommendedMode: ytSession && ytHasUploadScope ? 'auto' : 'manual_handoff',
    grantedScopes: ytGranted,
    requiredScopes: ['https://www.googleapis.com/auth/youtube.upload'],
    transportNote:
      'YouTube Data API v3 mendukung resumable upload biner langsung (tanpa Firebase Storage) bila izin youtube.upload diaktifkan.',
    reason: !ytSession
      ? 'Akun YouTube belum terhubung pada sesi browser ini. Gunakan Manual Handoff atau hubungkan melalui menu Performa.'
      : ytHasUploadScope
      ? 'Izin youtube.upload terdeteksi. Jalur resumable upload langsung siap digunakan secara opt-in tanpa penyimpanan video cloud.'
      : 'Koneksi YouTube existing aktif untuk analitik (read-only). Izin youtube.upload belum diberikan, sehingga jalur default adalah Manual Handoff.',
  };

  return {
    checkedAt: new Date().toISOString(),
    storagePolicy: 'local_first_no_cloud_storage',
    platforms: [instagramCapability, tiktokCapability, youtubeCapability],
  };
}

export function isValidPublishingPlatform(raw: unknown): raw is PublishingPlatformKey {
  return raw === 'instagram_reels' || raw === 'tiktok' || raw === 'youtube_shorts';
}

export function checkDirectUploadEligibility(
  cookies: Record<string, unknown> | undefined,
  platform: PublishingPlatformKey,
): {
  eligible: boolean;
  platform: PublishingPlatformKey;
  recommendedMode: PublishingModeKey;
  uploadProtocol: 'resumable_binary_stream' | 'tiktok_file_upload_stream' | 'manual_handoff';
  reason: string;
} {
  const caps = buildPublishingCapabilities(cookies);
  const entry = caps.platforms.find((p) => p.platform === platform);
  if (!entry || !entry.canAutoPublish) {
    return {
      eligible: false,
      platform,
      recommendedMode: 'manual_handoff',
      uploadProtocol: 'manual_handoff',
      reason:
        entry?.reason ||
        'Platform belum mendukung publikasi otomatis tanpa izin publish tambahan.',
    };
  }

  return {
    eligible: true,
    platform,
    recommendedMode: 'auto',
    uploadProtocol:
      platform === 'youtube_shorts' ? 'resumable_binary_stream' : 'tiktok_file_upload_stream',
    reason: entry.reason,
  };
}
