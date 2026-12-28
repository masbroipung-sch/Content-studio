import { GoogleAuthProvider, reauthenticateWithPopup, signInWithPopup } from 'firebase/auth';
import { auth, YOUTUBE_SCOPES } from './firebase';

// Strictly in-memory token cache — never persisted to localStorage or sessionStorage
let cachedYouTubeAccessToken: string | null = null;
let cachedForUid: string | null = null;

export interface YouTubeChannelInfo {
  id: string;
  title: string;
  customUrl: string;
  thumbnailUrl: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  uploadsPlaylistId: string;
}

export interface YouTubeVideoMetric {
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

export interface YouTubeDashboardData {
  channel: YouTubeChannelInfo;
  videos: YouTubeVideoMetric[];
  analyticsAvailable: boolean;
  analyticsNote: string | null;
  avgRetentionPct: number | null;
  totalRecentViews: number;
  fetchedAt: string;
}

export class YouTubeApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'YouTubeApiError';
    this.status = status;
  }
}

export function getYouTubeAccessToken(): string | null {
  if (!auth.currentUser || cachedForUid !== auth.currentUser.uid) {
    return null;
  }
  return cachedYouTubeAccessToken;
}

export function clearYouTubeAccessToken(): void {
  cachedYouTubeAccessToken = null;
  cachedForUid = null;
}

export interface YouTubeOAuthStatusPayload {
  configured: boolean;
  connected: boolean;
}

export async function fetchYouTubeOAuthStatus(): Promise<YouTubeOAuthStatusPayload> {
  const res = await fetch('/api/youtube/status', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new YouTubeApiError('Gagal mengecek status koneksi YouTube.', res.status);
  }
  return (await res.json()) as YouTubeOAuthStatusPayload;
}

export async function fetchYouTubeAuthUrl(): Promise<string> {
  const res = await fetch('/api/youtube/auth/url', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new YouTubeApiError(
      data.error || 'Gagal menyiapkan URL izin Google YouTube.',
      res.status,
    );
  }
  return data.url;
}

export async function fetchYouTubeServerDashboard(): Promise<YouTubeDashboardData> {
  const res = await fetch('/api/youtube/dashboard', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as YouTubeDashboardData & {
    error?: string;
  };
  if (!res.ok) {
    throw new YouTubeApiError(
      data.error || 'Gagal memuat data channel YouTube.',
      res.status,
    );
  }
  return data;
}

export async function disconnectYouTubeSession(): Promise<void> {
  const res = await fetch('/api/youtube/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new YouTubeApiError('Gagal memutus sesi YouTube.', res.status);
  }
}

export async function connectYouTubeAccount(): Promise<string> {
  const currentUser = auth.currentUser;
  const provider = new GoogleAuthProvider();
  for (const scope of YOUTUBE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    include_granted_scopes: 'true',
    prompt: currentUser?.email ? 'consent' : 'select_account consent',
    ...(currentUser?.email ? { login_hint: currentUser.email } : {}),
  });

  const result = currentUser
    ? await reauthenticateWithPopup(currentUser, provider)
    : await signInWithPopup(auth, provider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new YouTubeApiError(
      'Izin akses YouTube tidak diterima. Silakan coba hubungkan kembali dan centang izin baca YouTube.',
      401,
    );
  }

  cachedYouTubeAccessToken = credential.accessToken;
  cachedForUid = result.user.uid;
  return credential.accessToken;
}

function parseIsoDurationToSeconds(iso: string): number {
  const match = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

export function formatVideoDuration(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function fetchJsonWithAuth<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 401) {
    clearYouTubeAccessToken();
    throw new YouTubeApiError(
      'Sesi izin YouTube sudah kedaluwarsa. Klik Hubungkan Ulang YouTube untuk menyegarkan akses.',
      401,
    );
  }

  if (!res.ok) {
    let reason = '';
    try {
      const errBody = await res.json();
      reason = String(errBody?.error?.message || '');
    } catch {
      // Ignore parse error
    }
    throw new YouTubeApiError(
      reason || `Gagal mengambil data YouTube (HTTP ${res.status}).`,
      res.status,
    );
  }

  return (await res.json()) as T;
}

