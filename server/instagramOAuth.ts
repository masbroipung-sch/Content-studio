import crypto from 'node:crypto';
import { getAppUrl } from './tiktokOAuth.ts';
import {
  deletePersistedSession,
  getPersistedSession,
  PERSISTENT_SESSION_TTL_MS,
  savePersistedSession,
} from './oauthSessionStore.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 menit
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = PERSISTENT_SESSION_TTL_MS; // 180 hari (tetap masuk sampai user putuskan sesi)

export const INSTAGRAM_AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize';
export const INSTAGRAM_TOKEN_URL = 'https://api.instagram.com/oauth/access_token';
export const INSTAGRAM_LONG_LIVED_URL = 'https://graph.instagram.com/access_token';
export const INSTAGRAM_REFRESH_TOKEN_URL = 'https://graph.instagram.com/refresh_access_token';
export const INSTAGRAM_GRAPH_BASE = 'https://graph.instagram.com/v21.0';
export const INSTAGRAM_SCOPE = 'instagram_business_basic,instagram_business_manage_insights';

export const FACEBOOK_AUTHORIZE_URL = 'https://www.facebook.com/v21.0/dialog/oauth';
export const FACEBOOK_TOKEN_URL = 'https://graph.facebook.com/v21.0/oauth/access_token';
export const FACEBOOK_GRAPH_BASE = 'https://graph.facebook.com/v21.0';
export const FACEBOOK_INSTAGRAM_BASIC_SCOPE = 'instagram_basic,pages_show_list';
export const FACEBOOK_INSTAGRAM_EXTENDED_SCOPE =
  'instagram_basic,pages_show_list,pages_read_engagement,business_management';
export const FACEBOOK_INSTAGRAM_FULL_SCOPE =
  'instagram_basic,pages_show_list,instagram_manage_insights';
export const FACEBOOK_INSTAGRAM_SCOPE = FACEBOOK_INSTAGRAM_BASIC_SCOPE;

export function getFacebookInstagramRequestedScope(
  includeInsights = false,
  includeBusiness = false,
): string {
  const scopes = new Set(['instagram_basic', 'pages_show_list']);
  if (includeBusiness) {
    scopes.add('pages_read_engagement');
    scopes.add('business_management');
  }
  if (includeInsights) {
    scopes.add('instagram_manage_insights');
  }
  return Array.from(scopes).join(',');
}

export type InstagramAuthMode = 'instagram' | 'facebook';

export const INSTAGRAM_STATE_COOKIE_NAME = 'instagram_oauth_state_nonce';
export const INSTAGRAM_SESSION_COOKIE_NAME = 'instagram_oauth_session';

interface PendingInstagramState {
  nonceHash: string;
  mode: InstagramAuthMode;
  expiresAt: number;
}

export interface InstagramSessionEntry {
  accessToken: string;
  userId: string;
  mode: InstagramAuthMode;
  accessTokenExpiresAt: number;
  lastRefreshedAt: number;
  expiresAt: number;
}

export interface InstagramProfileInfo {
  userId: string;
  username: string;
  name: string;
  accountType: string;
  avatarUrl: string;
  followersCount: number;
  followsCount: number;
  mediaCount: number;
}

export interface InstagramMediaMetric {
  id: string;
  caption: string;
  mediaType: string;
  thumbnailUrl: string;
  permalink: string;
  publishedAt: string;
  likeCount: number;
  commentsCount: number;
  viewsCount: number | null;
  reachCount: number | null;
  sharesCount: number | null;
  savedCount: number | null;
}

export interface InstagramDashboardPayload {
  profile: InstagramProfileInfo;
  media: InstagramMediaMetric[];
  insightsAvailable: boolean;
  note: string | null;
  fetchedAt: string;
}

const globalStore = globalThis as typeof globalThis & {
  __instagramPendingStates?: Map<string, PendingInstagramState>;
};

const pendingStates = (globalStore.__instagramPendingStates ??= new Map());

export function getInstagramRedirectUri(): string {
  return `${getAppUrl()}/auth/callback`;
}

