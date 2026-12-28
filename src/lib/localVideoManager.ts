import {
  buildLocalFileFingerprint,
  PUBLISHING_LIMITS,
  type LocalVideoAsset,
} from '../types/publishing';

export type LocalVideoMimeType = 'video/mp4' | 'video/quicktime';

export interface VideoValidationResult {
  valid: boolean;
  mimeType: LocalVideoMimeType | null;
  error: string | null;
  warnings: string[];
}

export interface ExtractedVideoMetadata {
  fileName: string;
  mimeType: LocalVideoMimeType;
  sizeBytes: number;
  lastModified: number;
  fingerprint: string;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: string;
  warnings: string[];
}

export interface FileMatchCheck {
  nameMatch: boolean;
  sizeMatch: boolean;
  typeMatch: boolean;
  lastModifiedMatch: boolean;
  allMatched: boolean;
  matchedCount: number;
}

export function resolveSupportedVideoMime(file: Pick<File, 'name' | 'type'>): LocalVideoMimeType | null {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'video/mp4') return 'video/mp4';
  if (mime === 'video/quicktime') return 'video/quicktime';

  const ext = file.name.trim().toLowerCase().split('.').pop() || '';
  if (ext === 'mp4') return 'video/mp4';
  if (ext === 'mov') return 'video/quicktime';

  return null;
}

