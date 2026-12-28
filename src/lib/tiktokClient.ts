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
  grantedScopes?: string[];
  hasDisplayApiScopes?: boolean;
  note: string | null;
  fetchedAt: string;
}

export interface TikTokStatusPayload {
  configured: boolean;
  connected: boolean;
  grantedScopes?: string[];
  hasDisplayApiScopes?: boolean;
}

export class TikTokApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'TikTokApiError';
    this.status = status;
  }
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return typeof window !== 'undefined' && origin === window.location.origin;
}

export async function fetchTikTokStatus(): Promise<TikTokStatusPayload> {
  const res = await fetch('/api/tiktok/status', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new TikTokApiError('Gagal mengecek status koneksi TikTok.', res.status);
  }
  return (await res.json()) as TikTokStatusPayload;
}

export async function fetchTikTokAuthUrl(includeDisplayApi = false): Promise<string> {
  const query = includeDisplayApi ? '?includeDisplayApi=1' : '';
  const res = await fetch(`/api/tiktok/auth/url${query}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new TikTokApiError(
      data.error || 'Gagal menyiapkan URL izin TikTok.',
      res.status,
    );
  }
  return data.url;
}

export async function fetchTikTokDashboard(): Promise<TikTokDashboardPayload> {
  const res = await fetch('/api/tiktok/dashboard', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as TikTokDashboardPayload & {
    error?: string;
  };
  if (!res.ok) {
    throw new TikTokApiError(
      data.error || 'Gagal memuat data akun TikTok.',
      res.status,
    );
  }
  return data;
}

export async function disconnectTikTokSession(): Promise<void> {
  const res = await fetch('/api/tiktok/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new TikTokApiError('Gagal memutus sesi TikTok.', res.status);
  }
}
