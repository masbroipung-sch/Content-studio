import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  PUBLISHING_LIMITS,
  type LocalVideoAsset,
  type PublicationHistoryEntry,
  type PublicationJob,
  type PublishingMediaStatus,
  type PublishingPost,
} from '../types/publishing';

function mediaColPath(uid: string): string {
  return `users/${uid}/publishingStudio/workspace/media`;
}

function postsColPath(uid: string): string {
  return `users/${uid}/publishingStudio/workspace/posts`;
}

function jobsColPath(uid: string): string {
  return `users/${uid}/publishingStudio/workspace/publicationJobs`;
}

function historyColPath(uid: string): string {
  return `users/${uid}/publishingStudio/workspace/history`;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function clamp(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

/* =========================================================================
   MEDIA METADATA (Local File Metadata Only — Zero Base64 / Zero Storage)
   ========================================================================= */

export async function listPublishingMedia(uid: string): Promise<LocalVideoAsset[]> {
  const path = mediaColPath(uid);
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LocalVideoAsset, 'id'>) }));
  } catch (err) {
    // Graceful fallback if composite index hasn't been created yet
    try {
      const qFallback = query(
        collection(db, path),
        where('ownerId', '==', uid),
        limit(100),
      );
      const snap = await getDocs(qFallback);
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LocalVideoAsset, 'id'>),
      }));
      return rows.sort((a, b) => Number(b.lastModified || 0) - Number(a.lastModified || 0));
    } catch (innerErr) {
      handleFirestoreError(innerErr ?? err, OperationType.LIST, path);
    }
  }
}