export function isInstagramConfigured(): boolean {
  return Boolean(
    process.env['INSTAGRAM_CLIENT_ID']?.trim() &&
      process.env['INSTAGRAM_CLIENT_SECRET']?.trim(),
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sanitizeHttpsUrl(raw: unknown): string {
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

export function hasInstagramPendingState(incomingState: string | undefined): boolean {
  if (!incomingState) return false;
  return pendingStates.has(incomingState);
}

export function createInstagramOAuthState(
  mode: InstagramAuthMode = 'instagram',
): { state: string; nonce: string } {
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
    mode,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce };
}

export function consumeInstagramOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): { valid: boolean; mode: InstagramAuthMode } {
  if (!incomingState || !cookieNonce) return { valid: false, mode: 'instagram' };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false, mode: 'instagram' };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false, mode: entry.mode };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const matches =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  return { valid: matches, mode: entry.mode };
}

export function saveInstagramSession(
  sessionId: string,
  accessToken: string,
  userId: string,
  expiresInSec?: number,
  mode: InstagramAuthMode = 'instagram',
): void {
  const now = Date.now();
  const tokenTtlMs =
    typeof expiresInSec === 'number' && expiresInSec > 60
      ? expiresInSec * 1000
      : 60 * 24 * 60 * 60 * 1000;

  savePersistedSession<InstagramSessionEntry>('instagram', sessionId, {
    accessToken,
    userId,
    mode,
    accessTokenExpiresAt: now + tokenTtlMs,
    lastRefreshedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getInstagramSession(
  sessionId: string | undefined,
): InstagramSessionEntry | null {
  return getPersistedSession<InstagramSessionEntry>('instagram', sessionId);
}

export function deleteInstagramSession(sessionId: string | undefined): void {
  deletePersistedSession('instagram', sessionId);
}

export function renderInstagramCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'instagram' }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'instagram',
        error: errorMessage || 'Autentikasi Instagram gagal.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Akun Instagram berhasil dihubungkan. Jendela ini akan tertutup otomatis.'
    : 'Autentikasi Instagram gagal. Anda dapat menutup jendela ini dan mencoba lagi.';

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

export async function exchangeInstagramCode(
  rawCode: string,
  mode: InstagramAuthMode = 'instagram',
): Promise<{
  accessToken: string;
  userId: string;
  expiresInSec: number;
  mode: InstagramAuthMode;
}> {
  const clientId = process.env['INSTAGRAM_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['INSTAGRAM_CLIENT_SECRET']?.trim() || '';
  if (!clientId || !clientSecret) {
    throw new Error('INSTAGRAM_CLIENT_ID atau INSTAGRAM_CLIENT_SECRET belum dikonfigurasi.');
  }

  const code = rawCode.replace(/#_$/, '');

  if (mode === 'facebook') {
    const tokenParams = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getInstagramRedirectUri(),
      code,
    });
    const tokenResp = await fetch(`${FACEBOOK_TOKEN_URL}?${tokenParams.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string };
    };
    if (!tokenResp.ok || !tokenJson.access_token) {
      throw new Error(
        tokenJson.error?.message ||
          `Gagal menukar token Facebook Login (HTTP ${tokenResp.status}).`,
      );
    }

    let accessToken = tokenJson.access_token;
    let expiresInSec = Number(tokenJson.expires_in || 3600);

    try {
      const llParams = new URLSearchParams({
        grant_type: 'fb_exchange_token',
        client_id: clientId,
        client_secret: clientSecret,
        fb_exchange_token: tokenJson.access_token,
      });
      const llResp = await fetch(`${FACEBOOK_TOKEN_URL}?${llParams.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (llResp.ok) {
        const llData = (await llResp.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
        };
        if (llData.access_token) {
          accessToken = llData.access_token;
          expiresInSec = Number(llData.expires_in || 5184000);
        }
      }
    } catch {
      // Keep short-lived token cleanly
    }

    return { accessToken, userId: '', expiresInSec, mode: 'facebook' };
  }

  const tokenResp = await fetch(INSTAGRAM_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      redirect_uri: getInstagramRedirectUri(),
      code,
    }),
  });

  const text = await tokenResp.text();
  let shortData: {
    access_token?: string;
    user_id?: string | number;
    error_message?: string;
    error?: { message?: string };
  } = {};
  try {
    shortData = JSON.parse(text);
  } catch {
    throw new Error(`Respons token Instagram tidak valid (HTTP ${tokenResp.status}).`);
  }

  if (!tokenResp.ok || !shortData.access_token) {
    throw new Error(
      shortData.error_message ||
        shortData.error?.message ||
        `Gagal menukar token Instagram (HTTP ${tokenResp.status}).`,
    );
  }

  let accessToken = shortData.access_token;
  let expiresInSec = 3600;
  const userId = String(shortData.user_id || '');

  // Upgrade to long-lived token (60 days) best-effort
  try {
    const llParams = new URLSearchParams({
      grant_type: 'ig_exchange_token',
      client_secret: clientSecret,
      access_token: shortData.access_token,
    });
    const llResp = await fetch(`${INSTAGRAM_LONG_LIVED_URL}?${llParams.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (llResp.ok) {
      const llData = (await llResp.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
      };
      if (llData.access_token) {
        accessToken = llData.access_token;
        expiresInSec = Number(llData.expires_in || 5184000);
      }
    }
  } catch {
    // Fall back to short-lived token cleanly
  }

  return { accessToken, userId, expiresInSec, mode: 'instagram' };
}

async function maybeRefreshInstagramToken(
  sessionId: string,
  session: InstagramSessionEntry,
  forceRefresh = false,
): Promise<string> {
  const now = Date.now();
  const lastRefreshed = session.lastRefreshedAt || 0;
  const tokenExpiresAt = session.accessTokenExpiresAt || 0;
  const shouldRefresh =
    forceRefresh ||
    now - lastRefreshed > 7 * 86_400_000 ||
    (tokenExpiresAt > 0 && tokenExpiresAt - now < 21 * 86_400_000);

  if (!shouldRefresh) return session.accessToken;

  try {
    if (session.mode === 'instagram') {
      const params = new URLSearchParams({
        grant_type: 'ig_refresh_token',
        access_token: session.accessToken,
      });
      const resp = await fetch(`${INSTAGRAM_REFRESH_TOKEN_URL}?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
        };
        if (data.access_token) {
          session.accessToken = data.access_token;
          session.accessTokenExpiresAt = now + Number(data.expires_in || 5184000) * 1000;
          session.lastRefreshedAt = now;
          session.expiresAt = now + SESSION_TTL_MS;
          savePersistedSession<InstagramSessionEntry>('instagram', sessionId, session);
        }
      }
    } else {
      const clientId = process.env['INSTAGRAM_CLIENT_ID']?.trim() || '';
      const clientSecret = process.env['INSTAGRAM_CLIENT_SECRET']?.trim() || '';
      if (clientId && clientSecret) {
        const params = new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: clientId,
          client_secret: clientSecret,
          fb_exchange_token: session.accessToken,
        });
        const resp = await fetch(`${FACEBOOK_TOKEN_URL}?${params.toString()}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as {
            access_token?: string;
            expires_in?: number;
          };
          if (data.access_token) {
            session.accessToken = data.access_token;
            session.accessTokenExpiresAt = now + Number(data.expires_in || 5184000) * 1000;
            session.lastRefreshedAt = now;
            session.expiresAt = now + SESSION_TTL_MS;
            savePersistedSession<InstagramSessionEntry>('instagram', sessionId, session);
          }
        }
      }
    }
  } catch {
    // Best-effort silent refresh; keep current token on transient errors
  }

  return session.accessToken;
}

export async function fetchInstagramDashboardForSession(
  sessionId: string,
  session: InstagramSessionEntry,
): Promise<InstagramDashboardPayload> {
  const token = await maybeRefreshInstagramToken(sessionId, session, false);
  try {
    return await fetchInstagramDashboard(token, session.mode);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      const nextToken = await maybeRefreshInstagramToken(sessionId, session, true);
      if (nextToken && nextToken !== token) {
        return await fetchInstagramDashboard(nextToken, session.mode);
      }
    }
    throw err;
  }
}

export async function fetchInstagramDashboard(
  accessToken: string,
  mode: InstagramAuthMode = 'instagram',
): Promise<InstagramDashboardPayload> {
  const graphBase = mode === 'facebook' ? FACEBOOK_GRAPH_BASE : INSTAGRAM_GRAPH_BASE;
  let profile: InstagramProfileInfo;
  let mediaOwnerPath = `${graphBase}/me`;

  if (mode === 'facebook') {
    const igFields =
      'id,username,name,profile_picture_url,followers_count,follows_count,media_count';
    const pagesUrl =
      `${FACEBOOK_GRAPH_BASE}/me/accounts?fields=id,name,instagram_business_account{${igFields}},connected_instagram_account{${igFields}}` +
      `&access_token=${encodeURIComponent(accessToken)}`;
    const pagesResp = await fetch(pagesUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (pagesResp.status === 401) {
      const err = new Error('Sesi Instagram (Facebook Login) sudah berakhir. Silakan hubungkan ulang.');
      (err as Error & { status?: number }).status = 401;
      throw err;
    }

    type IgAccountNode = {
      id?: string;
      username?: string;
      name?: string;
      profile_picture_url?: string;
      followers_count?: number;
      follows_count?: number;
      media_count?: number;
    };

    const pagesJson = (await pagesResp.json().catch(() => ({}))) as {
      data?: Array<{
        id?: string;
        name?: string;
        instagram_business_account?: IgAccountNode;
        connected_instagram_account?: IgAccountNode;
      }>;
      error?: { message?: string; code?: number };
    };

    if (!pagesResp.ok || pagesJson.error) {
      const isTokenExpired = pagesJson.error?.code === 190 || pagesResp.status === 401;
      const err = new Error(
        pagesJson.error?.message ||
          `Gagal memuat Halaman Facebook untuk akun Instagram (HTTP ${pagesResp.status}).`,
      );
      (err as Error & { status?: number }).status = isTokenExpired ? 401 : 400;
      throw err;
    }

    let pages = pagesJson.data || [];

    if (pages.length === 0) {
      try {
        const assignedResp = await fetch(
          `${FACEBOOK_GRAPH_BASE}/me/assigned_pages?fields=id,name,instagram_business_account{${igFields}},connected_instagram_account{${igFields}}&access_token=${encodeURIComponent(accessToken)}`,
          { method: 'GET', headers: { Accept: 'application/json' } },
        );
        if (assignedResp.ok) {
          const assignedJson = (await assignedResp.json().catch(() => ({}))) as {
            data?: typeof pages;
          };
          if (Array.isArray(assignedJson.data) && assignedJson.data.length > 0) {
            pages = assignedJson.data;
          }
        }
      } catch {
        // Ignore if assigned_pages isn't available without business_management
      }
    }

    const linkedPage = pages.find((page) =>
      Boolean(page.instagram_business_account?.id || page.connected_instagram_account?.id),
    );
    const igAcc =
      linkedPage?.instagram_business_account || linkedPage?.connected_instagram_account;
    if (!igAcc?.id) {
      const pageNames = pages
        .map((p) => p.name)
        .filter(Boolean)
        .slice(0, 3)
        .join(', ');
      let diagMessage =
        'Belum ada Halaman Facebook yang terbaca dari sesi login ini. Pastikan Anda sudah memiliki Halaman Facebook (Page), lalu saat popup Facebook muncul klik "Edit Access / Pilih Halaman" dan centang Halaman tersebut.';

      if (pages.length > 0) {
        diagMessage = `Halaman Facebook (${pageNames || `${pages.length} halaman`}) terbaca, tetapi belum tertaut dengan akun Instagram Profesional (Bisnis/Kreator). Buka Instagram → Edit Profil → Halaman (Page) untuk menautkannya.`;
      } else {
        let fbUserLabel = '';
        try {
          const meResp = await fetch(
            `${FACEBOOK_GRAPH_BASE}/me?fields=id,name&access_token=${encodeURIComponent(accessToken)}`,
            { method: 'GET', headers: { Accept: 'application/json' } },
          );
          if (meResp.ok) {
            const meJson = (await meResp.json().catch(() => ({}))) as {
              name?: string;
            };
            if (meJson.name) fbUserLabel = ` (akun Facebook: ${meJson.name})`;
          }
        } catch {
          // Ignore profile name lookup failure
        }

        try {
          const permResp = await fetch(
            `${FACEBOOK_GRAPH_BASE}/me/permissions?access_token=${encodeURIComponent(accessToken)}`,
            { method: 'GET', headers: { Accept: 'application/json' } },
          );
          const permJson = (await permResp.json().catch(() => ({}))) as {
            data?: Array<{ permission?: string; status?: string }>;
          };
          const perms = permJson.data || [];
          const pagesPerm = perms.find((p) => p.permission === 'pages_show_list');
          if (!pagesPerm || pagesPerm.status !== 'granted') {
            diagMessage =
              `Izin daftar Halaman Facebook (pages_show_list) belum diberikan saat login${fbUserLabel}. Buka Pengaturan Facebook → Integrasi Bisnis → hapus aplikasi ini lalu klik Pilih Ulang Halaman dan izinkan semua Halaman.`;
          } else {
            diagMessage =
              `Login Facebook berhasil${fbUserLabel} dan izin Halaman aktif, tetapi Meta masih mengembalikan 0 Halaman. Ini biasanya terjadi jika (1) Halaman dikelola lewat Meta Business Portfolio dan butuh izin pages_read_engagement/business_management, atau (2) Halaman belum dicentang saat popup Facebook muncul.`;
          }
        } catch {
          // Keep default diagnostic message
        }
      }

      const err = new Error(diagMessage);
      (err as Error & { status?: number }).status = 400;
      throw err;
    }

    mediaOwnerPath = `${FACEBOOK_GRAPH_BASE}/${encodeURIComponent(igAcc.id)}`;
    profile = {
      userId: String(igAcc.id),
      username: String(igAcc.username || 'akun_instagram'),
      name: String(igAcc.name || igAcc.username || 'Akun Instagram'),
      accountType: 'BUSINESS',
      avatarUrl: sanitizeHttpsUrl(igAcc.profile_picture_url),
      followersCount: Number(igAcc.followers_count || 0),
      followsCount: Number(igAcc.follows_count || 0),
      mediaCount: Number(igAcc.media_count || 0),
    };
  } else {
    const profileUrl =
      `${INSTAGRAM_GRAPH_BASE}/me?fields=user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count` +
      `&access_token=${encodeURIComponent(accessToken)}`;

    const profileResp = await fetch(profileUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (profileResp.status === 401) {
      const err = new Error('Sesi Instagram sudah berakhir. Silakan hubungkan ulang Instagram.');
      (err as Error & { status?: number }).status = 401;
      throw err;
    }

    const profileJson = (await profileResp.json().catch(() => ({}))) as {
      user_id?: string;
      id?: string;
      username?: string;
      name?: string;
      account_type?: string;
      profile_picture_url?: string;
      followers_count?: number;
      follows_count?: number;
      media_count?: number;
      error?: { message?: string; code?: number };
    };

    if (!profileResp.ok || profileJson.error) {
      const isTokenExpired =
        profileJson.error?.code === 190 || profileResp.status === 401;
      const err = new Error(
        profileJson.error?.message ||
          `Gagal memuat profil Instagram (HTTP ${profileResp.status}).`,
      );
      (err as Error & { status?: number }).status = isTokenExpired ? 401 : 400;
      throw err;
    }

    profile = {
      userId: String(profileJson.user_id || profileJson.id || ''),
      username: String(profileJson.username || 'akun_instagram'),
      name: String(profileJson.name || profileJson.username || 'Akun Instagram'),
      accountType: String(profileJson.account_type || 'PROFESSIONAL'),
      avatarUrl: sanitizeHttpsUrl(profileJson.profile_picture_url),
      followersCount: Number(profileJson.followers_count || 0),
      followsCount: Number(profileJson.follows_count || 0),
      mediaCount: Number(profileJson.media_count || 0),
    };
  }

  let media: InstagramMediaMetric[] = [];
  let insightsAvailable = false;
  let note: string | null = null;

  try {
    const mediaUrl =
      `${mediaOwnerPath}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=15` +
      `&access_token=${encodeURIComponent(accessToken)}`;
    const mediaResp = await fetch(mediaUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const mediaJson = (await mediaResp.json().catch(() => ({}))) as {
      data?: Array<{
        id?: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        permalink?: string;
        timestamp?: string;
        like_count?: number;
        comments_count?: number;
      }>;
      error?: { message?: string };
    };

    if (mediaResp.ok && Array.isArray(mediaJson.data)) {
      const baseItems: InstagramMediaMetric[] = mediaJson.data
        .filter((m) => Boolean(m.id))
        .map((m) => ({
          id: String(m.id),
          caption: String(m.caption || 'Postingan Instagram').trim(),
          mediaType: String(m.media_type || 'MEDIA'),
          thumbnailUrl: sanitizeHttpsUrl(m.thumbnail_url || m.media_url),
          permalink: sanitizeHttpsUrl(m.permalink),
          publishedAt: typeof m.timestamp === 'string' ? m.timestamp.slice(0, 10) : '',
          likeCount: Number(m.like_count || 0),
          commentsCount: Number(m.comments_count || 0),
          viewsCount: null,
          reachCount: null,
          sharesCount: null,
          savedCount: null,
        }));

      // Fetch per-media insights for up to 10 recent items (best-effort)
      const enriched = await Promise.all(
        baseItems.map(async (item, idx) => {
          if (idx >= 10) return item;
          try {
            const insUrl =
              `${graphBase}/${encodeURIComponent(item.id)}/insights?metric=views,reach,saved,shares` +
              `&access_token=${encodeURIComponent(accessToken)}`;
            let insResp = await fetch(insUrl, {
              method: 'GET',
              headers: { Accept: 'application/json' },
            });
            if (!insResp.ok && mode === 'facebook') {
              const fallbackInsUrl =
                `${graphBase}/${encodeURIComponent(item.id)}/insights?metric=reach,saved,shares` +
                `&access_token=${encodeURIComponent(accessToken)}`;
              insResp = await fetch(fallbackInsUrl, {
                method: 'GET',
                headers: { Accept: 'application/json' },
              });
            }
            if (!insResp.ok) return item;
            const insJson = (await insResp.json().catch(() => ({}))) as {
              data?: Array<{ name?: string; values?: Array<{ value?: number }> }>;
            };
            const map = new Map<string, number>();
            for (const row of insJson.data || []) {
              const val = row.values?.[0]?.value;
              if (row.name && typeof val === 'number') {
                map.set(row.name, val);
              }
            }
            if (map.size > 0) {
              insightsAvailable = true;
            }
            return {
              ...item,
              viewsCount: map.has('views') ? (map.get('views') ?? null) : null,
              reachCount: map.has('reach') ? (map.get('reach') ?? null) : null,
              savedCount: map.has('saved') ? (map.get('saved') ?? null) : null,
              sharesCount: map.has('shares') ? (map.get('shares') ?? null) : null,
            };
          } catch {
            return item;
          }
        }),
      );

      media = enriched;
      if (media.length > 0 && !insightsAvailable) {
        note =
          mode === 'facebook'
            ? 'Daftar postingan berhasil dimuat. Metrik tayangan/jangkauan detail membutuhkan izin instagram_manage_insights aktif di Meta App.'
            : 'Daftar postingan berhasil dimuat. Metrik tayangan/jangkauan detail membutuhkan izin instagram_business_manage_insights aktif di Meta App.';
      }
    } else {
      note =
        mediaJson.error?.message ||
        'Daftar postingan Instagram belum tersedia untuk akun ini.';
    }
  } catch {
    note = 'Profil Instagram terhubung, namun daftar postingan belum dapat dimuat saat ini.';
  }

  return {
    profile,
    media,
    insightsAvailable,
    note,
    fetchedAt: new Date().toISOString(),
  };
}
