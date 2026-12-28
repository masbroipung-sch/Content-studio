import crypto from 'node:crypto';
import { getAppUrl, sanitizeHttpsUrl } from './tiktokOAuth.ts';
import {
  deletePersistedSession,
  getPersistedSession,
  PERSISTENT_SESSION_TTL_MS,
  savePersistedSession,
} from './oauthSessionStore.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 menit
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = PERSISTENT_SESSION_TTL_MS; // 180 hari (tetap masuk sampai user putuskan sesi)

export const YOUTUBE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const YOUTUBE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const YOUTUBE_SCOPE =
  'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';

export const YOUTUBE_STATE_COOKIE_NAME = 'youtube_oauth_state_nonce';
export const YOUTUBE_SESSION_COOKIE_NAME = 'youtube_oauth_session';

interface PendingYouTubeState {
  nonceHash: string;
  codeVerifier: string;
  expiresAt: number;
}

export interface YouTubeSessionEntry {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
  expiresAt: number;
}

export interface YouTubeServerChannelInfo {
  id: string;
  title: string;
  customUrl: string;
  thumbnailUrl: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  uploadsPlaylistId: string;
}

export interface YouTubeServerVideoMetric {
  id: string;
  title: string;
  thumbnailUrl: string;
  publishedAt: string;
  durationSec: number;
  isShortCandidate: boolean;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  avgViewDurationSec: number | null;
  avgViewPercentage: number | null;
  estimatedMinutesWatched: number | null;
  url: string;
}

export interface YouTubeServerDashboardData {
  channel: YouTubeServerChannelInfo;
  videos: YouTubeServerVideoMetric[];
  analyticsAvailable: boolean;
  analyticsNote: string | null;
  avgRetentionPct: number | null;
  totalRecentViews: number;
  fetchedAt: string;
}

const globalStore = globalThis as typeof globalThis & {
  __youtubePendingStates?: Map<string, PendingYouTubeState>;
};

const pendingStates = (globalStore.__youtubePendingStates ??= new Map());

export function getYouTubeRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function isYouTubeOAuthConfigured(): boolean {
  return Boolean(
    process.env['YOUTUBE_CLIENT_ID']?.trim() &&
      process.env['YOUTUBE_CLIENT_SECRET']?.trim(),
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto
    .createHash('sha256')
    .update(value, 'utf8')
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function hasYouTubePendingState(incomingState: string | undefined): boolean {
  if (!incomingState) return false;
  return pendingStates.has(incomingState);
}

export function createYouTubeOAuthState(): {
  state: string;
  nonce: string;
  codeChallenge: string;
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
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = sha256Base64Url(codeVerifier);

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce, codeChallenge };
}

export function consumeYouTubeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; codeVerifier?: string } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const matches =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  return matches ? { valid: true, codeVerifier: entry.codeVerifier } : { valid: false };
}

