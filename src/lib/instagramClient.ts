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

export type InstagramAuthMode = 'instagram' | 'facebook';

export interface InstagramStatusPayload {
  configured: boolean;
  connected: boolean;
  mode?: InstagramAuthMode | null;
}

export class InstagramApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'InstagramApiError';
    this.status = status;
  }
}

export async function fetchInstagramStatus(): Promise<InstagramStatusPayload> {
  const res = await fetch('/api/instagram/status', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new InstagramApiError('Gagal mengecek status koneksi Instagram.', res.status);
  }
  return (await res.json()) as InstagramStatusPayload;
}

export async function fetchInstagramAuthUrl(
  mode: InstagramAuthMode = 'instagram',
  includeInsights = false,
  includeBusiness = false,
): Promise<string> {
  const params = new URLSearchParams();
  if (mode === 'facebook') params.set('mode', 'facebook');
  if (includeInsights) params.set('includeInsights', '1');
  if (includeBusiness) params.set('includeBusiness', '1');
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`/api/instagram/auth/url${query}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new InstagramApiError(
      data.error || 'Gagal menyiapkan URL izin Instagram.',
      res.status,
    );
  }
  return data.url;
}

export async function fetchInstagramDashboard(): Promise<InstagramDashboardPayload> {
  const res = await fetch('/api/instagram/dashboard', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as InstagramDashboardPayload & {
    error?: string;
  };
  if (!res.ok) {
    throw new InstagramApiError(
      data.error || 'Gagal memuat data akun Instagram.',
      res.status,
    );
  }
  return data;
}

export async function disconnectInstagramSession(): Promise<void> {
  const res = await fetch('/api/instagram/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new InstagramApiError('Gagal memutus sesi Instagram.', res.status);
  }
}
