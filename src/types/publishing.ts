/**
 * EDUCONTENT STUDIO — Local-First Content Publishing Types & Validation Limits
 * Synchronized verbatim with firebase-blueprint.json and firestore.rules.
 *
 * NOTE: Video binaries NEVER leave the user's device except via direct
 * platform API upload when explicitly authorized. No Firebase Storage URLs
 * or Base64 video payloads are stored in Firestore.
 */

export type PublishingPlatform = 'instagram_reels' | 'tiktok' | 'youtube_shorts';

export type PublishingMode = 'auto' | 'manual_handoff' | 'simulated';

export type PublishingMediaStatus = 'ready' | 'missing_local_file' | 'archived';

export type PublishingPostStatus =
  | 'draft'
  | 'ready'
  | 'scheduled'
  | 'partially_published'
  | 'published'
  | 'archived';

export type PublicationJobStatus =
  | 'draft'
  | 'waiting_for_file'
  | 'ready'
  | 'uploading'
  | 'published'
  | 'manual_confirmed'
  | 'failed'
  | 'cancelled';

export type PublicationHistoryOutcome =
  | 'published'
  | 'manual_confirmed'
  | 'failed'
  | 'simulated_success'
  | 'simulated_error';

export type PublishingTabKey = 'overview' | 'upload' | 'publish' | 'calendar' | 'history';

export const PUBLISHING_TIMEZONE = 'Asia/Jakarta' as const;

export const PUBLISHING_PLATFORMS: readonly PublishingPlatform[] = [
  'instagram_reels',
  'tiktok',
  'youtube_shorts',
] as const;

export const PUBLISHING_PLATFORM_LABELS: Record<PublishingPlatform, string> = {
  instagram_reels: 'Instagram Reels',
  tiktok: 'TikTok',
  youtube_shorts: 'YouTube Shorts',
};

export const PUBLISHING_PLATFORM_SHORT_LABELS: Record<PublishingPlatform, string> = {
  instagram_reels: 'Reels',
  tiktok: 'TikTok',
  youtube_shorts: 'Shorts',
};

export const PUBLISHING_ALLOWED_MIME_TYPES = ['video/mp4', 'video/quicktime'] as const;

export const PUBLISHING_LIMITS = {
  MAX_ID: 128,
  MAX_TITLE: 200,
  MAX_FILE_NAME: 255,
  MAX_MIME_TYPE: 64,
  MAX_FINGERPRINT: 300,
  MAX_ASPECT_RATIO: 24,
  MAX_CAPTION: 4000,
  MAX_HASHTAGS: 1000,
  MAX_EXTERNAL_ID: 200,
  MAX_EXTERNAL_URL: 1000,
  MAX_ERROR_MESSAGE: 1000,
  MAX_NOTE: 1000,
  MAX_DATE_STR: 32,
  MAX_TIME_STR: 16,
  MAX_ISO_STR: 64,
  MAX_TIMEZONE_STR: 40,
  MAX_PRIVACY: 40,
} as const;

export interface LocalVideoAsset {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: 'video/mp4' | 'video/quicktime';
  sizeBytes: number;
  lastModified: number;
  fingerprint: string;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: string;
  status: PublishingMediaStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformPublishDraft {
  enabled: boolean;
  title: string;
  caption: string;
  hashtags: string;
  privacyStatus: string;
  scheduledDateWib: string;
  scheduledTimeWib: string;
}

export type PlatformConfigsMap = Partial<Record<PublishingPlatform, PlatformPublishDraft>>;

export interface PublishingPost {
  id: string;
  ownerId: string;
  title: string;
  mediaId: string;
  baseCaption: string;
  baseHashtags: string;
  platformConfigs: PlatformConfigsMap;
  linkedIdeaId: string;
  linkedScriptId: string;
  linkedPlannerId: string;
  status: PublishingPostStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicationJob {
  id: string;
  ownerId: string;
  postId: string;
  mediaId: string;
  platform: PublishingPlatform;
  mode: PublishingMode;
  scheduledAtIso: string;
  timezone: string;
  scheduledDateWib: string;
  scheduledTimeWib: string;
  status: PublicationJobStatus;
  externalPostId: string;
  externalUrl: string;
  errorMessage: string;
  requiresFileMatch: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicationHistoryEntry {
  id: string;
  ownerId: string;
  jobId: string;
  postId: string;
  platform: PublishingPlatform;
  mode: PublishingMode;
  outcome: PublicationHistoryOutcome;
  title: string;
  externalUrl: string;
  note: string;
  executedAt: string;
  createdAt?: unknown;
}

export interface PlatformCapability {
  platform: PublishingPlatform;
  label: string;
  connected: boolean;
  canAutoPublish: boolean;
  recommendedMode: PublishingMode;
  grantedScopes: string[];
  requiredScopes: string[];
  reason: string;
}

export function buildLocalFileFingerprint(file: Pick<File, 'name' | 'size' | 'type' | 'lastModified'>): string {
  const safeName = file.name.trim().slice(0, 180);
  const safeType = (file.type || 'unknown').trim().slice(0, 48);
  return `${safeName}::${file.size}::${safeType}::${file.lastModified}`.slice(
    0,
    PUBLISHING_LIMITS.MAX_FINGERPRINT,
  );
}