export async function createPublishingMedia(
  uid: string,
  payload: Omit<LocalVideoAsset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<LocalVideoAsset> {
  const id = generateId('vid');
  const path = `${mediaColPath(uid)}/${id}`;
  const docData = {
    ownerId: uid,
    fileName: clamp(payload.fileName, PUBLISHING_LIMITS.MAX_FILE_NAME) || 'video.mp4',
    mimeType: payload.mimeType,
    sizeBytes: Math.max(0, Math.round(payload.sizeBytes || 0)),
    lastModified: Math.max(0, Math.round(payload.lastModified || 0)),
    fingerprint: clamp(payload.fingerprint, PUBLISHING_LIMITS.MAX_FINGERPRINT),
    durationSec: Math.max(0, Number(payload.durationSec || 0)),
    width: Math.min(10000, Math.max(0, Math.round(payload.width || 0))),
    height: Math.min(10000, Math.max(0, Math.round(payload.height || 0))),
    aspectRatio: clamp(payload.aspectRatio, PUBLISHING_LIMITS.MAX_ASPECT_RATIO),
    status: payload.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), docData);
    return {
      id,
      ...docData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePublishingMediaStatus(
  uid: string,
  mediaId: string,
  status: PublishingMediaStatus,
): Promise<void> {
  const path = `${mediaColPath(uid)}/${mediaId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePublishingMedia(uid: string, mediaId: string): Promise<void> {
  const path = `${mediaColPath(uid)}/${mediaId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* =========================================================================
   POSTS / PUBLICATION JOBS / HISTORY (Fase 3 & 4)
   ========================================================================= */

function sanitizePlatformConfigs(
  raw: PublishingPost['platformConfigs'],
): PublishingPost['platformConfigs'] {
  const allowed: Array<'instagram_reels' | 'tiktok' | 'youtube_shorts'> = [
    'instagram_reels',
    'tiktok',
    'youtube_shorts',
  ];
  const result: PublishingPost['platformConfigs'] = {};
  for (const key of allowed) {
    const cfg = raw?.[key];
    if (!cfg) continue;
    result[key] = {
      enabled: Boolean(cfg.enabled),
      title: clamp(cfg.title, PUBLISHING_LIMITS.MAX_TITLE),
      caption: clamp(cfg.caption, PUBLISHING_LIMITS.MAX_CAPTION),
      hashtags: clamp(cfg.hashtags, PUBLISHING_LIMITS.MAX_HASHTAGS),
      privacyStatus: clamp(cfg.privacyStatus, PUBLISHING_LIMITS.MAX_PRIVACY) || 'public',
      scheduledDateWib: clamp(cfg.scheduledDateWib, PUBLISHING_LIMITS.MAX_DATE_STR),
      scheduledTimeWib: clamp(cfg.scheduledTimeWib, PUBLISHING_LIMITS.MAX_TIME_STR),
    };
  }
  return result;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' || typeof val === 'number') {
    const t = new Date(val).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
    if (typeof maybe._seconds === 'number') return maybe._seconds * 1000;
  }
  return 0;
}

export async function listPublishingPosts(uid: string): Promise<PublishingPost[]> {
  const path = postsColPath(uid);
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PublishingPost, 'id'>),
    }));
    return rows.sort(
      (a, b) => toTimestampMs(b.updatedAt || b.createdAt) - toTimestampMs(a.updatedAt || a.createdAt),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createPublishingPost(
  uid: string,
  payload: Omit<PublishingPost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<PublishingPost> {
  const id = generateId('post');
  const path = `${postsColPath(uid)}/${id}`;
  const docData = {
    ownerId: uid,
    title: clamp(payload.title, PUBLISHING_LIMITS.MAX_TITLE) || 'Draft Publikasi',
    mediaId: clamp(payload.mediaId, PUBLISHING_LIMITS.MAX_ID),
    baseCaption: clamp(payload.baseCaption, PUBLISHING_LIMITS.MAX_CAPTION),
    baseHashtags: clamp(payload.baseHashtags, PUBLISHING_LIMITS.MAX_HASHTAGS),
    platformConfigs: sanitizePlatformConfigs(payload.platformConfigs),
    linkedIdeaId: clamp(payload.linkedIdeaId, PUBLISHING_LIMITS.MAX_ID),
    linkedScriptId: clamp(payload.linkedScriptId, PUBLISHING_LIMITS.MAX_ID),
    linkedPlannerId: clamp(payload.linkedPlannerId, PUBLISHING_LIMITS.MAX_ID),
    status: payload.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), docData);
    const nowIso = new Date().toISOString();
    return {
      id,
      ...docData,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePublishingPost(
  uid: string,
  postId: string,
  patch: Partial<Omit<PublishingPost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `${postsColPath(uid)}/${postId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) {
    cleanPatch.title = clamp(patch.title, PUBLISHING_LIMITS.MAX_TITLE) || 'Draft Publikasi';
  }
  if (patch.mediaId !== undefined) {
    cleanPatch.mediaId = clamp(patch.mediaId, PUBLISHING_LIMITS.MAX_ID);
  }
  if (patch.baseCaption !== undefined) {
    cleanPatch.baseCaption = clamp(patch.baseCaption, PUBLISHING_LIMITS.MAX_CAPTION);
  }
  if (patch.baseHashtags !== undefined) {
    cleanPatch.baseHashtags = clamp(patch.baseHashtags, PUBLISHING_LIMITS.MAX_HASHTAGS);
  }
  if (patch.platformConfigs !== undefined) {
    cleanPatch.platformConfigs = sanitizePlatformConfigs(patch.platformConfigs);
  }
  if (patch.linkedIdeaId !== undefined) {
    cleanPatch.linkedIdeaId = clamp(patch.linkedIdeaId, PUBLISHING_LIMITS.MAX_ID);
  }
  if (patch.linkedScriptId !== undefined) {
    cleanPatch.linkedScriptId = clamp(patch.linkedScriptId, PUBLISHING_LIMITS.MAX_ID);
  }
  if (patch.linkedPlannerId !== undefined) {
    cleanPatch.linkedPlannerId = clamp(patch.linkedPlannerId, PUBLISHING_LIMITS.MAX_ID);
  }
  if (patch.status !== undefined) {
    cleanPatch.status = patch.status;
  }

  try {
    await updateDoc(doc(db, path), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePublishingPost(uid: string, postId: string): Promise<void> {
  const path = `${postsColPath(uid)}/${postId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listPublicationJobs(uid: string): Promise<PublicationJob[]> {
  const path = jobsColPath(uid);
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PublicationJob, 'id'>),
    }));
    return rows.sort(
      (a, b) => toTimestampMs(b.updatedAt || b.createdAt) - toTimestampMs(a.updatedAt || a.createdAt),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createPublicationJob(
  uid: string,
  payload: Omit<PublicationJob, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<PublicationJob> {
  const id = generateId('job');
  const path = `${jobsColPath(uid)}/${id}`;
  const docData = {
    ownerId: uid,
    postId: clamp(payload.postId, PUBLISHING_LIMITS.MAX_ID),
    mediaId: clamp(payload.mediaId, PUBLISHING_LIMITS.MAX_ID),
    platform: payload.platform,
    mode: payload.mode,
    scheduledAtIso: clamp(payload.scheduledAtIso, PUBLISHING_LIMITS.MAX_ISO_STR),
    timezone: clamp(payload.timezone, PUBLISHING_LIMITS.MAX_TIMEZONE_STR) || 'Asia/Jakarta',
    scheduledDateWib: clamp(payload.scheduledDateWib, PUBLISHING_LIMITS.MAX_DATE_STR),
    scheduledTimeWib: clamp(payload.scheduledTimeWib, PUBLISHING_LIMITS.MAX_TIME_STR),
    status: payload.status,
    externalPostId: clamp(payload.externalPostId, PUBLISHING_LIMITS.MAX_EXTERNAL_ID),
    externalUrl: clamp(payload.externalUrl, PUBLISHING_LIMITS.MAX_EXTERNAL_URL),
    errorMessage: clamp(payload.errorMessage, PUBLISHING_LIMITS.MAX_ERROR_MESSAGE),
    requiresFileMatch: Boolean(payload.requiresFileMatch),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), docData);
    const nowIso = new Date().toISOString();
    return {
      id,
      ...docData,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePublicationJob(
  uid: string,
  jobId: string,
  patch: Partial<
    Pick<
      PublicationJob,
      | 'mediaId'
      | 'mode'
      | 'scheduledAtIso'
      | 'timezone'
      | 'scheduledDateWib'
      | 'scheduledTimeWib'
      | 'status'
      | 'externalPostId'
      | 'externalUrl'
      | 'errorMessage'
      | 'requiresFileMatch'
    >
  >,
): Promise<void> {
  const path = `${jobsColPath(uid)}/${jobId}`;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.mediaId !== undefined) {
    cleanPatch.mediaId = clamp(patch.mediaId, PUBLISHING_LIMITS.MAX_ID);
  }
  if (patch.mode !== undefined) cleanPatch.mode = patch.mode;
  if (patch.scheduledAtIso !== undefined) {
    cleanPatch.scheduledAtIso = clamp(patch.scheduledAtIso, PUBLISHING_LIMITS.MAX_ISO_STR);
  }
  if (patch.timezone !== undefined) {
    cleanPatch.timezone = clamp(patch.timezone, PUBLISHING_LIMITS.MAX_TIMEZONE_STR) || 'Asia/Jakarta';
  }
  if (patch.scheduledDateWib !== undefined) {
    cleanPatch.scheduledDateWib = clamp(patch.scheduledDateWib, PUBLISHING_LIMITS.MAX_DATE_STR);
  }
  if (patch.scheduledTimeWib !== undefined) {
    cleanPatch.scheduledTimeWib = clamp(patch.scheduledTimeWib, PUBLISHING_LIMITS.MAX_TIME_STR);
  }
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.externalPostId !== undefined) {
    cleanPatch.externalPostId = clamp(patch.externalPostId, PUBLISHING_LIMITS.MAX_EXTERNAL_ID);
  }
  if (patch.externalUrl !== undefined) {
    cleanPatch.externalUrl = clamp(patch.externalUrl, PUBLISHING_LIMITS.MAX_EXTERNAL_URL);
  }
  if (patch.errorMessage !== undefined) {
    cleanPatch.errorMessage = clamp(patch.errorMessage, PUBLISHING_LIMITS.MAX_ERROR_MESSAGE);
  }
  if (patch.requiresFileMatch !== undefined) {
    cleanPatch.requiresFileMatch = Boolean(patch.requiresFileMatch);
  }

  try {
    await updateDoc(doc(db, path), cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePublicationJob(uid: string, jobId: string): Promise<void> {
  const path = `${jobsColPath(uid)}/${jobId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listPublicationHistory(uid: string): Promise<PublicationHistoryEntry[]> {
  const path = historyColPath(uid);
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PublicationHistoryEntry, 'id'>),
    }));
    return rows.sort(
      (a, b) => toTimestampMs(b.createdAt || b.executedAt) - toTimestampMs(a.createdAt || a.executedAt),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function appendPublicationHistory(
  uid: string,
  payload: Omit<PublicationHistoryEntry, 'id' | 'ownerId' | 'createdAt'>,
): Promise<PublicationHistoryEntry> {
  const id = generateId('hist');
  const path = `${historyColPath(uid)}/${id}`;
  const docData = {
    ownerId: uid,
    jobId: clamp(payload.jobId, PUBLISHING_LIMITS.MAX_ID),
    postId: clamp(payload.postId, PUBLISHING_LIMITS.MAX_ID),
    platform: payload.platform,
    mode: payload.mode,
    outcome: payload.outcome,
    title: clamp(payload.title, PUBLISHING_LIMITS.MAX_TITLE) || 'Aktivitas Publikasi',
    externalUrl: clamp(payload.externalUrl, PUBLISHING_LIMITS.MAX_EXTERNAL_URL),
    note: clamp(payload.note, PUBLISHING_LIMITS.MAX_NOTE),
    executedAt: clamp(payload.executedAt, PUBLISHING_LIMITS.MAX_ISO_STR) || new Date().toISOString(),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), docData);
    return {
      id,
      ...docData,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