export function saveYouTubeSession(
  sessionId: string,
  accessToken: string,
  refreshToken: string,
  expiresInSec?: number,
): void {
  const now = Date.now();
  const tokenTtlMs =
    typeof expiresInSec === 'number' && expiresInSec > 60
      ? expiresInSec * 1000
      : 3600 * 1000;

  savePersistedSession<YouTubeSessionEntry>('youtube', sessionId, {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: now + tokenTtlMs - 60_000,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getYouTubeSession(
  sessionId: string | undefined,
): YouTubeSessionEntry | null {
  return getPersistedSession<YouTubeSessionEntry>('youtube', sessionId);
}

export function deleteYouTubeSession(sessionId: string | undefined): void {
  deletePersistedSession('youtube', sessionId);
}

export function renderYouTubeCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'youtube' }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'youtube',
        error: errorMessage || 'Autentikasi YouTube gagal.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Akun YouTube berhasil dihubungkan. Jendela ini akan tertutup otomatis.'
    : 'Autentikasi YouTube gagal. Anda dapat menutup jendela ini dan mencoba lagi.';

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

export async function exchangeYouTubeCode(
  code: string,
  codeVerifier: string,
): Promise<{ accessToken: string; refreshToken: string; expiresInSec: number }> {
  const clientId = process.env['YOUTUBE_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['YOUTUBE_CLIENT_SECRET']?.trim() || '';
  if (!clientId || !clientSecret) {
    throw new Error('YOUTUBE_CLIENT_ID atau YOUTUBE_CLIENT_SECRET belum dikonfigurasi.');
  }

  const tokenResp = await fetch(YOUTUBE_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: getYouTubeRedirectUri(),
    }),
  });

  const data = (await tokenResp.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!tokenResp.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Gagal menukar token Google YouTube (HTTP ${tokenResp.status}).`,
    );
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresInSec: Number(data.expires_in || 3600),
  };
}

async function ensureFreshAccessToken(
  sessionId: string,
  session: YouTubeSessionEntry,
  forceRefresh = false,
): Promise<{ accessToken: string; permanentlyRevoked: boolean }> {
  if (!forceRefresh && Date.now() < session.accessTokenExpiresAt - 120_000) {
    return { accessToken: session.accessToken, permanentlyRevoked: false };
  }
  if (!session.refreshToken) {
    return { accessToken: session.accessToken, permanentlyRevoked: false };
  }

  const clientId = process.env['YOUTUBE_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['YOUTUBE_CLIENT_SECRET']?.trim() || '';
  if (!clientId || !clientSecret) {
    return { accessToken: session.accessToken, permanentlyRevoked: false };
  }

  try {
    const resp = await fetch(YOUTUBE_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: session.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
    };
    if (resp.ok && data.access_token) {
      session.accessToken = data.access_token;
      if (data.refresh_token) session.refreshToken = data.refresh_token;
      session.accessTokenExpiresAt = Date.now() + Number(data.expires_in || 3600) * 1000 - 60_000;
      session.expiresAt = Date.now() + SESSION_TTL_MS;
      if (sessionId) {
        savePersistedSession<YouTubeSessionEntry>('youtube', sessionId, session);
      }
      return { accessToken: session.accessToken, permanentlyRevoked: false };
    }
    if ((data.error || '').toLowerCase() === 'invalid_grant') {
      return { accessToken: session.accessToken, permanentlyRevoked: true };
    }
  } catch {
    // Keep existing token and let the API call report transient status
  }
  return { accessToken: session.accessToken, permanentlyRevoked: false };
}

function parseIsoDurationToSeconds(iso: string): number {
  const match = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

async function fetchGoogleJson<T>(url: string, accessToken: string): Promise<T> {
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  const json = (await resp.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!resp.ok) {
    const message =
      json?.error?.message || `Permintaan YouTube API gagal (HTTP ${resp.status}).`;
    const err = new Error(message);
    (err as Error & { status?: number }).status = resp.status;
    throw err;
  }
  return json;
}

export async function fetchYouTubeDashboardForSession(
  session: YouTubeSessionEntry,
  sessionId = '',
): Promise<YouTubeServerDashboardData> {
  const refreshed = await ensureFreshAccessToken(sessionId, session, false);
  let accessToken = refreshed.accessToken;

  type ChannelApiResp = {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: {
          medium?: { url?: string };
          default?: { url?: string };
        };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
      contentDetails?: {
        relatedPlaylists?: { uploads?: string };
      };
    }>;
  };

  let chData: ChannelApiResp;
  try {
    chData = await fetchGoogleJson<ChannelApiResp>(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
      accessToken,
    );
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401 && session.refreshToken) {
      const retry = await ensureFreshAccessToken(sessionId, session, true);
      if (retry.accessToken !== accessToken) {
        accessToken = retry.accessToken;
        chData = await fetchGoogleJson<ChannelApiResp>(
          'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
          accessToken,
        );
      } else {
        if (retry.permanentlyRevoked) {
          (err as Error & { revoked?: boolean }).revoked = true;
        }
        throw err;
      }
    } else {
      throw err;
    }
  }
  const chItem = chData.items?.[0];
  if (!chItem?.id) {
    const err = new Error(
      'Akun Google ini belum memiliki channel YouTube. Buat channel YouTube terlebih dahulu atau pilih akun lain.',
    );
    (err as Error & { status?: number }).status = 404;
    throw err;
  }

  const channel: YouTubeServerChannelInfo = {
    id: chItem.id,
    title: chItem.snippet?.title || 'Channel YouTube',
    customUrl: chItem.snippet?.customUrl || '',
    thumbnailUrl: sanitizeHttpsUrl(
      chItem.snippet?.thumbnails?.medium?.url || chItem.snippet?.thumbnails?.default?.url,
    ),
    subscriberCount: Number(chItem.statistics?.subscriberCount || 0),
    viewCount: Number(chItem.statistics?.viewCount || 0),
    videoCount: Number(chItem.statistics?.videoCount || 0),
    uploadsPlaylistId: chItem.contentDetails?.relatedPlaylists?.uploads || '',
  };

  let videos: YouTubeServerVideoMetric[] = [];
  if (channel.uploadsPlaylistId) {
    type PlaylistItemsResp = {
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    };
    const plResp = await fetchGoogleJson<PlaylistItemsResp>(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(channel.uploadsPlaylistId)}&maxResults=15`,
      accessToken,
    );
    const ids = (plResp.items || [])
      .map((i) => i.contentDetails?.videoId)
      .filter((id): id is string => Boolean(id));

    if (ids.length > 0) {
      type VideosResp = {
        items?: Array<{
          id?: string;
          snippet?: {
            title?: string;
            publishedAt?: string;
            thumbnails?: {
              medium?: { url?: string };
              high?: { url?: string };
              default?: { url?: string };
            };
          };
          contentDetails?: { duration?: string };
          statistics?: {
            viewCount?: string;
            likeCount?: string;
            commentCount?: string;
          };
        }>;
      };
      const vResp = await fetchGoogleJson<VideosResp>(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${encodeURIComponent(ids.join(','))}`,
        accessToken,
      );

      videos = (vResp.items || [])
        .filter((v) => Boolean(v.id))
        .map((v) => {
          const durationSec = parseIsoDurationToSeconds(v.contentDetails?.duration || '');
          const isShortCandidate = durationSec > 0 && durationSec <= 180;
          const id = v.id || '';
          return {
            id,
            title: v.snippet?.title || 'Video YouTube',
            thumbnailUrl: sanitizeHttpsUrl(
              v.snippet?.thumbnails?.medium?.url ||
                v.snippet?.thumbnails?.high?.url ||
                v.snippet?.thumbnails?.default?.url,
            ),
            publishedAt: (v.snippet?.publishedAt || '').slice(0, 10),
            durationSec,
            isShortCandidate,
            viewCount: Number(v.statistics?.viewCount || 0),
            likeCount: Number(v.statistics?.likeCount || 0),
            commentCount: Number(v.statistics?.commentCount || 0),
            avgViewDurationSec: null,
            avgViewPercentage: null,
            estimatedMinutesWatched: null,
            url: isShortCandidate
              ? `https://www.youtube.com/shorts/${id}`
              : `https://www.youtube.com/watch?v=${id}`,
          };
        });
    }
  }

  let analyticsAvailable = false;
  let analyticsNote: string | null = null;
  if (videos.length > 0) {
    try {
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
      const filters = `video==${videos.map((v) => v.id).join(',')}`;
      const url =
        'https://youtubeanalytics.googleapis.com/v2/reports' +
        `?ids=channel==MINE&startDate=${startDate}&endDate=${endDate}` +
        '&metrics=estimatedMinutesWatched,averageViewDuration,averageViewPercentage' +
        `&dimensions=video&filters=${encodeURIComponent(filters)}`;
      type AnalyticsResp = { rows?: Array<[string, number, number, number]> };
      const aData = await fetchGoogleJson<AnalyticsResp>(url, accessToken);
      const byVideo = new Map<string, { mins: number; dur: number; pct: number }>();
      for (const row of aData.rows || []) {
        byVideo.set(row[0], {
          mins: Number(row[1] || 0),
          dur: Number(row[2] || 0),
          pct: Number(row[3] || 0),
        });
      }
      if (byVideo.size > 0) {
        analyticsAvailable = true;
        videos = videos.map((v) => {
          const hit = byVideo.get(v.id);
          if (!hit) return v;
          return {
            ...v,
            estimatedMinutesWatched: Math.round(hit.mins),
            avgViewDurationSec: Math.round(hit.dur),
            avgViewPercentage: Math.round(hit.pct * 10) / 10,
          };
        });
      } else {
        analyticsNote =
          'Data retensi 90 hari terakhir belum tersedia untuk video terbaru ini (YouTube membutuhkan 24–48 jam untuk mengolah analitik).';
      }
    } catch {
      analyticsNote =
        'Statistik channel & video berhasil dimuat. Agar metrik retensi & durasi tonton ikut muncul, pastikan YouTube Analytics API juga aktif di proyek Educontent.';
    }
  }

  const retentionList = videos
    .map((v) => v.avgViewPercentage)
    .filter((n): n is number => n !== null);
  const avgRetentionPct =
    retentionList.length > 0
      ? Math.round(
          (retentionList.reduce((sum, n) => sum + n, 0) / retentionList.length) * 10,
        ) / 10
      : null;

  return {
    channel,
    videos,
    analyticsAvailable,
    analyticsNote,
    avgRetentionPct,
    totalRecentViews: videos.reduce((sum, v) => sum + v.viewCount, 0),
    fetchedAt: new Date().toISOString(),
  };
}
