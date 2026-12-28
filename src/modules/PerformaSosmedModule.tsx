import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPlus,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  Heart,
  Instagram,
  Lightbulb,
  Link2,
  Loader2,
  LogOut,
  MessageSquareText,
  Music2,
  Plus,
  RefreshCw,
  Share2,
  Stethoscope,
  Timer,
  Trash2,
  Users,
  Video,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { ContentStatusLabel } from '../components/ContentStatusLabel';
import { GlassSelect } from '../components/GlassSelect';
import { MonthDatePopupPicker } from '../components/MonthDatePopupPicker';
import { AiChatTab } from '../components/strategist/AiChatTab';
import { AiInsightsTab } from '../components/strategist/AiInsightsTab';
import { ContentDiagnosisTab } from '../components/strategist/ContentDiagnosisTab';
import { GrowthStrategyTab } from '../components/strategist/GrowthStrategyTab';
import { OverviewAnalyticsTab } from '../components/strategist/OverviewAnalyticsTab';
import { useWorkspace } from '../context/WorkspaceContext';
import { ApiError, callProtectedApi } from '../lib/apiClient';
import {
  buildGrowthAnalyticsBundle,
  formatFetchedTimestamp,
  PERIOD_LABELS,
} from '../lib/growthStrategistData';
import {
  formatPlannerDateLabel,
  getPlannerStatusMeta,
  plannerStatusToTone,
  UNSCHEDULED_DATE_SENTINEL,
  UNSCHEDULED_MONTH_KEY,
} from '../lib/uploadAssistantHelpers';
import {
  IDEA_FORMATS,
  type ContentDoctorAuditItem,
  type GrowthChatMessage,
  type GrowthChatStructuredAnswer,
  type GrowthPeriodFilter,
  type GrowthPlan7DayItem,
  type GrowthStrategistReport,
  type IdeaFormat,
  type NextContentPredictionItem,
} from '../types';
import {
  clearYouTubeAccessToken,
  disconnectYouTubeSession,
  fetchYouTubeAuthUrl,
  fetchYouTubeOAuthStatus,
  fetchYouTubeServerDashboard,
  formatVideoDuration,
  YouTubeApiError,
  type YouTubeDashboardData,
  type YouTubeVideoMetric,
} from '../lib/youtubeClient';
import {
  disconnectTikTokSession,
  fetchTikTokAuthUrl,
  fetchTikTokDashboard,
  fetchTikTokStatus,
  isTrustedOAuthOrigin,
  TikTokApiError,
  type TikTokDashboardPayload,
  type TikTokVideoMetric,
} from '../lib/tiktokClient';
import {
  disconnectInstagramSession,
  fetchInstagramAuthUrl,
  fetchInstagramDashboard,
  fetchInstagramStatus,
  InstagramApiError,
  type InstagramAuthMode,
  type InstagramDashboardPayload,
  type InstagramMediaMetric,
} from '../lib/instagramClient';

export type SocialPlatform = 'YouTube Shorts' | 'Instagram Reels' | 'TikTok';
type AccountKey = 'youtube' | 'instagram' | 'tiktok';
type AnalyticsTab = 'overview' | 'insights' | 'diagnosis' | 'strategy' | 'chat';

const ANALYTICS_TABS: Array<{
  id: AnalyticsTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Ringkasan & Akun', icon: BarChart3 },
  { id: 'insights', label: 'AI Insights', icon: Lightbulb },
  { id: 'diagnosis', label: 'Content Diagnosis', icon: Stethoscope },
  { id: 'strategy', label: 'Growth Strategy', icon: Compass },
  { id: 'chat', label: 'AI Chat', icon: MessageSquareText },
];

const PERIOD_OPTIONS: GrowthPeriodFilter[] = ['7d', '30d', '90d', 'all'];

interface StoredStrategistState {
  report: GrowthStrategistReport | null;
  chatMessages: GrowthChatMessage[];
}

function getStrategistStorageKey(uid: string | undefined): string {
  return `educontent_growth_strategist_${uid || 'default'}`;
}

function loadStoredStrategistState(uid: string | undefined): StoredStrategistState {
  try {
    const raw = localStorage.getItem(getStrategistStorageKey(uid));
    if (!raw) return { report: null, chatMessages: [] };
    const parsed = JSON.parse(raw) as Partial<StoredStrategistState>;
    return {
      report: parsed.report ?? null,
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
    };
  } catch {
    return { report: null, chatMessages: [] };
  }
}

