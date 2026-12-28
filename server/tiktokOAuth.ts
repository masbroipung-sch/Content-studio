import crypto from 'node:crypto';
import {
  deletePersistedSession,
  getPersistedSession,
  PERSISTENT_SESSION_TTL_MS,
  savePersistedSession,
} from './oauthSessionStore.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 menit
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = PERSISTENT_SESSION_TTL_MS; // 180 hari (tetap masuk sampai user putuskan sesi)

export const TIKTOK_AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
export const TIKTOK_TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
export const TIKTOK_USER_INFO_URL =
  'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url,follower_count,following_count,likes_count,video_count';
export const TIKTOK_VIDEO_LIST_URL =
  'https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,title,video_description,duration,cover_image_url,share_url,like_count,comment_count,share_count,view_count';
export const TIKTOK_BASIC_SCOPE = 'user.info.basic';
export const TIKTOK_FULL_SCOPE = 'user.info.basic,user.info.stats,video.list';
export const TIKTOK_SCOPE = TIKTOK_BASIC_SCOPE;

export function getTikTokRequestedScope(includeDisplayApi = false): string {
  return includeDisplayApi ? TIKTOK_FULL_SCOPE : TIKTOK_BASIC_SCOPE;
}

export const TIKTOK_STATE_COOKIE_NAME = 'tiktok_oauth_state_nonce';
export const TIKTOK_SESSION_COOKIE_NAME = 'tiktok_oauth_session';

interface PendingTikTokState {
  nonceHash: string;
  expiresAt: number;
}

export interface TikTokSessionEntry {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
  openId: string;
  grantedScopes: string[];
  expiresAt: number;
}

export interface TikTokProfileInfo {
  openId: string;
  displayName: string;
  avatarUrl: string;
  followerCount: number;
  followingCount: number;
  likesCount: number;
  videoCount: number;
}

export interface TikTokVideoMetric {
  id: string;
  title: string;
  description: string;
  coverImageUrl: string;
  publishedAt: string;
  durationSec: number;
  shareUrl: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
}

export interface TikTokDashboardPayload {
  profile: TikTokProfileInfo;
  videos: TikTokVideoMetric[];
  videoListAvailable: boolean;
  grantedScopes: string[];
  hasDisplayApiScopes: boolean;
  note: string | null;
  fetchedAt: string;
}

const globalStore = globalThis as typeof globalThis & {
  __tiktokPendingStates?: Map<string, PendingTikTokState>;
};