export function validateLocalVideoFile(file: File): VideoValidationResult {
  const mimeType = resolveSupportedVideoMime(file);
  if (!mimeType) {
    return {
      valid: false,
      mimeType: null,
      error: 'Format file belum didukung. Pilih video berformat MP4 (.mp4) atau MOV (.mov).',
      warnings: [],
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      mimeType,
      error: 'File video tampak kosong (0 byte). Pilih ulang file dari komputer Anda.',
      warnings: [],
    };
  }

  const warnings: string[] = [];
  const sizeMb = file.size / (1024 * 1024);
  if (sizeMb > 500) {
    warnings.push(
      `Ukuran file cukup besar (${sizeMb.toFixed(0)} MB). Pastikan ruang perangkat dan koneksi upload memadai.`,
    );
  }
  if (mimeType === 'video/quicktime') {
    warnings.push(
      'Format MOV didukung, namun sebagian browser desktop kadang membatasi preview codec tertentu. MP4 (H.264) paling stabil.',
    );
  }

  return {
    valid: true,
    mimeType,
    error: null,
    warnings,
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!width || !height || width <= 0 || height <= 0) return 'Tidak diketahui';
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.04) return '9:16';
  if (Math.abs(ratio - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(ratio - 4 / 5) < 0.04) return '4:5';
  if (Math.abs(ratio - 1) < 0.04) return '1:1';
  if (Math.abs(ratio - 4 / 3) < 0.04) return '4:3';
  if (Math.abs(ratio - 3 / 4) < 0.04) return '3:4';

  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w <= 32 && h <= 32) {
    return `${w}:${h}`.slice(0, PUBLISHING_LIMITS.MAX_ASPECT_RATIO);
  }
  return `${ratio.toFixed(2)}:1`.slice(0, PUBLISHING_LIMITS.MAX_ASPECT_RATIO);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function extractLocalVideoMetadata(
  file: File,
  onProgress?: (percent: number, stageLabel: string) => void,
): Promise<ExtractedVideoMetadata> {
  return new Promise((resolve, reject) => {
    const validation = validateLocalVideoFile(file);
    if (!validation.valid || !validation.mimeType) {
      reject(new Error(validation.error || 'File video tidak valid.'));
      return;
    }

    onProgress?.(20, 'Memvalidasi format dan ukuran file...');

    const mimeType = validation.mimeType;
    const warnings = [...validation.warnings];
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      warnings.push(
        'Durasi/resolusi tidak terbaca otomatis oleh codec browser. File tetap dapat dipakai untuk Manual Handoff.',
      );
      resolve({
        fileName: file.name.trim().slice(0, PUBLISHING_LIMITS.MAX_FILE_NAME),
        mimeType,
        sizeBytes: Math.max(0, Math.round(file.size)),
        lastModified: Math.max(0, Math.round(file.lastModified || 0)),
        fingerprint: buildLocalFileFingerprint({
          name: file.name,
          size: file.size,
          type: mimeType,
          lastModified: file.lastModified,
        }),
        durationSec: 0,
        width: 0,
        height: 0,
        aspectRatio: 'Tidak diketahui',
        warnings,
      });
    }, 6000);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    };

    video.onloadedmetadata = () => {
      if (settled) return;
      settled = true;
      onProgress?.(72, 'Membaca durasi, resolusi, dan rasio aspek...');

      const durationSec = Number.isFinite(video.duration)
        ? Math.max(0, Number(video.duration.toFixed(1)))
        : 0;
      const width = Math.max(0, Math.round(video.videoWidth || 0));
      const height = Math.max(0, Math.round(video.videoHeight || 0));
      const aspectRatio = computeAspectRatioLabel(width, height);

      if (width > 0 && height > 0 && width > height) {
        warnings.push(
          `Rasio video landscape (${aspectRatio}). Untuk Reels, TikTok, dan Shorts optimalnya vertikal 9:16.`,
        );
      }
      if (durationSec > 180) {
        warnings.push(
          `Durasi ${formatVideoDuration(durationSec)} melebihi 3 menit. YouTube Shorts & Reels biasanya paling optimal di bawah 60–90 detik.`,
        );
      }

      cleanup();
      onProgress?.(90, 'Menyiapkan metadata lokal...');

      resolve({
        fileName: file.name.trim().slice(0, PUBLISHING_LIMITS.MAX_FILE_NAME),
        mimeType,
        sizeBytes: Math.max(0, Math.round(file.size)),
        lastModified: Math.max(0, Math.round(file.lastModified || 0)),
        fingerprint: buildLocalFileFingerprint({
          name: file.name,
          size: file.size,
          type: mimeType,
          lastModified: file.lastModified,
        }),
        durationSec,
        width,
        height,
        aspectRatio,
        warnings,
      });
    };

    video.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      warnings.push(
        'Browser tidak dapat memutar preview codec file ini, namun metadata dasar berhasil dibaca.',
      );
      resolve({
        fileName: file.name.trim().slice(0, PUBLISHING_LIMITS.MAX_FILE_NAME),
        mimeType,
        sizeBytes: Math.max(0, Math.round(file.size)),
        lastModified: Math.max(0, Math.round(file.lastModified || 0)),
        fingerprint: buildLocalFileFingerprint({
          name: file.name,
          size: file.size,
          type: mimeType,
          lastModified: file.lastModified,
        }),
        durationSec: 0,
        width: 0,
        height: 0,
        aspectRatio: 'Tidak diketahui',
        warnings,
      });
    };

    video.src = objectUrl;
  });
}

export function compareFileFingerprint(
  saved: Pick<LocalVideoAsset, 'fileName' | 'sizeBytes' | 'mimeType' | 'lastModified'>,
  candidate: File,
): FileMatchCheck {
  const candidateMime = resolveSupportedVideoMime(candidate) || (candidate.type || '').trim().toLowerCase();
  const nameMatch = saved.fileName.trim() === candidate.name.trim();
  const sizeMatch = Number(saved.sizeBytes) === Number(candidate.size);
  const typeMatch = saved.mimeType === candidateMime;
  const lastModifiedMatch = Number(saved.lastModified) === Number(candidate.lastModified);

  const matchedCount = [nameMatch, sizeMatch, typeMatch, lastModifiedMatch].filter(Boolean).length;
  return {
    nameMatch,
    sizeMatch,
    typeMatch,
    lastModifiedMatch,
    allMatched: matchedCount === 4,
    matchedCount,
  };
}

export function triggerLocalVideoDownload(file: File, fallbackName?: string): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fallbackName || file.name || 'educontent-video.mp4';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