export async function fetchYouTubeDashboardData(
  explicitToken?: string,
): Promise<YouTubeDashboardData> {
  const accessToken = explicitToken || getYouTubeAccessToken();
  if (!accessToken) {
    throw new YouTubeApiError('Akun YouTube belum dihubungkan pada sesi ini.', 401);
  }

  // 1. Fetch authenticated user's YouTube channel
  const channelRes = await fetchJsonWithAuth<{
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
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
  }>(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true',
    accessToken,
  );

  const rawChannel = channelRes.items?.[0];
  if (!rawChannel || !rawChannel.id) {
    throw new YouTubeApiError(
      'Akun Google ini belum memiliki channel YouTube. Buat channel YouTube terlebih dahulu atau masuk dengan akun yang memiliki channel.',
      404,
    );
  }

  const channel: YouTubeChannelInfo = {
    id: rawChannel.id,
    title: rawChannel.snippet?.title || 'Channel YouTube',
    customUrl: rawChannel.snippet?.customUrl || '',
    thumbnailUrl:
      rawChannel.snippet?.thumbnails?.medium?.url ||
      rawChannel.snippet?.thumbnails?.default?.url ||
      '',
    subscriberCount: Number(rawChannel.statistics?.subscriberCount || 0),
    viewCount: Number(rawChannel.statistics?.viewCount || 0),
    videoCount: Number(rawChannel.statistics?.videoCount || 0),
    uploadsPlaylistId: rawChannel.contentDetails?.relatedPlaylists?.uploads || '',
  };

  let videoIds: string[] = [];
  if (channel.uploadsPlaylistId) {
    const playlistRes = await fetchJsonWithAuth<{
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    }>(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(
        channel.uploadsPlaylistId,
      )}&maxResults=15`,
      accessToken,
    );
    videoIds = (playlistRes.items || [])
      .map((item) => item.contentDetails?.videoId || '')
      .filter(Boolean);
  }

  let videos: YouTubeVideoMetric[] = [];
  if (videoIds.length > 0) {
    const videoRes = await fetchJsonWithAuth<{
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          publishedAt?: string;
          description?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        contentDetails?: { duration?: string };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }>;
    }>(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${encodeURIComponent(
        videoIds.join(','),
      )}`,
      accessToken,
    );

    videos = (videoRes.items || [])
      .filter((v) => Boolean(v.id))
      .map((v) => {
        const id = v.id as string;
        const durationSec = parseIsoDurationToSeconds(v.contentDetails?.duration || '');
        const title = v.snippet?.title || 'Video tanpa judul';
        const isShortCandidate =
          durationSec > 0 && durationSec <= 180 || /#shorts\b/i.test(`${title} ${v.snippet?.description || ''}`);
        return {
          id,
          title,
          thumbnailUrl:
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.default?.url ||
            '',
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

  // 2. Fetch YouTube Analytics v2 retention metrics (last 90 days)
  let analyticsAvailable = false;
  let analyticsNote: string | null = null;
  if (videos.length > 0) {
    try {
      const endDate = new Date().toISOString().slice(0, 10);
      const startDateObj = new Date();
      startDateObj.setDate(startDateObj.getDate() - 90);
      const startDate = startDateObj.toISOString().slice(0, 10);

      const analyticsUrl =
        `https://youtubeanalytics.googleapis.com/v2/reports` +
        `?ids=channel==MINE` +
        `&startDate=${startDate}` +
        `&endDate=${endDate}` +
        `&metrics=views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage` +
        `&dimensions=video` +
        `&sort=-views` +
        `&maxResults=50`;

      const report = await fetchJsonWithAuth<{
        rows?: Array<Array<string | number>>;
      }>(analyticsUrl, accessToken);

      const rows = Array.isArray(report.rows) ? report.rows : [];
      if (rows.length > 0) {
        const map = new Map<
          string,
          { estMin: number; avgDur: number; avgPct: number }
        >();
        for (const row of rows) {
          const vid = String(row[0] || '');
          if (!vid) continue;
          map.set(vid, {
            estMin: Number(row[2] || 0),
            avgDur: Number(row[3] || 0),
            avgPct: Number(row[4] || 0),
          });
        }
        videos = videos.map((v) => {
          const m = map.get(v.id);
          if (!m) return v;
          return {
            ...v,
            estimatedMinutesWatched: m.estMin,
            avgViewDurationSec: m.avgDur,
            avgViewPercentage: Math.round(m.avgPct * 10) / 10,
          };
        });
        analyticsAvailable = true;
      } else {
        analyticsNote =
          'Data retensi belum tersedia untuk 90 hari terakhir (video baru biasanya membutuhkan 24–48 jam di YouTube Analytics).';
      }
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        throw err;
      }
      analyticsNote =
        'Statistik dasar video sudah tampil, namun data retensi YouTube Analytics belum aktif atau belum tersedia pada proyek ini.';
    }
  }

  const retItems = videos.filter((v) => v.avgViewPercentage !== null);
  const avgRetentionPct =
    retItems.length > 0
      ? Math.round(
          (retItems.reduce((acc, v) => acc + (v.avgViewPercentage || 0), 0) /
            retItems.length) *
            10,
        ) / 10
      : null;
  const totalRecentViews = videos.reduce((acc, v) => acc + v.viewCount, 0);

  return {
    channel,
    videos,
    analyticsAvailable,
    analyticsNote,
    avgRetentionPct,
    totalRecentViews,
    fetchedAt: new Date().toISOString(),
  };
}