const pendingStates = (globalStore.__tiktokPendingStates ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getTikTokRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function isTikTokConfigured(): boolean {
  return Boolean(
    process.env['TIKTOK_CLIENT_KEY']?.trim() &&
      process.env['TIKTOK_CLIENT_SECRET']?.trim(),
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createTikTokOAuthState(): {
  state: string;
  nonce: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce };
}

export function consumeTikTokOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveTikTokSession(
  sessionId: string,
  accessToken: string,
  openId: string,
  expiresInSec?: number,
  grantedScopes: string[] = [],
  refreshToken = '',
  refreshExpiresInSec?: number,
): void {
  const now = Date.now();
  const accessTtlMs =
    typeof expiresInSec === 'number' && expiresInSec > 60
      ? expiresInSec * 1000
      : 86_400 * 1000;
  const sessionTtlMs =
    typeof refreshExpiresInSec === 'number' && refreshExpiresInSec > 86_400
      ? Math.max(refreshExpiresInSec * 1000, SESSION_TTL_MS)
      : SESSION_TTL_MS;

  savePersistedSession<TikTokSessionEntry>('tiktok', sessionId, {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: now + accessTtlMs - 60_000,
    openId,
    grantedScopes,
    expiresAt: now + sessionTtlMs,
  });
}

export function getTikTokSession(sessionId: string | undefined): TikTokSessionEntry | null {
  return getPersistedSession<TikTokSessionEntry>('tiktok', sessionId);
}

export function deleteTikTokSession(sessionId: string | undefined): void {
  deletePersistedSession('tiktok', sessionId);
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'tiktok' }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'tiktok',
        error: errorMessage || 'Autentikasi TikTok gagal.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Akun TikTok berhasil dihubungkan. Jendela ini akan tertutup otomatis.'
    : 'Autentikasi TikTok gagal. Anda dapat menutup jendela ini dan mencoba lagi.';

  return `<!doctype html>
<html lang="id">
  <head><meta charset="utf-8" /><title>OAuth Callback</title></head>
  <body>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

export function sanitizeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function formatTikTokOAuthError(
  error?: string,
  errorDescription?: string,
): string {
  const code = (error || '').trim().toLowerCase();
  if (code === 'scope') {
    return 'Scope TikTok yang diminta belum aktif di aplikasi/Sandbox Anda. Gunakan Login Kit dasar (user.info.basic) atau aktifkan Display API terlebih dahulu di TikTok Developer Portal.';
  }
  if (code === 'non_sandbox_target') {
    return 'Akun TikTok yang dipakai login belum terdaftar di Target Users Sandbox TikTok Developer Portal.';
  }
  if (code === 'access_denied') {
    return 'Izin akses TikTok dibatalkan oleh pengguna.';
  }
  return (
    errorDescription ||
    error ||
    'Validasi keamanan OAuth TikTok gagal atau kedaluwarsa.'
  );
}

export async function exchangeTikTokCode(
  code: string,
): Promise<{
  accessToken: string;
  refreshToken: string;
  openId: string;
  expiresInSec: number;
  refreshExpiresInSec: number;
  grantedScopes: string[];
}> {
  const clientKey = process.env['TIKTOK_CLIENT_KEY']?.trim() || '';
  const clientSecret = process.env['TIKTOK_CLIENT_SECRET']?.trim() || '';
  if (!clientKey || !clientSecret) {
    throw new Error('TIKTOK_CLIENT_KEY atau TIKTOK_CLIENT_SECRET belum dikonfigurasi.');
  }

  const tokenResp = await fetch(TIKTOK_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: getTikTokRedirectUri(),
    }),
  });

  const text = await tokenResp.text();
  let data: {
    access_token?: string;
    refresh_token?: string;
    open_id?: string;
    expires_in?: number;
    refresh_expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  } = {};
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Respons token TikTok tidak valid (HTTP ${tokenResp.status}).`);
  }

  if (!tokenResp.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || `Gagal menukar token TikTok (HTTP ${tokenResp.status}).`,
    );
  }

  const grantedScopes =
    typeof data.scope === 'string'
      ? data.scope
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    openId: data.open_id || '',
    expiresInSec: Number(data.expires_in || 86400),
    refreshExpiresInSec: Number(data.refresh_expires_in || 31536000),
    grantedScopes,
  };
}

