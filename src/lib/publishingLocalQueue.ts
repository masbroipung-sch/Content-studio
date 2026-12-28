import type { LocalVideoAsset } from '../types/publishing';

/**
 * Lightweight IndexedDB cache strictly for local metadata & temporary queue state.
 * Video binaries are NOT permanently stored here; files remain on the user's computer.
 */

const DB_NAME = 'educontent_publishing_local_db';
const DB_VERSION = 1;
const STORE_MEDIA_META = 'media_meta';
const STORE_LOCAL_QUEUE = 'local_queue';

export interface LocalQueueEntry {
  jobId: string;
  postId: string;
  mediaId: string;
  platform: string;
  status: string;
  updatedAtIso: string;
}

function openPublishingDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA_META)) {
        db.createObjectStore(STORE_MEDIA_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LOCAL_QUEUE)) {
        db.createObjectStore(STORE_LOCAL_QUEUE, { keyPath: 'jobId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function toSerializableMedia(asset: LocalVideoAsset): LocalVideoAsset {
  return {
    id: asset.id,
    ownerId: asset.ownerId,
    fileName: asset.fileName,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    lastModified: asset.lastModified,
    fingerprint: asset.fingerprint,
    durationSec: asset.durationSec,
    width: asset.width,
    height: asset.height,
    aspectRatio: asset.aspectRatio,
    status: asset.status,
  };
}

export async function cacheMediaMetaLocal(asset: LocalVideoAsset): Promise<void> {
  try {
    const db = await openPublishingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_META, 'readwrite');
      tx.objectStore(STORE_MEDIA_META).put(toSerializableMedia(asset));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[publishingLocalQueue] Gagal cache metadata lokal:', err);
  }
}

export async function syncMediaMetaCacheLocal(
  ownerId: string,
  assets: LocalVideoAsset[],
): Promise<void> {
  try {
    const db = await openPublishingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_META, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA_META);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existing = (getAllReq.result as LocalVideoAsset[]) || [];
        for (const row of existing) {
          if (row.ownerId === ownerId) {
            store.delete(row.id);
          }
        }
        for (const asset of assets) {
          store.put(toSerializableMedia(asset));
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('[publishingLocalQueue] Gagal sinkronisasi cache metadata:', err);
  }
}

export async function readCachedMediaMetaLocal(ownerId: string): Promise<LocalVideoAsset[]> {
  try {
    const db = await openPublishingDb();
    return await new Promise<LocalVideoAsset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_META, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_META).getAll();
      req.onsuccess = () => {
        const rows = (req.result as LocalVideoAsset[]) || [];
        resolve(rows.filter((r) => r.ownerId === ownerId));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteCachedMediaMetaLocal(mediaId: string): Promise<void> {
  try {
    const db = await openPublishingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_META, 'readwrite');
      tx.objectStore(STORE_MEDIA_META).delete(mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore transient cache cleanup error
  }
}

export async function upsertLocalQueueEntry(entry: LocalQueueEntry): Promise<void> {
  try {
    const db = await openPublishingDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LOCAL_QUEUE, 'readwrite');
      tx.objectStore(STORE_LOCAL_QUEUE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Optional queue cache only
  }
}

export async function readLocalQueueEntries(): Promise<LocalQueueEntry[]> {
  try {
    const db = await openPublishingDb();
    return await new Promise<LocalQueueEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LOCAL_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_LOCAL_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as LocalQueueEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