function saveStoredStrategistState(uid: string | undefined, state: StoredStrategistState): void {
  try {
    localStorage.setItem(
      getStrategistStorageKey(uid),
      JSON.stringify({
        report: state.report,
        chatMessages: state.chatMessages.slice(-24),
      }),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeIdeaFormat(raw: string): IdeaFormat {
  const lower = (raw || '').toLowerCase();
  const exact = IDEA_FORMATS.find((f) => f.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('story')) return 'Storytelling';
  if (lower.includes('fakta')) return 'Fakta menarik';
  if (lower.includes('konsep')) return 'Penjelasan konsep';
  if (lower.includes('tips')) return 'Tips pembelajaran';
  if (lower.includes('animasi')) return 'Animasi edukatif';
  if (lower.includes('panjang')) return 'Video edukasi berdurasi panjang';
  return 'Video edukasi singkat';
}

export interface SocialPerformanceLog {
  id: string;
  title: string;
  platform: SocialPlatform;
  publishedDate: string;
  postUrl: string;
  views: number;
  likes: number;
  comments: number;
  avgRetentionPct: number | null;
  note: string;
  plannerId?: string;
}

const PLATFORMS: SocialPlatform[] = ['YouTube Shorts', 'Instagram Reels', 'TikTok'];

const PLATFORM_META: Record<
  SocialPlatform,
  {
    shortLabel: string;
    cardClass: string;
    accentText: string;
    apiRequirement: string;
  }
> = {
  'YouTube Shorts': {
    shortLabel: 'Shorts',
    cardClass: 'bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740]',
    accentText: 'text-[#0F7682] dark:text-[#25A4B2]',
    apiRequirement: 'Terhubung melalui Google OAuth (baca channel, statistik video/Shorts, dan retensi YouTube Analytics).',
  },
  'Instagram Reels': {
    shortLabel: 'IG Reels',
    cardClass: 'bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740]',
    accentText: 'text-[#0F7682] dark:text-[#25A4B2]',
    apiRequirement: 'Terhubung melalui Instagram Login atau Facebook Login (Meta Graph API v21) untuk akun Bisnis/Kreator.',
  },
  TikTok: {
    shortLabel: 'TikTok',
    cardClass: 'bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740]',
    accentText: 'text-[#0F7682] dark:text-[#25A4B2]',
    apiRequirement: 'Terhubung melalui TikTok Login Kit (user.info.basic) untuk sinkron profil; Display API opsional untuk statistik & daftar video.',
  },
};

function getStorageKey(uid: string | undefined) {
  return `educontent_social_logs_${uid || 'default'}`;
}

function getSnapshotStorageKey(uid: string | undefined) {
  return `educontent_social_snapshot_${uid || 'default'}`;
}

interface CachedSocialSnapshots {
  youtube: YouTubeDashboardData | null;
  instagram: InstagramDashboardPayload | null;
  tiktok: TikTokDashboardPayload | null;
}

function loadCachedSnapshots(uid: string | undefined): CachedSocialSnapshots {
  try {
    const raw = localStorage.getItem(getSnapshotStorageKey(uid));
    if (!raw) return { youtube: null, instagram: null, tiktok: null };
    const parsed = JSON.parse(raw) as Partial<CachedSocialSnapshots>;
    return {
      youtube: parsed?.youtube ?? null,
      instagram: parsed?.instagram ?? null,
      tiktok: parsed?.tiktok ?? null,
    };
  } catch {
    return { youtube: null, instagram: null, tiktok: null };
  }
}

function saveCachedSnapshots(
  uid: string | undefined,
  patch: Partial<CachedSocialSnapshots>,
) {
  try {
    const prev = loadCachedSnapshots(uid);
    localStorage.setItem(
      getSnapshotStorageKey(uid),
      JSON.stringify({ ...prev, ...patch }),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadLogs(uid: string | undefined): SocialPerformanceLog[] {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLogs(uid: string | undefined, logs: SocialPerformanceLog[]) {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)} jt`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)} rb`;
  return num.toLocaleString('id-ID');
}

function sanitizeSafeUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function GoogleGIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function getFriendlyYouTubeAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const lower = code.toLowerCase();
  if (lower.includes('popup-closed-by-user')) {
    return 'Jendela izin Google tertutup sebelum selesai. Pastikan popup tidak diblokir dan selesaikan izin hingga kembali otomatis ke aplikasi (jika muncul layar "Google belum memverifikasi aplikasi ini", klik Lanjutan lalu lanjutkan).';
  }
  if (lower.includes('popup-blocked')) {
    return 'Popup Google diblokir oleh browser. Izinkan popup untuk situs ini lalu klik Hubungkan YouTube kembali.';
  }
  if (lower.includes('user-mismatch')) {
    return 'Akun Google yang dipilih berbeda dengan akun yang sedang masuk di aplikasi. Pilih akun Google yang sama, atau keluar dulu lalu masuk menggunakan akun pemilik channel YouTube.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'Domain aplikasi ini belum diizinkan untuk login Google pada pengaturan Firebase Authentication.';
  }
  if (lower.includes('cancelled-popup-request')) {
    return 'Permintaan koneksi sebelumnya dibatalkan. Silakan klik Hubungkan YouTube satu kali saja.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Gagal menghubungkan akun YouTube. Silakan coba lagi.';
}

function isPopupFailureCode(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  return code.includes('popup-closed-by-user') || code.includes('popup-blocked');
}

export function PerformaSosmedModule() {
  const {
    user,
    analyses,
    ideas,
    plannerItems,
    saveIdea,
    savePlannerItem,
    setSelectedIdeaForScript,
    setActiveModule,
    requestDeleteConfirm,
    pendingSocialConnect,
    setPendingSocialConnect,
  } = useWorkspace();

  const [initialSnapshots] = useState<CachedSocialSnapshots>(() =>
    loadCachedSnapshots(user?.uid),
  );
  const [logs, setLogs] = useState<SocialPerformanceLog[]>(() => loadLogs(user?.uid));
  const [filterPlatform, setFilterPlatform] = useState<'Semua' | SocialPlatform>('Semua');
  const [showFormModal, setShowFormModal] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<AccountKey | null>(null);

  // Unified AI Growth Strategist state
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [period, setPeriod] = useState<GrowthPeriodFilter>('30d');
  const [creatorGoal, setCreatorGoal] = useState('');
  const [report, setReport] = useState<GrowthStrategistReport | null>(
    () => loadStoredStrategistState(user?.uid).report,
  );
  const [chatMessages, setChatMessages] = useState<GrowthChatMessage[]>(
    () => loadStoredStrategistState(user?.uid).chatMessages,
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const [analyzeError, setAnalyzeError] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatStatus, setChatStatus] = useState('');
  const [chatError, setChatError] = useState('');
  const [workflowToast, setWorkflowToast] = useState('');
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  // Live YouTube OAuth state (server-side PKCE behind HttpOnly cookie — uses user's Educontent GCP project)
  const [ytOAuthConfigured, setYtOAuthConfigured] = useState(false);
  const [ytOAuthConnected, setYtOAuthConnected] = useState(Boolean(initialSnapshots.youtube));
  const [ytChecking, setYtChecking] = useState(true);
  const [ytData, setYtData] = useState<YouTubeDashboardData | null>(initialSnapshots.youtube);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytConnecting, setYtConnecting] = useState(false);
  const [ytError, setYtError] = useState('');
  const [ytPopupIssue, setYtPopupIssue] = useState(false);
  const [ytNeedsReauth, setYtNeedsReauth] = useState(false);
  const [ytShowSetup, setYtShowSetup] = useState(false);
  const [copiedYtCallback, setCopiedYtCallback] = useState(false);
  const [ytFilter, setYtFilter] = useState<'all' | 'shorts'>('all');
  const ytPopupRef = useRef<Window | null>(null);
  const ytPollTimerRef = useRef<number | null>(null);

  // Live TikTok OAuth state (tokens live strictly on server behind HttpOnly cookie)
  const [ttConfigured, setTtConfigured] = useState(false);
  const [ttConnected, setTtConnected] = useState(Boolean(initialSnapshots.tiktok));
  const [ttChecking, setTtChecking] = useState(true);
  const [ttConnecting, setTtConnecting] = useState(false);
  const [ttLoading, setTtLoading] = useState(false);
  const [ttData, setTtData] = useState<TikTokDashboardPayload | null>(initialSnapshots.tiktok);
  const [ttError, setTtError] = useState('');
  const [ttShowSetup, setTtShowSetup] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const ttPopupRef = useRef<Window | null>(null);
  const ttPollTimerRef = useRef<number | null>(null);

  // Live Instagram OAuth state (tokens live strictly on server behind HttpOnly cookie)
  const [igConfigured, setIgConfigured] = useState(false);
  const [igConnected, setIgConnected] = useState(Boolean(initialSnapshots.instagram));
  const [igMode, setIgMode] = useState<InstagramAuthMode>('instagram');
  const [igChecking, setIgChecking] = useState(true);
  const [igConnecting, setIgConnecting] = useState(false);
  const [igLoading, setIgLoading] = useState(false);
  const [igData, setIgData] = useState<InstagramDashboardPayload | null>(initialSnapshots.instagram);
  const [igError, setIgError] = useState('');
  const [igShowSetup, setIgShowSetup] = useState(false);
  const [copiedIgCallback, setCopiedIgCallback] = useState(false);
  const igPopupRef = useRef<Window | null>(null);
  const igPollTimerRef = useRef<number | null>(null);
  const [highlightedPlatform, setHighlightedPlatform] = useState<'youtube' | 'instagram' | 'tiktok' | null>(null);
  const cardsSectionRef = useRef<HTMLDivElement | null>(null);
  const detailSectionRef = useRef<HTMLDivElement | null>(null);

  const isInIframe = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const tiktokCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : '/auth/callback';

  const isYtApiDisabledError =
    /has not been used in project|is disabled|accessNotConfigured/i.test(ytError);

  // Form states
  const [selectedPlannerId, setSelectedPlannerId] = useState('');
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('YouTube Shorts');
  const [publishedDate, setPublishedDate] = useState(new Date().toISOString().slice(0, 10));
  const [postUrl, setPostUrl] = useState('');
  const [views, setViews] = useState('');
  const [likes, setLikes] = useState('');
  const [comments, setComments] = useState('');
  const [avgRetentionPct, setAvgRetentionPct] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    setLogs(loadLogs(user?.uid));
    const cached = loadCachedSnapshots(user?.uid);
    if (cached.youtube) setYtData((prev) => prev ?? cached.youtube);
    if (cached.instagram) setIgData((prev) => prev ?? cached.instagram);
    if (cached.tiktok) setTtData((prev) => prev ?? cached.tiktok);
    const stored = loadStoredStrategistState(user?.uid);
    setReport(stored.report);
    setChatMessages(stored.chatMessages);
  }, [user?.uid]);

  useEffect(() => {
    saveStoredStrategistState(user?.uid, { report, chatMessages });
  }, [user?.uid, report, chatMessages]);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  const stopYouTubePolling = useCallback(() => {
    if (ytPollTimerRef.current !== null) {
      window.clearInterval(ytPollTimerRef.current);
      ytPollTimerRef.current = null;
    }
  }, []);

  const loadYouTubeData = useCallback(async () => {
    setYtLoading(true);
    setYtError('');
    setYtNeedsReauth(false);
    try {
      const result = await fetchYouTubeServerDashboard();
      setYtData(result);
      setYtOAuthConnected(true);
      saveCachedSnapshots(user?.uid, { youtube: result });
    } catch (err) {
      if (err instanceof YouTubeApiError && err.status === 401) {
        setYtOAuthConnected(false);
        setYtData(null);
        setYtNeedsReauth(true);
        saveCachedSnapshots(user?.uid, { youtube: null });
      }
      setYtError(getFriendlyYouTubeAuthError(err));
    } finally {
      setYtLoading(false);
    }
  }, [user?.uid]);

  const refreshYouTubeStatus = useCallback(async () => {
    setYtChecking(true);
    try {
      const st = await fetchYouTubeOAuthStatus();
      setYtOAuthConfigured(st.configured);
      setYtOAuthConnected(st.connected);
      if (st.connected) {
        void loadYouTubeData();
      } else {
        setYtData(null);
        saveCachedSnapshots(user?.uid, { youtube: null });
      }
    } catch {
      // Keep existing snapshot state on transient status errors
    } finally {
      setYtChecking(false);
    }
  }, [loadYouTubeData, user?.uid]);

  useEffect(() => {
    void refreshYouTubeStatus();
  }, [refreshYouTubeStatus]);

  useEffect(() => {
    const handleYtMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!ytPopupRef.current || event.source !== ytPopupRef.current) return;
      if (event.data?.provider !== 'youtube') return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopYouTubePolling();
        ytPopupRef.current = null;
        setYtConnecting(false);
        setYtError('');
        setYtPopupIssue(false);
        setYtNeedsReauth(false);
        setYtOAuthConnected(true);
        setSelectedAccount('youtube');
        void loadYouTubeData();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopYouTubePolling();
        ytPopupRef.current = null;
        setYtConnecting(false);
        setYtError(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : 'Autentikasi YouTube gagal.',
        );
      }
    };

    window.addEventListener('message', handleYtMessage);
    return () => {
      window.removeEventListener('message', handleYtMessage);
      stopYouTubePolling();
    };
  }, [loadYouTubeData, stopYouTubePolling]);

  const handleConnectYouTube = async () => {
    if (!ytOAuthConfigured && !ytChecking) {
      setYtShowSetup(true);
      setYtError('');
      return;
    }
    setYtConnecting(true);
    setYtError('');
    setYtPopupIssue(false);
    setYtNeedsReauth(false);
    try {
      const url = await fetchYouTubeAuthUrl();
      const popup = window.open(url, 'youtube_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setYtConnecting(false);
        setYtPopupIssue(true);
        setYtError(
          'Popup Google diblokir oleh browser. Izinkan popup untuk situs ini lalu klik Hubungkan YouTube kembali.',
        );
        return;
      }

      ytPopupRef.current = popup;
      stopYouTubePolling();
      ytPollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopYouTubePolling();
        ytPopupRef.current = null;
        setYtConnecting(false);
        try {
          const st = await fetchYouTubeOAuthStatus();
          setYtOAuthConfigured(st.configured);
          setYtOAuthConnected(st.connected);
          if (st.connected) {
            void loadYouTubeData();
          }
        } catch {
          // Ignore transient check failure after manual popup close
        }
      }, 500);
    } catch (err) {
      setYtConnecting(false);
      setYtShowSetup(true);
      setYtPopupIssue(isPopupFailureCode(err));
      setYtError(getFriendlyYouTubeAuthError(err));
    }
  };

  const handleDisconnectYouTube = async () => {
    clearYouTubeAccessToken();
    setYtError('');
    setYtPopupIssue(false);
    setYtNeedsReauth(false);
    try {
      await disconnectYouTubeSession();
      setYtOAuthConnected(false);
      setYtData(null);
      saveCachedSnapshots(user?.uid, { youtube: null });
      setSelectedAccount((curr) => (curr === 'youtube' ? null : curr));
    } catch (err) {
      setYtError(
        err instanceof Error ? err.message : 'Gagal memutus sesi YouTube.',
      );
    }
  };

  const handleCopyYtCallback = async () => {
    try {
      await navigator.clipboard.writeText(tiktokCallbackUrl);
      setCopiedYtCallback(true);
      setTimeout(() => setCopiedYtCallback(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const stopTikTokPolling = useCallback(() => {
    if (ttPollTimerRef.current !== null) {
      window.clearInterval(ttPollTimerRef.current);
      ttPollTimerRef.current = null;
    }
  }, []);

  const loadTikTokData = useCallback(async () => {
    setTtLoading(true);
    setTtError('');
    try {
      const payload = await fetchTikTokDashboard();
      setTtData(payload);
      setTtConnected(true);
      saveCachedSnapshots(user?.uid, { tiktok: payload });
    } catch (err) {
      if (err instanceof TikTokApiError && err.status === 401) {
        setTtConnected(false);
        setTtData(null);
        saveCachedSnapshots(user?.uid, { tiktok: null });
      }
      setTtError(
        err instanceof Error ? err.message : 'Gagal memuat data akun TikTok.',
      );
    } finally {
      setTtLoading(false);
    }
  }, [user?.uid]);

  const refreshTikTokStatus = useCallback(async () => {
    setTtChecking(true);
    try {
      const st = await fetchTikTokStatus();
      setTtConfigured(st.configured);
      setTtConnected(st.connected);
      if (st.connected) {
        void loadTikTokData();
      } else {
        setTtData(null);
        saveCachedSnapshots(user?.uid, { tiktok: null });
      }
    } catch {
      // Keep existing snapshot state on transient status errors
    } finally {
      setTtChecking(false);
    }
  }, [loadTikTokData, user?.uid]);

  useEffect(() => {
    void refreshTikTokStatus();
  }, [refreshTikTokStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!ttPopupRef.current || event.source !== ttPopupRef.current) return;
      if (event.data?.provider && event.data.provider !== 'tiktok') return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopTikTokPolling();
        ttPopupRef.current = null;
        setTtConnecting(false);
        setTtError('');
        setTtConnected(true);
        setSelectedAccount('tiktok');
        void loadTikTokData();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopTikTokPolling();
        ttPopupRef.current = null;
        setTtConnecting(false);
        setTtError(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : 'Autentikasi TikTok gagal.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopTikTokPolling();
    };
  }, [loadTikTokData, stopTikTokPolling]);

  const handleConnectTikTok = async (includeDisplayApi = false) => {
    setTtConnecting(true);
    setTtError('');
    try {
      const url = await fetchTikTokAuthUrl(includeDisplayApi);
      // Open TikTok's authorization URL directly in a popup (required in iframe preview)
      const popup = window.open(url, 'tiktok_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setTtConnecting(false);
        setTtError(
          'Popup TikTok diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.',
        );
        return;
      }

      ttPopupRef.current = popup;
      stopTikTokPolling();
      ttPollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopTikTokPolling();
        ttPopupRef.current = null;
        setTtConnecting(false);
        try {
          const st = await fetchTikTokStatus();
          setTtConfigured(st.configured);
          setTtConnected(st.connected);
          if (st.connected) {
            void loadTikTokData();
          }
        } catch {
          // Ignore transient check failure after manual popup close
        }
      }, 500);
    } catch (err) {
      setTtConnecting(false);
      setTtError(
        err instanceof Error ? err.message : 'Gagal memulai koneksi TikTok.',
      );
    }
  };

  const handleDisconnectTikTok = async () => {
    setTtError('');
    try {
      await disconnectTikTokSession();
      setTtConnected(false);
      setTtData(null);
      saveCachedSnapshots(user?.uid, { tiktok: null });
      setSelectedAccount((curr) => (curr === 'tiktok' ? null : curr));
    } catch (err) {
      setTtError(
        err instanceof Error ? err.message : 'Gagal memutus sesi TikTok.',
      );
    }
  };

  const handleCopyTikTokCallback = async () => {
    try {
      await navigator.clipboard.writeText(tiktokCallbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handlePrefillFromTikTok = (video: TikTokVideoMetric) => {
    resetForm('', video.title);
    setPlatform('TikTok');
    setPublishedDate(video.publishedAt || new Date().toISOString().slice(0, 10));
    setPostUrl(video.shareUrl);
    setViews(String(video.viewCount));
    setLikes(String(video.likeCount));
    setComments(String(video.commentCount));
    setAvgRetentionPct('');
    setNote(
      video.durationSec > 0
        ? `Durasi ${formatVideoDuration(video.durationSec)} · ${formatCompact(video.shareCount)} dibagikan.`
        : '',
    );
    setShowFormModal(true);
  };

  // --- Instagram OAuth handlers ---
  const stopInstagramPolling = useCallback(() => {
    if (igPollTimerRef.current !== null) {
      window.clearInterval(igPollTimerRef.current);
      igPollTimerRef.current = null;
    }
  }, []);

  const loadInstagramData = useCallback(async () => {
    setIgLoading(true);
    setIgError('');
    try {
      const payload = await fetchInstagramDashboard();
      setIgData(payload);
      setIgConnected(true);
      saveCachedSnapshots(user?.uid, { instagram: payload });
    } catch (err) {
      if (err instanceof InstagramApiError && err.status === 401) {
        setIgConnected(false);
        setIgData(null);
        saveCachedSnapshots(user?.uid, { instagram: null });
      }
      setIgError(
        err instanceof Error ? err.message : 'Gagal memuat data akun Instagram.',
      );
    } finally {
      setIgLoading(false);
    }
  }, [user?.uid]);

  const refreshInstagramStatus = useCallback(async () => {
    setIgChecking(true);
    try {
      const st = await fetchInstagramStatus();
      setIgConfigured(st.configured);
      setIgConnected(st.connected);
      if (st.mode) setIgMode(st.mode);
      if (st.connected) {
        void loadInstagramData();
      } else {
        setIgData(null);
        saveCachedSnapshots(user?.uid, { instagram: null });
      }
    } catch {
      // Keep existing snapshot state on transient status errors
    } finally {
      setIgChecking(false);
    }
  }, [loadInstagramData, user?.uid]);

  useEffect(() => {
    void refreshInstagramStatus();
  }, [refreshInstagramStatus]);

  useEffect(() => {
    const handleIgMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!igPopupRef.current || event.source !== igPopupRef.current) return;
      if (event.data?.provider !== 'instagram') return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopInstagramPolling();
        igPopupRef.current = null;
        setIgConnecting(false);
        setIgError('');
        setIgConnected(true);
        setSelectedAccount('instagram');
        void loadInstagramData();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopInstagramPolling();
        igPopupRef.current = null;
        setIgConnecting(false);
        setIgError(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : 'Autentikasi Instagram gagal.',
        );
      }
    };

    window.addEventListener('message', handleIgMessage);
    return () => {
      window.removeEventListener('message', handleIgMessage);
      stopInstagramPolling();
    };
  }, [loadInstagramData, stopInstagramPolling]);

  const handleConnectInstagram = async (
    mode: InstagramAuthMode = 'instagram',
    includeInsights = false,
    includeBusiness = false,
  ) => {
    if (!igConfigured && !igChecking) {
      setIgShowSetup(true);
      setIgError('');
      return;
    }
    setIgMode(mode);
    setIgConnecting(true);
    setIgError('');
    try {
      const url = await fetchInstagramAuthUrl(mode, includeInsights, includeBusiness);
      const popup = window.open(url, 'instagram_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setIgConnecting(false);
        setIgError(
          'Popup Instagram diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.',
        );
        return;
      }

      igPopupRef.current = popup;
      stopInstagramPolling();
      igPollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopInstagramPolling();
        igPopupRef.current = null;
        setIgConnecting(false);
        try {
          const st = await fetchInstagramStatus();
          setIgConfigured(st.configured);
          setIgConnected(st.connected);
          if (st.mode) setIgMode(st.mode);
          if (st.connected) {
            void loadInstagramData();
          }
        } catch {
          // Ignore transient check failure after manual popup close
        }
      }, 500);
    } catch (err) {
      setIgConnecting(false);
      setIgShowSetup(true);
      setIgError(
        err instanceof Error ? err.message : 'Gagal memulai koneksi Instagram.',
      );
    }
  };

  const handleDisconnectInstagram = async () => {
    setIgError('');
    try {
      await disconnectInstagramSession();
      setIgConnected(false);
      setIgData(null);
      saveCachedSnapshots(user?.uid, { instagram: null });
      setSelectedAccount((curr) => (curr === 'instagram' ? null : curr));
    } catch (err) {
      setIgError(
        err instanceof Error ? err.message : 'Gagal memutus sesi Instagram.',
      );
    }
  };

  const handleCopyIgCallback = async () => {
    try {
      await navigator.clipboard.writeText(tiktokCallbackUrl);
      setCopiedIgCallback(true);
      setTimeout(() => setCopiedIgCallback(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handlePrefillFromInstagram = (item: InstagramMediaMetric) => {
    resetForm('', item.caption.slice(0, 80));
    setPlatform('Instagram Reels');
    setPublishedDate(item.publishedAt || new Date().toISOString().slice(0, 10));
    setPostUrl(item.permalink);
    setViews(String(item.viewsCount ?? item.reachCount ?? 0));
    setLikes(String(item.likeCount));
    setComments(String(item.commentsCount));
    setAvgRetentionPct('');
    setNote(
      item.savedCount !== null || item.sharesCount !== null
        ? `${formatCompact(item.savedCount || 0)} disimpan · ${formatCompact(item.sharesCount || 0)} dibagikan.`
        : '',
    );
    setShowFormModal(true);
  };

  // Handle quick-connect trigger coming from Sidebar "Performa" shortcuts
  useEffect(() => {
    if (!pendingSocialConnect) return;
    const target = pendingSocialConnect;
    setPendingSocialConnect(null);
    setHighlightedPlatform(target);

    const targetConnected =
      (target === 'youtube' && ytOAuthConnected) ||
      (target === 'instagram' && igConnected) ||
      (target === 'tiktok' && ttConnected);

    if (targetConnected) {
      setSelectedAccount(target);
      window.setTimeout(() => {
        detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      cardsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (target === 'instagram' && !igChecking && !igConfigured) {
        setIgShowSetup(true);
      } else if (target === 'tiktok' && !ttChecking && !ttConfigured) {
        setTtShowSetup(true);
      } else if (target === 'youtube' && !ytChecking && !ytOAuthConfigured) {
        setYtShowSetup(true);
      }
    }

    const timer = window.setTimeout(() => {
      setHighlightedPlatform((curr) => (curr === target ? null : curr));
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [
    pendingSocialConnect,
    setPendingSocialConnect,
    ytOAuthConnected,
    ytChecking,
    ytOAuthConfigured,
    igConnected,
    igChecking,
    igConfigured,
    ttConnected,
    ttChecking,
    ttConfigured,
  ]);

  const persistLogs = (next: SocialPerformanceLog[]) => {
    setLogs(next);
    saveLogs(user?.uid, next);
  };

  const resetForm = (prefillPlannerId = '', prefillTitle = '') => {
    setSelectedPlannerId(prefillPlannerId);
    setTitle(prefillTitle);
    setPlatform('YouTube Shorts');
    setPublishedDate(new Date().toISOString().slice(0, 10));
    setPostUrl('');
    setViews('');
    setLikes('');
    setComments('');
    setAvgRetentionPct('');
    setNote('');
  };

  const handleOpenAdd = (prefillPlannerId = '', prefillTitle = '') => {
    resetForm(prefillPlannerId, prefillTitle);
    setShowFormModal(true);
  };

  const handlePrefillFromYouTube = (video: YouTubeVideoMetric) => {
    resetForm('', video.title);
    setPlatform('YouTube Shorts');
    setPublishedDate(video.publishedAt || new Date().toISOString().slice(0, 10));
    setPostUrl(video.url);
    setViews(String(video.viewCount));
    setLikes(String(video.likeCount));
    setComments(String(video.commentCount));
    setAvgRetentionPct(
      video.avgViewPercentage !== null ? String(Math.round(video.avgViewPercentage)) : '',
    );
    setNote(
      video.avgViewDurationSec !== null
        ? `Rata-rata ditonton ${formatVideoDuration(video.avgViewDurationSec)} dari durasi ${formatVideoDuration(video.durationSec)}.`
        : '',
    );
    setShowFormModal(true);
  };

  const handlePickPlanner = (id: string) => {
    setSelectedPlannerId(id);
    const match = plannerItems.find((p) => p.id === id);
    if (match) {
      setTitle(match.title);
    }
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const safeUrl = sanitizeSafeUrl(postUrl) || '';
    const retentionRaw = avgRetentionPct.trim();
    const parsedRetention = retentionRaw
      ? Math.max(0, Math.min(100, Number(retentionRaw) || 0))
      : null;

    const newItem: SocialPerformanceLog = {
      id: `perf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      platform,
      publishedDate,
      postUrl: safeUrl,
      views: Math.max(0, Math.round(Number(views) || 0)),
      likes: Math.max(0, Math.round(Number(likes) || 0)),
      comments: Math.max(0, Math.round(Number(comments) || 0)),
      avgRetentionPct: parsedRetention,
      note: note.trim(),
      plannerId: selectedPlannerId || undefined,
    };

    persistLogs([newItem, ...logs]);
    setShowFormModal(false);
    resetForm();
  };

  const handleDeleteLog = (id: string) => {
    persistLogs(logs.filter((item) => item.id !== id));
  };

  const readyToPublish = useMemo(
    () =>
      plannerItems
        .filter((p) => p.status !== 'Selesai Dipublikasikan')
        .slice(0, 6),
    [plannerItems],
  );

  const visibleLogs = useMemo(
    () =>
      filterPlatform === 'Semua'
        ? logs
        : logs.filter((l) => l.platform === filterPlatform),
    [logs, filterPlatform],
  );

  const visibleYouTubeVideos = useMemo(() => {
    const list = ytData?.videos || [];
    return ytFilter === 'shorts' ? list.filter((v) => v.isShortCandidate) : list;
  }, [ytData, ytFilter]);

  const handleRefreshAllConnected = () => {
    if (ytOAuthConnected) void loadYouTubeData();
    if (igConnected) void loadInstagramData();
    if (ttConnected) void loadTikTokData();
  };

  const handleToggleAccountDetail = (account: AccountKey) => {
    setSelectedAccount((curr) => {
      const next = curr === account ? null : account;
      if (next !== null) {
        window.setTimeout(() => {
          detailSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          });
        }, 50);
      }
      return next;
    });
  };

  const handleInspectAccountFromDashboard = (account: AccountKey) => {
    setActiveTab('overview');
    setSelectedAccount(account);
    window.setTimeout(() => {
      detailSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  // Single unified analytics bundle driven directly by live OAuth data + manual logs
  const growthBundle = useMemo(
    () =>
      buildGrowthAnalyticsBundle({
        ytData: ytOAuthConnected ? ytData : null,
        igData: igConnected ? igData : null,
        ttData: ttConnected ? ttData : null,
        manualLogs: logs,
        period,
      }),
    [ytOAuthConnected, ytData, igConnected, igData, ttConnected, ttData, logs, period],
  );

  const materialTopics = useMemo(() => {
    const set = new Set<string>();
    for (const a of analyses) {
      if (a.topic?.trim()) set.add(a.topic.trim());
      else if (a.title?.trim()) set.add(a.title.trim());
      if (set.size >= 8) break;
    }
    for (const i of ideas) {
      if (i.mainTopic?.trim()) set.add(i.mainTopic.trim());
      if (set.size >= 10) break;
    }
    return Array.from(set).slice(0, 10);
  }, [analyses, ideas]);

  const handleRunStrategyAnalysis = async () => {
    if (analyzing) return;
    if (!growthBundle.hasAnyData) {
      setAnalyzeError(
        'Belum ada data akun atau catatan tayang yang terbaca. Hubungkan minimal 1 akun sosmed atau catat hasil tayang terlebih dahulu.',
      );
      return;
    }

    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    setAnalyzing(true);
    setAnalyzeError('');
    setAnalyzeStatus('Membaca data performa akun tertaut & menyusun strategi pertumbuhan...');

    try {
      const res = await callProtectedApi<{ report: GrowthStrategistReport }>(
        '/api/ai/growth-strategist/analyze',
        {
          analyticsContext: growthBundle,
          periodLabel: PERIOD_LABELS[period],
          materialTopics,
          existingIdeas: ideas.slice(0, 12).map((i) => ({
            title: i.title,
            mainTopic: i.mainTopic,
            format: i.format,
            status: i.status,
          })),
          creatorGoal: creatorGoal.trim(),
        },
        {
          onStatus: (msg) => setAnalyzeStatus(msg),
          signal: controller.signal,
          timeoutMs: 90_000,
        },
      );
      setReport(res.report);
      if (activeTab === 'overview') {
        setActiveTab('insights');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      setAnalyzeError(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun analisis AI Growth Strategist. Silakan coba lagi.',
      );
    } finally {
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      setAnalyzing(false);
      setAnalyzeStatus('');
    }
  };

  const handleSendChatQuestion = async (question: string) => {
    if (chatSending) return;
    const userMsg: GrowthChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: question,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatSending(true);
    setChatError('');
    setChatStatus('Menganalisis data aktual akun Anda...');

    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      const res = await callProtectedApi<{
        answer: {
          text: string;
          structured: GrowthChatStructuredAnswer;
        };
      }>(
        '/api/ai/growth-strategist/chat',
        {
          question,
          analyticsContext: growthBundle,
          periodLabel: PERIOD_LABELS[period],
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          materialTopics,
        },
        {
          onStatus: (msg) => setChatStatus(msg),
          signal: controller.signal,
          timeoutMs: 75_000,
        },
      );

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer.text,
          createdAt: new Date().toISOString(),
          structured: res.answer.structured,
        },
      ]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 499) return;
      setChatError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses pertanyaan AI Chat. Silakan coba lagi.',
      );
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      setChatSending(false);
      setChatStatus('');
    }
  };

  const handleSendPredictionToPipeline = async (
    prediction: NextContentPredictionItem,
    titleIndex: number,
    hookIndex: number,
    target: 'idea' | 'planner' | 'script',
  ) => {
    const chosenTitle = prediction.titleOptions[titleIndex] || prediction.mainTopic;
    const chosenHook = prediction.hookOptions[hookIndex] || '';
    const idea = await saveIdea({
      analysisId: analyses[0]?.id || '',
      title: chosenTitle,
      mainTopic: prediction.mainTopic,
      targetAudience: 'Audiens Edukasi Indonesia',
      hook: chosenHook,
      angle: `[AI Growth Strategist · ${prediction.recommendedPlatform}] ${prediction.whyPredictedToPerform}`,
      summary: prediction.contentOutline,
      keyMessage: prediction.mainTopic,
      format: normalizeIdeaFormat(prediction.format),
      estimatedDuration: prediction.estimatedDuration || '45 detik',
      visualSuggestions: prediction.visualDirection,
      whyWorthCreating: prediction.basisEvidence,
      status: target === 'script' ? 'in_production' : target === 'planner' ? 'planned' : 'draft',
    });

    if (target === 'planner') {
      await savePlannerItem(
        {
          ideaId: idea.id,
          analysisId: idea.analysisId,
          title: idea.title,
          format: idea.format,
          scheduledDate: UNSCHEDULED_DATE_SENTINEL,
          deadlineDate: UNSCHEDULED_DATE_SENTINEL,
          weekLabel: 'Belum Ditanggali',
          monthKey: UNSCHEDULED_MONTH_KEY,
          status: 'Backlog',
          notes: `[${prediction.recommendedPlatform}] Rekomendasi AI Growth Strategist — atur tanggal tayang di Planner.`,
        },
        { source: 'manual' },
      );
      setWorkflowToast(`"${idea.title}" masuk ke Bank Ide & Content Planner.`);
    } else if (target === 'script') {
      setSelectedIdeaForScript(idea);
      setActiveModule('naskah');
    } else {
      setWorkflowToast(`"${idea.title}" tersimpan di Bank Ide.`);
    }
  };

  const handleCreateRevisionScript = async (audit: ContentDoctorAuditItem) => {
    const idea = await saveIdea({
      analysisId: analyses[0]?.id || '',
      title: `Revisi: ${audit.contentTitle}`.slice(0, 180),
      mainTopic: audit.contentTitle,
      targetAudience: 'Audiens Edukasi Indonesia',
      hook: audit.hookFix,
      angle: `[Content Doctor · ${audit.platform}] ${audit.diagnosticIssue}`,
      summary: audit.narrativeAndDurationFix,
      keyMessage: audit.contentTitle,
      format: 'Video edukasi singkat',
      estimatedDuration: '35–50 detik',
      visualSuggestions: audit.ctaAndVisualFix,
      whyWorthCreating: `Perbaikan prioritas ${audit.priority}: ${audit.diagnosticIssue}`,
      status: 'in_production',
    });
    setSelectedIdeaForScript(idea);
    setActiveModule('naskah');
  };

  const handleAdd7DayActionToPlanner = async (item: GrowthPlan7DayItem) => {
    await savePlannerItem(
      {
        ideaId: '',
        analysisId: analyses[0]?.id || '',
        title: `${item.dayRange}: ${item.deliverable}`.slice(0, 180),
        format: 'Video edukasi singkat',
        scheduledDate: UNSCHEDULED_DATE_SENTINEL,
        deadlineDate: UNSCHEDULED_DATE_SENTINEL,
        weekLabel: 'Belum Ditanggali',
        monthKey: UNSCHEDULED_MONTH_KEY,
        status: 'Backlog',
        notes: `[Rencana 7 Hari Growth Strategist] ${item.action} | Indikator: ${item.successMetric}`,
      },
      { source: 'manual' },
    );
    setWorkflowToast(`Tugas "${item.deliverable}" ditambahkan ke backlog Content Planner.`);
  };

  const showInstagramDetail =
    selectedAccount === 'instagram' || Boolean(igError);
  const showTikTokDetail =
    selectedAccount === 'tiktok' || Boolean(ttError);
  const showYouTubeDetail =
    selectedAccount === 'youtube' || Boolean(ytError);

  const isRefreshingAny = ytLoading || igLoading || ttLoading;

  return (
    <div className="space-y-5">
      {/* Unified Header Bar: Analytics + AI Growth Strategist */}
      <div className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-lg font-semibold text-[#1B2B31] dark:text-[#EAF2F4] tracking-tight">
                Analitik &amp; Growth AI
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#587078] dark:text-[#98AEB6] tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
                <span>Terakhir diperbarui: {formatFetchedTimestamp(growthBundle.latestFetchedAt)}</span>
              </span>
            </div>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Satu ruang kerja untuk memantau performa akun YouTube, Instagram, dan TikTok, diagnosis konten, strategi pertumbuhan 7–30 hari, dan AI Chat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Filter periode data"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EDF6F6] dark:bg-[#0E1619] border border-[#D5E6E7] dark:border-[#253740]"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPeriod(opt)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    period === opt
                      ? 'bg-white dark:bg-[#162126] text-[#1B2B31] dark:text-[#EAF2F4] border border-[#D5E6E7] dark:border-[#253740]'
                      : 'text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4]'
                  }`}
                >
                  {PERIOD_LABELS[opt]}
                </button>
              ))}
            </div>

            {growthBundle.connectedPlatformCount > 0 && (
              <button
                type="button"
                onClick={handleRefreshAllConnected}
                disabled={isRefreshingAny}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#1B282E] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] disabled:opacity-60 text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2] ${isRefreshingAny ? 'animate-spin' : ''}`}
                />
                <span>Sinkronkan</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenAdd()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-white dark:bg-[#1B282E] hover:bg-[#EDF6F6] dark:hover:bg-[#22323A] text-xs font-medium text-[#1B2B31] dark:text-[#EAF2F4] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F7682] dark:text-[#25A4B2]" />
              <span>Catat Tayang</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunStrategyAnalysis()}
              disabled={analyzing || !growthBundle.hasAnyData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#0F7682] hover:bg-[#0B606B] dark:bg-[#25A4B2] dark:hover:bg-[#3BB6C4] disabled:opacity-60 text-white dark:text-[#14171D] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {analyzing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>{analyzing ? 'Menganalisis...' : report ? 'Perbarui Strategi AI' : 'Analisis Strategi AI'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-[#D5E6E7] dark:border-[#253740]">
          <div
            role="tablist"
            aria-label="Bagian Analitik dan Growth AI"
            className="flex items-center gap-1 overflow-x-auto pb-0.5"
          >
            {ANALYTICS_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#E6F4F5] dark:bg-[#25A4B2]/14 text-[#1B2B31] dark:text-[#EAF2F4] border border-[#B4DCE0] dark:border-[#25A4B2]/30'
                      : 'text-[#587078] dark:text-[#98AEB6] hover:text-[#1B2B31] dark:hover:text-[#EAF2F4] hover:bg-[#EDF6F6] dark:hover:bg-[#1B282E] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isActive ? 'text-[#0F7682] dark:text-[#25A4B2]' : 'text-[#587078] dark:text-[#98AEB6]'
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={creatorGoal}
            onChange={(e) => setCreatorGoal(e.target.value)}
            placeholder="Target fokus opsional (mis. naikkan save IG / retensi Shorts)"
            className="w-full lg:w-72 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#D5E6E7] dark:border-[#253740] bg-[#F5FAFA] dark:bg-[#1B282E] text-xs text-[#1B2B31] dark:text-[#EAF2F4] placeholder:text-[#587078] dark:placeholder:text-[#98AEB6] focus:outline-none focus:border-[#0F7682] dark:focus:border-[#25A4B2]"
          />
        </div>
      </div>

      {analyzing && analyzeStatus && (
        <div className="rounded-xl border border-[#B4DCE0] dark:border-[#25A4B2]/30 bg-[#E6F4F5] dark:bg-[#25A4B2]/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#1B2B31] dark:text-[#EAF2F4]">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F7682] dark:text-[#25A4B2] shrink-0" />
            <span className="truncate">{analyzeStatus}</span>
          </div>
          <button
            type="button"
            onClick={() => analyzeAbortRef.current?.abort()}
            className="px-2.5 py-1 rounded-lg border border-[#B4DCE0] dark:border-[#25A4B2]/30 bg-white dark:bg-[#162126] text-[11px] font-medium cursor-pointer shrink-0"
          >
            Batalkan
          </button>
        </div>
      )}

      {analyzeError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-[#FDF3F3] dark:bg-rose-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{analyzeError}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleRunStrategyAnalysis()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {workflowToast && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-500/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
          <span>{workflowToast}</span>
          <button
            type="button"
            onClick={() => setWorkflowToast('')}
            className="text-[11px] font-medium underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {activeTab === 'insights' && (
        <AiInsightsTab
          report={report}
          analyzing={analyzing}
          onRunAnalysis={() => void handleRunStrategyAnalysis()}
          onSendPredictionToPipeline={handleSendPredictionToPipeline}
        />
      )}

      {activeTab === 'diagnosis' && (
        <ContentDiagnosisTab
          report={report}
          analyzing={analyzing}
          onRunAnalysis={() => void handleRunStrategyAnalysis()}
          onCreateRevisionScript={handleCreateRevisionScript}
        />
      )}

      {activeTab === 'strategy' && (
        <GrowthStrategyTab
          report={report}
          analyzing={analyzing}
          onRunAnalysis={() => void handleRunStrategyAnalysis()}
          onAdd7DayActionToPlanner={handleAdd7DayActionToPlanner}
        />
      )}

      {activeTab === 'chat' && (
        <AiChatTab
          bundle={growthBundle}
          messages={chatMessages}
          sending={chatSending}
          statusMsg={chatStatus}
          errorMsg={chatError}
          onSendQuestion={handleSendChatQuestion}
          onClearChat={() => setChatMessages([])}
        />
      )}

      {activeTab === 'overview' && (
        <>
          <OverviewAnalyticsTab
            bundle={growthBundle}
            report={report}
            analyzing={analyzing}
            onRunAnalysis={() => void handleRunStrategyAnalysis()}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onConnectAccounts={() =>
              cardsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            onInspectAccount={handleInspectAccountFromDashboard}
          />

          {/* Simple Linked Account Cards (Click to Reveal Content & Details) */}
      <section ref={cardsSectionRef} className="space-y-3 scroll-mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
              Akun Sosmed Tertaut
            </h3>
            <p className="text-xs text-[#587078] dark:text-[#98AEB6]">
              Klik kartu akun yang terhubung untuk membuka daftar konten dan detail metriknya. Sesi tetap masuk hingga Anda menekan Putuskan Sesi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLATFORMS.map((p) => {
            const meta = PLATFORM_META[p];
            const isYouTube = p === 'YouTube Shorts';
            const isInstagram = p === 'Instagram Reels';
            const isTikTok = p === 'TikTok';
            const accountKey: AccountKey = isYouTube
              ? 'youtube'
              : isInstagram
                ? 'instagram'
                : 'tiktok';

            const isConnected =
              (isYouTube && ytOAuthConnected) ||
              (isInstagram && igConnected) ||
              (isTikTok && ttConnected);
            const isSelected = selectedAccount === accountKey;
            const isHighlighted = highlightedPlatform === accountKey;

            const avatarUrl = isYouTube
              ? ytData?.channel.thumbnailUrl
              : isInstagram
                ? igData?.profile.avatarUrl
                : ttData?.profile.avatarUrl;

            const accountName = isYouTube
              ? ytData?.channel.title || 'Channel YouTube'
              : isInstagram
                ? igData
                  ? `@${igData.profile.username}`
                  : 'Akun Instagram'
                : ttData?.profile.displayName || 'Akun TikTok';

            const summaryLine = isYouTube
              ? ytData
                ? `${formatCompact(ytData.channel.subscriberCount)} subscriber · ${ytData.channel.videoCount.toLocaleString('id-ID')} video`
                : 'Memuat ringkasan channel...'
              : isInstagram
                ? igData
                  ? `${formatCompact(igData.profile.followersCount)} pengikut · ${igData.profile.mediaCount.toLocaleString('id-ID')} postingan`
                  : 'Memuat ringkasan profil...'
                : ttData
                  ? ttData.hasDisplayApiScopes
                    ? `${formatCompact(ttData.profile.followerCount)} followers · ${ttData.profile.videoCount.toLocaleString('id-ID')} video`
                    : `${ttData.profile.displayName} · Login Kit aktif`
                  : 'Memuat ringkasan profil...';

            const hasAccountError =
              (isYouTube && Boolean(ytError)) ||
              (isInstagram && Boolean(igError)) ||
              (isTikTok && Boolean(ttError));

            if (isConnected) {
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleToggleAccountDetail(accountKey)}
                  aria-expanded={isSelected}
                  className={`${meta.cardClass} w-full text-left rounded-xl p-4 space-y-3 transition-colors cursor-pointer hover:bg-[#F5FAFA] dark:hover:bg-[#1B282E] ${
                    isSelected || isHighlighted
                      ? 'border-[#0F7682] dark:border-[#25A4B2] ring-1 ring-[#0F7682] dark:ring-[#25A4B2]'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={accountName}
                          className="w-10 h-10 rounded-lg object-cover border border-[#D5E6E7] dark:border-[#253740] shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
                          {isYouTube ? (
                            <Youtube className="w-5 h-5" />
                          ) : isInstagram ? (
                            <Instagram className="w-5 h-5" />
                          ) : (
                            <Music2 className="w-5 h-5" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[11px] font-medium ${meta.accentText}`}>
                            {isYouTube ? 'YouTube' : isInstagram ? 'Instagram' : 'TikTok'}
                          </span>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              hasAccountError ? 'bg-cyan-500' : 'bg-emerald-500'
                            }`}
                          />
                        </div>
                        <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4] truncate">
                          {accountName}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F7682] dark:text-[#25A4B2] shrink-0 whitespace-nowrap">
                      <span>{isSelected ? 'Tutup' : 'Detail'}</span>
                      {isSelected ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </div>

                  <p className="text-xs text-[#587078] dark:text-[#98AEB6] tabular-nums truncate">
                    {summaryLine}
                  </p>
                </button>
              );
            }

            return (
              <div
                key={p}
                className={`${meta.cardClass} rounded-xl p-4 space-y-3 transition-colors ${
                  isHighlighted ? 'border-[#0F7682] dark:border-[#25A4B2] ring-1 ring-[#0F7682] dark:ring-[#25A4B2]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#F5FAFA] dark:bg-[#1B282E] border border-[#D5E6E7] dark:border-[#253740] text-[#0F7682] dark:text-[#25A4B2] flex items-center justify-center shrink-0">
                      {isYouTube ? (
                        <Youtube className="w-4 h-4" />
                      ) : isInstagram ? (
                        <Instagram className="w-4 h-4" />
                      ) : (
                        <Music2 className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1B2B31] dark:text-[#EAF2F4]">
                        {isYouTube ? 'YouTube' : isInstagram ? 'Instagram' : 'TikTok'}
                      </p>
                      <p className="text-[11px] text-[#587078] dark:text-[#98AEB6]">
                        Belum terhubung
                      </p>
                    </div>
                  </div>
                  {(isYouTube ? ytChecking : isInstagram ? igChecking : ttChecking) ? (
                    <ContentStatusLabel label="Mengecek..." tone="neutral" />
                  ) : (isYouTube ? ytOAuthConfigured : isInstagram ? igConfigured : ttConfigured) ? (
                    <ContentStatusLabel label="Siap" tone="sky" />
                  ) : (
                    <ContentStatusLabel label="Setup App" tone="neutral" />
                  )}
                </div>

                {isYouTube && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConnectYouTube()}
                      disabled={ytConnecting}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white hover:bg-slate-50 text-[#1f1f1f] border border-[#747775]/40 text-xs font-semibold shadow-xs disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {ytConnecting ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                      ) : (
                        <GoogleGIcon />
                      )}
                      <span>
                        {ytConnecting
                          ? 'Menghubungkan...'
                          : ytNeedsReauth
                            ? 'Hubungkan Ulang YouTube'
                            : 'Hubungkan YouTube'}
                      </span>
                    </button>
                    {!ytOAuthConfigured && (
                      <button
                        type="button"
                        onClick={() => setYtShowSetup((prev) => !prev)}
                        className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-sky-900 dark:text-sky-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <span>{ytShowSetup ? 'Tutup Panduan' : 'Panduan'}</span>
                      </button>
                    )}
                  </div>
                )}

                {isInstagram && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConnectInstagram('instagram')}
                      disabled={igConnecting}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-xs disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {igConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Instagram className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {igConnecting ? 'Menghubungkan...' : 'Hubungkan Instagram'}
                      </span>
                    </button>
                    {igConfigured ? (
                      <button
                        type="button"
                        onClick={() => void handleConnectInstagram('facebook')}
                        disabled={igConnecting}
                        className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-blue-800 dark:text-sky-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        title="Gunakan jika Meta App Anda memakai API setup with Facebook login"
                      >
                        <span>Via Facebook Login</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIgShowSetup((prev) => !prev)}
                        className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-sky-900 dark:text-sky-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <span>{igShowSetup ? 'Tutup Panduan' : 'Panduan'}</span>
                      </button>
                    )}
                  </div>
                )}

                {isTikTok && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!ttConfigured && !ttChecking) {
                          setTtShowSetup(true);
                        } else {
                          void handleConnectTikTok();
                        }
                      }}
                      disabled={ttConnecting}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-semibold shadow-xs disabled:opacity-60 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {ttConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Music2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {ttConnecting ? 'Menghubungkan...' : 'Hubungkan TikTok'}
                      </span>
                    </button>
                    {!ttConfigured && (
                      <button
                        type="button"
                        onClick={() => setTtShowSetup((prev) => !prev)}
                        className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-sky-900 dark:text-sky-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <span>{ttShowSetup ? 'Tutup Panduan' : 'Panduan'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div ref={detailSectionRef} className="space-y-4 scroll-mt-4">

      {/* Instagram Developer Setup Guide (shown when secrets aren't configured yet) */}
      {!igConfigured && !igConnected && igShowSetup && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Setup Koneksi Instagram (Instagram Login / Facebook Login · Meta Graph API v21)
              </h3>
              <p className="text-[11px] text-sky-900/80 dark:text-slate-300 mt-0.5">
                Server mendukung <strong>API setup with Instagram login</strong> maupun <strong>API setup with Facebook login</strong> (khusus akun Instagram Bisnis/Kreator):
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIgShowSetup(false)}
              className="p-1 rounded-lg text-sky-800 dark:text-sky-200 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup panduan Instagram"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            <li>
              Buka aplikasi Anda di{' '}
              <a
                href="https://developers.facebook.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-700 dark:text-sky-300 underline"
              >
                Meta for Developers
              </a>
              . Jika hanya muncul <strong>API setup with Facebook login</strong>, pastikan akun Instagram Bisnis/Kreator Anda sudah ditautkan ke sebuah Halaman Facebook dan gunakan tombol <strong>Via Facebook Login</strong> setelah selesai setup.
            </li>
            <li>
              Daftarkan <strong>Valid OAuth Redirect URI</strong> berikut (di <em>Facebook Login → Settings</em> atau <em>Instagram → API setup with Instagram login</em>):
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 text-[11px] font-mono break-all text-slate-900 dark:text-slate-100">
                  {tiktokCallbackUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyIgCallback()}
                  className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                >
                  {copiedIgCallback ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedIgCallback ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </li>
            <li>
              Masukkan{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                INSTAGRAM_CLIENT_ID
              </code>{' '}
              (App ID) dan{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                INSTAGRAM_CLIENT_SECRET
              </code>{' '}
              (App Secret) pada panel <strong>Settings → Secrets</strong>, lalu klik <strong>Cek</strong>.
            </li>
          </ol>
        </section>
      )}

      {/* Live Instagram Profile & Media Panel (Click-to-Inspect) */}
      {showInstagramDetail && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {igData?.profile.avatarUrl ? (
                <img
                  src={igData.profile.avatarUrl}
                  alt={igData.profile.username}
                  className="w-11 h-11 rounded-2xl object-cover border border-white/60 dark:border-white/10 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Instagram className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {igData ? `@${igData.profile.username}` : 'Akun Instagram Terhubung'}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Detail &amp; daftar konten Instagram (sesi tersimpan aman hingga Anda putuskan).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {igConnected && (
                <>
                  <button
                    type="button"
                    onClick={() => void loadInstagramData()}
                    disabled={igLoading}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${igLoading ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectInstagram()}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Putuskan Sesi</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                title="Tutup detail Instagram"
                aria-label="Tutup detail Instagram"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {igError && (
            <div className="rounded-2xl glass-rose p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
                <span>{igError}</span>
              </div>
              {igConfigured && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={
                      igMode === 'facebook'
                        ? () => void handleConnectInstagram('facebook')
                        : igConnected
                          ? () => void loadInstagramData()
                          : () => void handleConnectInstagram('instagram')
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {igMode === 'facebook'
                        ? 'Pilih Ulang Halaman'
                        : igConnected
                          ? 'Coba Lagi'
                          : 'Hubungkan Ulang Instagram'}
                    </span>
                  </button>
                  {igMode === 'facebook' && (
                    <button
                      type="button"
                      onClick={() => void handleConnectInstagram('facebook', false, true)}
                      className="glass-input inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-900 dark:text-rose-100 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Coba + Izin Business</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {igLoading && !igData && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="glass-input rounded-2xl p-4 h-20" />
              ))}
            </div>
          )}

          {igData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Followers</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(igData.profile.followersCount)}
                  </p>
                </div>
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Video className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Postingan</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {igData.profile.mediaCount.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Mengikuti</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(igData.profile.followsCount)}
                  </p>
                </div>
              </div>

              {igData.note && (
                <div className="rounded-2xl glass-sky px-4 py-3 text-[11px] text-[#0B5C66] dark:text-[#9BE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#0F7682] dark:text-[#57C2CE]" />
                    <span>{igData.note}</span>
                  </div>
                  {igMode === 'facebook' && !igData.insightsAvailable && igConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleConnectInstagram('facebook', true)}
                      disabled={igConnecting}
                      className="shrink-0 glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#0B5C66] dark:text-[#9BE2E8] hover:bg-white dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${igConnecting ? 'animate-spin' : ''}`} />
                      <span>Minta Izin Insights</span>
                    </button>
                  )}
                </div>
              )}

              {igData.media.length === 0 ? (
                <div className="glass-sky rounded-2xl p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Belum ada postingan Instagram yang terbaca
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Setelah postingan Reels/Video publik tersedia, daftar statistiknya akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {igData.media.map((item) => (
                    <div
                      key={item.id}
                      className="glass-input rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {item.thumbnailUrl && (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.caption.slice(0, 40)}
                            className="w-16 h-20 rounded-xl object-cover border border-white/50 dark:border-white/10 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ContentStatusLabel label="IG Reels" tone="sky" />
                            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {item.publishedAt || item.mediaType}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                            {item.caption}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            {item.viewsCount !== null && (
                              <span>{formatCompact(item.viewsCount)} tayangan</span>
                            )}
                            {item.reachCount !== null && (
                              <span>{formatCompact(item.reachCount)} jangkauan</span>
                            )}
                            <span>{formatCompact(item.likeCount)} suka</span>
                            <span>{formatCompact(item.commentsCount)} komentar</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePrefillFromInstagram(item)}
                          className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <ClipboardPlus className="w-3.5 h-3.5" />
                          <span>Salin ke Evaluasi</span>
                        </button>
                        {item.permalink && (
                          <a
                            href={item.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-xl glass-input text-sky-600 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            title="Buka di Instagram"
                            aria-label="Buka di Instagram"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TikTok Developer Setup Guide (shown when secrets aren't configured yet) */}
      {!ttConfigured && !ttConnected && ttShowSetup && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Setup Koneksi TikTok (Login Kit &amp; Display API v2)
              </h3>
              <p className="text-[11px] text-sky-900/80 dark:text-slate-300 mt-0.5">
                Alur koneksi TikTok sudah terpasang di server. Lengkapi 3 langkah di bawah agar tombol <strong>Hubungkan TikTok</strong> langsung aktif:
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTtShowSetup(false)}
              className="p-1 rounded-lg text-sky-800 dark:text-sky-200 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup panduan TikTok"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            <li>
              Buat aplikasi / Sandbox di{' '}
              <a
                href="https://developers.tiktok.com/apps/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-700 dark:text-sky-300 underline"
              >
                TikTok for Developers
              </a>
              , lalu aktifkan <strong>Login Kit</strong> (izin{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                user.info.basic
              </code>
              ). Jika Sandbox/aplikasi Anda menyediakan <strong>Display API</strong>, Anda juga dapat menambah izin{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                user.info.stats, video.list
              </code>{' '}
              secara opsional.
            </li>
            <li>
              Daftarkan <strong>Redirect URI</strong> berikut di pengaturan Login Kit TikTok:
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 text-[11px] font-mono break-all text-slate-900 dark:text-slate-100">
                  {tiktokCallbackUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyTikTokCallback()}
                  className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                >
                  {copiedCallback ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCallback ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </li>
            <li>
              Masukkan{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                TIKTOK_CLIENT_KEY
              </code>{' '}
              dan{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                TIKTOK_CLIENT_SECRET
              </code>{' '}
              pada panel <strong>Settings → Secrets</strong>, lalu klik <strong>Cek Status</strong>.
            </li>
          </ol>
        </section>
      )}

      {/* Live TikTok Profile & Videos Panel (Click-to-Inspect) */}
      {showTikTokDetail && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {ttData?.profile.avatarUrl ? (
                <img
                  src={ttData.profile.avatarUrl}
                  alt={ttData.profile.displayName}
                  className="w-11 h-11 rounded-2xl object-cover border border-white/60 dark:border-white/10 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Music2 className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {ttData ? ttData.profile.displayName : 'Akun TikTok Terhubung'}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Detail &amp; daftar video TikTok (sesi tersimpan aman hingga Anda putuskan).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {ttConnected && (
                <>
                  <button
                    type="button"
                    onClick={() => void loadTikTokData()}
                    disabled={ttLoading}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ttLoading ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectTikTok()}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Putuskan Sesi</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                title="Tutup detail TikTok"
                aria-label="Tutup detail TikTok"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {ttError && (
            <div className="rounded-2xl glass-rose p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
                <span>{ttError}</span>
              </div>
              {ttConfigured && (
                <button
                  type="button"
                  onClick={
                    ttConnected ? () => void loadTikTokData() : () => void handleConnectTikTok()
                  }
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{ttConnected ? 'Coba Lagi' : 'Hubungkan Ulang TikTok'}</span>
                </button>
              )}
            </div>
          )}

          {ttLoading && !ttData && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="glass-input rounded-2xl p-4 h-20" />
              ))}
            </div>
          )}

          {ttData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Followers</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(ttData.profile.followerCount)}
                  </p>
                </div>
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Heart className="w-3.5 h-3.5 text-rose-500" />
                    <span>Total Suka</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(ttData.profile.likesCount)}
                  </p>
                </div>
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Video className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Video Publik</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {ttData.profile.videoCount.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Mengikuti</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(ttData.profile.followingCount)}
                  </p>
                </div>
              </div>

              {ttData.note && (
                <div className="rounded-2xl glass-sky px-4 py-3 text-[11px] text-[#0B5C66] dark:text-[#9BE2E8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#0F7682] dark:text-[#57C2CE]" />
                    <span>{ttData.note}</span>
                  </div>
                  {!ttData.hasDisplayApiScopes && ttConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleConnectTikTok(true)}
                      disabled={ttConnecting}
                      className="shrink-0 glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#0B5C66] dark:text-[#9BE2E8] hover:bg-white dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${ttConnecting ? 'animate-spin' : ''}`} />
                      <span>Minta Izin Display API</span>
                    </button>
                  )}
                </div>
              )}

              {ttData.videos.length === 0 ? (
                <div className="glass-sky rounded-2xl p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {ttData.hasDisplayApiScopes
                      ? 'Belum ada video publik TikTok yang terbaca'
                      : 'Profil TikTok terhubung (Mode Login Kit Dasar)'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {ttData.hasDisplayApiScopes
                      ? 'Setelah video publik tersedia dan scope video.list disetujui, daftar statistiknya akan muncul otomatis di sini.'
                      : 'Daftar video & statistik lanjutan akan muncul otomatis jika aplikasi/Sandbox TikTok Anda mengaktifkan Display API (user.info.stats & video.list). Anda tetap dapat mencatat performa TikTok secara manual lewat form evaluasi.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {ttData.videos.map((video) => (
                    <div
                      key={video.id}
                      className="glass-input rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {video.coverImageUrl && (
                          <img
                            src={video.coverImageUrl}
                            alt={video.title}
                            className="w-16 h-20 rounded-xl object-cover border border-white/50 dark:border-white/10 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ContentStatusLabel label="TikTok" tone="sky" />
                            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatVideoDuration(video.durationSec)}
                              {video.publishedAt ? ` · ${video.publishedAt}` : ''}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                            {video.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            <span>{formatCompact(video.viewCount)} tayangan</span>
                            <span>{formatCompact(video.likeCount)} suka</span>
                            <span>{formatCompact(video.commentCount)} komentar</span>
                            <span>{formatCompact(video.shareCount)} dibagikan</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePrefillFromTikTok(video)}
                          className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <ClipboardPlus className="w-3.5 h-3.5" />
                          <span>Salin ke Evaluasi</span>
                        </button>
                        {video.shareUrl && (
                          <a
                            href={video.shareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-xl glass-input text-sky-600 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            title="Buka di TikTok"
                            aria-label="Buka di TikTok"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* YouTube Setup Guide (user's own Google Cloud project: Educontent) */}
      {!ytOAuthConfigured && !ytOAuthConnected && ytShowSetup && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-sky-950 dark:text-sky-100">
                Setup Koneksi YouTube (Proyek Google Cloud: Educontent)
              </h3>
              <p className="text-[11px] text-sky-900/80 dark:text-slate-300 mt-0.5">
                Alur koneksi YouTube mandiri sudah siap di server agar langsung memakai proyek <strong>Educontent</strong> milik Anda (bukan proyek platform). Lengkapi 3 langkah ini:
              </p>
            </div>
            <button
              type="button"
              onClick={() => setYtShowSetup(false)}
              className="p-1 rounded-lg text-sky-800 dark:text-sky-200 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup panduan YouTube"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            <li>
              Di proyek <strong>Educontent</strong> pada{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-700 dark:text-sky-300 underline"
              >
                Google Cloud Credentials
              </a>
              , klik <strong>Create Credentials → OAuth client ID → Web application</strong>.
            </li>
            <li>
              Pada <strong>Authorized redirect URIs</strong>, tambahkan URL berikut:
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 text-[11px] font-mono break-all text-slate-900 dark:text-slate-100">
                  {tiktokCallbackUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyYtCallback()}
                  className="glass-input inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer"
                >
                  {copiedYtCallback ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedYtCallback ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </li>
            <li>
              Salin Client ID &amp; Client Secret ke panel <strong>Settings → Secrets</strong> sebagai{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                YOUTUBE_CLIENT_ID
              </code>{' '}
              dan{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800 font-mono text-[11px]">
                YOUTUBE_CLIENT_SECRET
              </code>
              , lalu klik <strong>Cek</strong> dan <strong>Hubungkan YouTube</strong>.
            </li>
          </ol>
        </section>
      )}

      {/* Live YouTube Channel & Retention Panel (Click-to-Inspect) */}
      {showYouTubeDetail && (
        <section className="bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {ytData?.channel.thumbnailUrl ? (
                <img
                  src={ytData.channel.thumbnailUrl}
                  alt={ytData.channel.title}
                  className="w-11 h-11 rounded-2xl object-cover border border-white/60 dark:border-white/10 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-blue-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Youtube className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {ytData ? ytData.channel.title : 'Channel YouTube Terhubung'}
                  </h3>
                  {ytData?.channel.customUrl && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {ytData.channel.customUrl}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Detail channel &amp; retensi YouTube (sesi tersimpan aman hingga Anda putuskan).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {ytData && (
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/60 dark:bg-slate-800/70">
                  <button
                    type="button"
                    onClick={() => setYtFilter('all')}
                    className={`px-3 py-1.5 min-h-[32px] rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      ytFilter === 'all'
                        ? 'bg-[#0F7682] text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Semua ({ytData.videos.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setYtFilter('shorts')}
                    className={`px-3 py-1.5 min-h-[32px] rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      ytFilter === 'shorts'
                        ? 'bg-[#0F7682] text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Shorts ({ytData.videos.filter((v) => v.isShortCandidate).length})
                  </button>
                </div>
              )}
              {ytOAuthConnected && (
                <>
                  <button
                    type="button"
                    onClick={() => void loadYouTubeData()}
                    disabled={ytLoading}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ytLoading ? 'animate-spin' : ''}`} />
                    <span>Muat Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectYouTube()}
                    className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Putuskan Sesi</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                title="Tutup detail YouTube"
                aria-label="Tutup detail YouTube"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {ytError && (
            <div className="rounded-2xl glass-rose p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-300" />
                  <span>{ytError}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {ytPopupIssue && isInIframe && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Buka di Tab Baru</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={
                      ytNeedsReauth || !ytOAuthConnected
                        ? () => void handleConnectYouTube()
                        : () => void loadYouTubeData()
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {ytNeedsReauth || !ytOAuthConnected ? 'Hubungkan Ulang YouTube' : 'Coba Lagi'}
                    </span>
                  </button>
                </div>
              </div>
              {ytPopupIssue && (
                <p className="text-[11px] text-rose-800/85 dark:text-rose-200/85 pl-6">
                  Tips: Jika popup di dalam pratinjau tertutup sendiri, klik <strong>Buka di Tab Baru</strong> lalu hubungkan YouTube dari tab tersebut.
                </p>
              )}
              {isYtApiDisabledError && (
                <div className="pl-6 flex flex-wrap items-center gap-2">
                  <a
                    href="https://console.developers.google.com/apis/api/youtube.googleapis.com/overview?project=889083145065"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-slate-700"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Aktifkan YouTube Data API v3</span>
                  </a>
                  <a
                    href="https://console.developers.google.com/apis/api/youtubeanalytics.googleapis.com/overview?project=889083145065"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-slate-700"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Aktifkan YouTube Analytics API</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {ytLoading && !ytData && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="glass-input rounded-2xl p-4 h-20" />
              ))}
            </div>
          )}

          {ytData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="w-3.5 h-3.5 text-rose-500" />
                    <span>Subscriber</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(ytData.channel.subscriberCount)}
                  </p>
                </div>

                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Total Tayangan Channel</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {formatCompact(ytData.channel.viewCount)}
                  </p>
                </div>

                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Video className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Video Diunggah</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {ytData.channel.videoCount.toLocaleString('id-ID')}
                  </p>
                </div>

                <div className="glass-input rounded-2xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Timer className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                    <span>Rata-rata Retensi (90 hr)</span>
                  </div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                    {ytData.avgRetentionPct !== null ? `${ytData.avgRetentionPct}%` : '--'}
                  </p>
                </div>
              </div>

              {ytData.analyticsNote && (
                <div className="rounded-2xl glass-sky px-4 py-3 text-[11px] text-[#0B5C66] dark:text-[#9BE2E8] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#0F7682] dark:text-[#57C2CE]" />
                  <span>{ytData.analyticsNote}</span>
                </div>
              )}

              {visibleYouTubeVideos.length === 0 ? (
                <div className="glass-violet rounded-2xl p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {ytFilter === 'shorts'
                      ? 'Belum ada video Shorts di 15 unggahan terbaru'
                      : 'Channel ini belum memiliki video yang diunggah'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {ytFilter === 'shorts'
                      ? 'Pilih tab Semua untuk melihat video berdurasi panjang.'
                      : 'Setelah Anda mengunggah video ke YouTube, statistik dan retensinya akan muncul otomatis di sini.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleYouTubeVideos.map((video) => (
                    <div
                      key={video.id}
                      className="glass-input rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {video.thumbnailUrl && (
                          <img
                            src={video.thumbnailUrl}
                            alt={video.title}
                            className="w-24 h-14 rounded-xl object-cover border border-white/50 dark:border-white/10 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ContentStatusLabel
                              label={video.isShortCandidate ? 'Shorts' : 'Video'}
                              tone={video.isShortCandidate ? 'pink' : 'indigo'}
                            />
                            <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {formatVideoDuration(video.durationSec)} · {video.publishedAt}
                            </span>
                            {video.avgViewPercentage !== null && (
                              <ContentStatusLabel
                                label={`Retensi ${video.avgViewPercentage}%`}
                                tone={video.avgViewPercentage >= 50 ? 'emerald' : 'sky'}
                              />
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                            {video.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            <span>{formatCompact(video.viewCount)} tayangan</span>
                            <span>{formatCompact(video.likeCount)} suka</span>
                            <span>{formatCompact(video.commentCount)} komentar</span>
                            {video.avgViewDurationSec !== null && (
                              <span>
                                Rata-rata tonton {formatVideoDuration(video.avgViewDurationSec)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePrefillFromYouTube(video)}
                          className="glass-input inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          title="Salin data nyata ke catatan evaluasi"
                        >
                          <ClipboardPlus className="w-3.5 h-3.5" />
                          <span>Salin ke Evaluasi</span>
                        </button>
                        <a
                          href={video.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-xl glass-input text-sky-600 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          title="Tonton di YouTube"
                          aria-label="Tonton di YouTube"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      </div>

      {/* Main Split: Published Logs & Ready-to-Publish Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Recorded Performance Logs */}
        <div className="xl:col-span-8 bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Riwayat Performa &amp; Evaluasi ({visibleLogs.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tersimpan di perangkat ini hingga koneksi API resmi diaktifkan.
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-white/60 dark:bg-slate-800/70">
              {(['Semua', ...PLATFORMS] as const).map((tab) => {
                const active = filterPlatform === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterPlatform(tab)}
                    className={`px-3 py-1.5 min-h-[32px] rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0F7682] text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    {tab === 'Semua' ? 'Semua' : PLATFORM_META[tab].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleLogs.length === 0 ? (
            <div className="glass-violet rounded-2xl p-8 text-center space-y-2.5">
              <BarChart3 className="w-7 h-7 mx-auto text-blue-500 dark:text-sky-300" />
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Belum ada catatan performa konten
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Setelah video tayang di YouTube Shorts, IG Reels, atau TikTok, catat tayangan dan persen retensi penontonnya di sini untuk evaluasi hook berikutnya.
              </p>
              <button
                type="button"
                onClick={() => handleOpenAdd()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-bold cursor-pointer mt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Catat Konten Pertama</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleLogs.map((item) => {
                const pMeta = PLATFORM_META[item.platform];
                return (
                  <div
                    key={item.id}
                    className="glass-input rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] font-bold ${pMeta.accentText}`}>
                          {item.platform}
                        </span>
                        <span className="text-[11px] text-slate-400">·</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.publishedDate}
                        </span>
                        {item.avgRetentionPct !== null && (
                          <ContentStatusLabel
                            label={`Retensi ${item.avgRetentionPct}%`}
                            tone={item.avgRetentionPct >= 50 ? 'emerald' : 'sky'}
                          />
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>{formatCompact(item.views)} tayangan</span>
                        <span>{formatCompact(item.likes)} suka</span>
                        <span>{formatCompact(item.comments)} komentar</span>
                      </div>
                      {item.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                          Evaluasi: {item.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.postUrl && (
                        <a
                          href={item.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-xl glass-input text-sky-600 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                          title="Buka tautan konten"
                          aria-label="Buka tautan konten"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          requestDeleteConfirm({
                            title: 'Hapus Catatan Performa?',
                            itemName: item.title,
                            onConfirm: () => handleDeleteLog(item.id),
                          })
                        }
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                        title="Hapus catatan"
                        aria-label="Hapus catatan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Ready to Publish Queue from Planner */}
        <div className="xl:col-span-4 bg-white dark:bg-[#162126] border border-[#D5E6E7] dark:border-[#253740] rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Antrean Siap Tayang ({readyToPublish.length})
            </h3>
            <button
              type="button"
              onClick={() => setActiveModule('planner')}
              className="text-[11px] font-semibold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>

          {readyToPublish.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Semua konten terjadwal sudah selesai dipublikasikan!
            </p>
          ) : (
            <div className="space-y-2.5">
              {readyToPublish.map((plan) => {
                const st = getPlannerStatusMeta(plan.status);
                return (
                  <div
                    key={plan.id}
                    className="glass-input rounded-2xl p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                        {plan.title}
                      </p>
                      <ContentStatusLabel
                        label={st.label}
                        tone={plannerStatusToTone(plan.status)}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatPlannerDateLabel(plan.scheduledDate, 'Belum bertanggal')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenAdd(plan.id, plan.title)}
                        className="text-[11px] font-bold text-blue-700 dark:text-sky-300 hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Catat Tayang</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* Add Performance Log Modal */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1619]/45"
          onClick={() => setShowFormModal(false)}
        >
          <form
            onSubmit={handleSaveLog}
            onClick={(e) => e.stopPropagation()}
            className="glass-shell w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Catat Hasil Tayang &amp; Evaluasi
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {plannerItems.length > 0 && (
              <div className="glass-violet rounded-2xl p-3">
                <label className="block text-xs font-bold text-blue-950 dark:text-sky-200 mb-1">
                  Ambil dari Jadwal Upload (Opsional)
                </label>
                <GlassSelect
                  value={selectedPlannerId}
                  onChange={handlePickPlanner}
                  options={[
                    { value: '', label: '-- Atau isi judul manual --' },
                    ...plannerItems.map((p) => ({
                      value: p.id,
                      label: `${p.title} (${formatPlannerDateLabel(p.scheduledDate, 'Belum bertanggal')})`,
                    })),
                  ]}
                  ariaLabel="Ambil dari Jadwal Upload"
                  className="w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Judul Konten
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Trik Pecahan dalam 30 Detik"
                  className="glass-input w-full px-3.5 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Platform
                </label>
                <GlassSelect
                  value={platform}
                  onChange={(v) => setPlatform(v as SocialPlatform)}
                  options={PLATFORMS}
                  ariaLabel="Platform"
                  className="w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Tanggal Tayang
                </label>
                <MonthDatePopupPicker
                  value={publishedDate}
                  onChange={setPublishedDate}
                  ariaLabel="Tanggal Tayang"
                  className="py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Tautan Video (Opsional)
                </label>
                <input
                  type="text"
                  value={postUrl}
                  onChange={(e) => setPostUrl(e.target.value)}
                  placeholder="https://youtube.com/shorts/..."
                  className="glass-input w-full px-3.5 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Tayangan (Views)
                </label>
                <input
                  type="number"
                  min={0}
                  value={views}
                  onChange={(e) => setViews(e.target.value)}
                  placeholder="0"
                  className="glass-input w-full px-3 py-2 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Retensi Rata-rata (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={avgRetentionPct}
                  onChange={(e) => setAvgRetentionPct(e.target.value)}
                  placeholder="Contoh: 58"
                  className="glass-input w-full px-3 py-2 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Suka (Likes)
                </label>
                <input
                  type="number"
                  min={0}
                  value={likes}
                  onChange={(e) => setLikes(e.target.value)}
                  placeholder="0"
                  className="glass-input w-full px-3 py-2 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Komentar
                </label>
                <input
                  type="number"
                  min={0}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="0"
                  className="glass-input w-full px-3 py-2 text-sm font-mono-num rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Catatan Evaluasi (Hook / Durasi / Respon Penonton)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Hook pertanyaan bikin retensi naik di 5 detik pertama..."
                  className="glass-input w-full px-3.5 py-2 text-sm rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="glass-input px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0F7682] hover:bg-[#0B606B] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                Simpan Catatan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