async function ensureFreshTikTokAccessToken(
  sessionId: string,
  session: TikTokSessionEntry,
  forceRefresh = false,
): Promise<{ accessToken: string; grantedScopes: string[]; permanentlyRevoked: boolean }> {
  const needsRefresh =
    forceRefresh || (session.accessTokenExpiresAt > 0 && Date.now() >= session.accessTokenExpiresAt - 120_000);
  if (!needsRefresh || !session.refreshToken) {
    return {
      accessToken: session.accessToken,
      grantedScopes: session.grantedScopes,
      permanentlyRevoked: false,
    };
  }

  const clientKey = process.env['TIKTOK_CLIENT_KEY']?.trim() || '';
  const clientSecret = process.env['TIKTOK_CLIENT_SECRET']?.trim() || '';
  if (!clientKey || !clientSecret) {
    return {
      accessToken: session.accessToken,
      grantedScopes: session.grantedScopes,
      permanentlyRevoked: false,
    };
  }

  try {
    const resp = await fetch(TIKTOK_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      refresh_expires_in?: number;
      scope?: string;
      error?: string;
    };

    if (resp.ok && data.access_token) {
      const nextScopes =
        typeof data.scope === 'string' && data.scope.trim()
          ? data.scope
              .split(/[,\s]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : session.grantedScopes;
      const accessTtlMs = Number(data.expires_in || 86400) * 1000;
      const nextRefreshTtlMs =
        typeof data.refresh_expires_in === 'number' && data.refresh_expires_in > 86_400
          ? Math.max(data.refresh_expires_in * 1000, SESSION_TTL_MS)
          : SESSION_TTL_MS;

      session.accessToken = data.access_token;
      if (data.refresh_token) session.refreshToken = data.refresh_token;
      session.grantedScopes = nextScopes;
      session.accessTokenExpiresAt = Date.now() + accessTtlMs - 60_000;
      session.expiresAt = Date.now() + nextRefreshTtlMs;
      savePersistedSession<TikTokSessionEntry>('tiktok', sessionId, session);
      return {
        accessToken: session.accessToken,
        grantedScopes: session.grantedScopes,
        permanentlyRevoked: false,
      };
    }

    const errCode = (data.error || '').toLowerCase();
    if (errCode === 'invalid_grant' || errCode === 'invalid_token') {
      return {
        accessToken: session.accessToken,
        grantedScopes: session.grantedScopes,
        permanentlyRevoked: true,
      };
    }
  } catch {
    // Transient network error: keep session intact
  }

  return {
    accessToken: session.accessToken,
    grantedScopes: session.grantedScopes,
    permanentlyRevoked: false,
  };
}

export async function fetchTikTokDashboardForSession(
  sessionId: string,
  session: TikTokSessionEntry,
): Promise<TikTokDashboardPayload> {
  const refreshed = await ensureFreshTikTokAccessToken(sessionId, session, false);
  try {
    return await fetchTikTokDashboard(refreshed.accessToken, refreshed.grantedScopes);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401 && session.refreshToken) {
      const retry = await ensureFreshTikTokAccessToken(sessionId, session, true);
      if (retry.accessToken !== refreshed.accessToken) {
        return await fetchTikTokDashboard(retry.accessToken, retry.grantedScopes);
      }
      if (retry.permanentlyRevoked) {
        (err as Error & { revoked?: boolean }).revoked = true;
      }
    }
    throw err;
  }
}

export async function fetchTikTokDashboard(
  accessToken: string,
  grantedScopes: string[] = [],
): Promise<TikTokDashboardPayload> {
  type UserInfoResp = {
    data?: {
      user?: {
        open_id?: string;
        display_name?: string;
        avatar_url?: string;
        follower_count?: number;
        following_count?: number;
        likes_count?: number;
        video_count?: number;
      };
    };
    error?: { code?: string; message?: string };
  };

  const scopeUnknown = grantedScopes.length === 0;
  const hasStatsScope = scopeUnknown || grantedScopes.includes('user.info.stats');
  const hasVideoScope = scopeUnknown || grantedScopes.includes('video.list');
  const basicUserInfoUrl =
    'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url';

  let statsNote: string | null = null;
  let userResp = await fetch(hasStatsScope ? TIKTOK_USER_INFO_URL : basicUserInfoUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (userResp.status === 401) {
    const err = new Error('Sesi TikTok sudah berakhir. Silakan hubungkan ulang TikTok.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }

  let userJson = (await userResp.json().catch(() => ({}))) as UserInfoResp;

  if (!hasStatsScope) {
    if (!userResp.ok || (userJson.error?.code && userJson.error.code !== 'ok')) {
      const msg =
        userJson.error?.message ||
        `Gagal memuat profil dasar TikTok (HTTP ${userResp.status}).`;
      const err = new Error(msg);
      (err as Error & { status?: number }).status = userResp.status === 401 ? 401 : 400;
      throw err;
    }
    statsNote =
      'Akun TikTok terhubung lewat Login Kit (user.info.basic). Statistik followers, total suka, dan daftar video memerlukan izin Display API (user.info.stats, video.list) yang belum aktif di Sandbox Anda.';
  } else if (!userResp.ok || (userJson.error?.code && userJson.error.code !== 'ok')) {
    // Fallback to user.info.basic if user.info.stats scope wasn't granted
    const basicResp = await fetch(basicUserInfoUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (basicResp.status === 401) {
      const err = new Error('Sesi TikTok sudah berakhir. Silakan hubungkan ulang TikTok.');
      (err as Error & { status?: number }).status = 401;
      throw err;
    }
    const basicJson = (await basicResp.json().catch(() => ({}))) as UserInfoResp;
    if (basicResp.ok && (!basicJson.error?.code || basicJson.error.code === 'ok')) {
      userResp = basicResp;
      userJson = basicJson;
      statsNote =
        'Profil dasar TikTok berhasil dimuat. Statistik followers & suka memerlukan scope user.info.stats dari Display API.';
    } else {
      const msg =
        userJson.error?.message ||
        basicJson.error?.message ||
        `Gagal memuat profil TikTok (HTTP ${userResp.status}).`;
      const err = new Error(msg);
      (err as Error & { status?: number }).status = userResp.status === 401 ? 401 : 400;
      throw err;
    }
  }

  const u = userJson.data?.user || {};
  const profile: TikTokProfileInfo = {
    openId: String(u.open_id || ''),
    displayName: String(u.display_name || 'Akun TikTok'),
    avatarUrl: sanitizeHttpsUrl(u.avatar_url),
    followerCount: Number(u.follower_count || 0),
    followingCount: Number(u.following_count || 0),
    likesCount: Number(u.likes_count || 0),
    videoCount: Number(u.video_count || 0),
  };

  // 2. Recent video list (Display API)
  let videos: TikTokVideoMetric[] = [];
  let videoListAvailable = false;
  let note: string | null = statsNote;

  if (hasVideoScope) {
    try {
      const videoResp = await fetch(TIKTOK_VIDEO_LIST_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ max_count: 15 }),
      });

      if (videoResp.status === 401) {
        const err = new Error('Sesi TikTok sudah berakhir. Silakan hubungkan ulang TikTok.');
        (err as Error & { status?: number }).status = 401;
        throw err;
      }

      const videoJson = (await videoResp.json().catch(() => ({}))) as {
        data?: {
          videos?: Array<{
            id?: string;
            create_time?: number;
            title?: string;
            video_description?: string;
            duration?: number;
            cover_image_url?: string;
            share_url?: string;
            like_count?: number;
            comment_count?: number;
            share_count?: number;
            view_count?: number;
          }>;
        };
        error?: { code?: string; message?: string };
      };

      if (videoResp.ok && (!videoJson.error?.code || videoJson.error.code === 'ok')) {
        videos = (videoJson.data?.videos || [])
          .filter((v) => Boolean(v.id))
          .map((v) => {
            const ts = Number(v.create_time || 0);
            const publishedAt = ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
            const desc = String(v.video_description || '');
            const title = String(v.title || desc || 'Video TikTok').trim();
            return {
              id: String(v.id),
              title,
              description: desc,
              coverImageUrl: sanitizeHttpsUrl(v.cover_image_url),
              publishedAt,
              durationSec: Number(v.duration || 0),
              shareUrl: sanitizeHttpsUrl(v.share_url),
              viewCount: Number(v.view_count || 0),
              likeCount: Number(v.like_count || 0),
              commentCount: Number(v.comment_count || 0),
              shareCount: Number(v.share_count || 0),
            };
          });
        videoListAvailable = true;
      } else {
        note =
          statsNote ||
          videoJson.error?.message ||
          'Daftar video TikTok belum tersedia. Pastikan scope video.list sudah aktif di TikTok Developer Portal.';
      }
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        throw err;
      }
      note =
        statsNote ||
        'Profil TikTok terhubung, namun daftar video belum bisa dimuat saat ini.';
    }
  }

  return {
    profile,
    videos,
    videoListAvailable,
    grantedScopes,
    hasDisplayApiScopes:
      grantedScopes.includes('user.info.stats') || grantedScopes.includes('video.list'),
    note,
    fetchedAt: new Date().toISOString(),
  };
}
