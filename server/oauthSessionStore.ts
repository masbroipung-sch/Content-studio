import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PERSISTENT_SESSION_TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 hari (tidak logout otomatis)
export const PERSISTENT_COOKIE_MAX_AGE_MS = PERSISTENT_SESSION_TTL_MS;

const MAX_SESSIONS_PER_PROVIDER = 2000;
const RUNTIME_DIR = path.resolve(process.cwd(), '.runtime');
const KEY_FILE_PATH = path.join(RUNTIME_DIR, 'session.key');
const SESSIONS_FILE_PATH = path.join(RUNTIME_DIR, 'oauth-sessions.json');

type PersistedEnvelope = {
  v: 1;
  iv: string;
  tag: string;
  data: string;
};

export type ProviderBuckets = Record<string, Record<string, unknown>>;

const globalStore = globalThis as typeof globalThis & {
  __oauthSessionKey?: Buffer;
  __oauthBuckets?: ProviderBuckets;
  __oauthLoaded?: boolean;
};

function ensureRuntimeDir(): void {
  if (!fs.existsSync(RUNTIME_DIR)) {
    fs.mkdirSync(RUNTIME_DIR, { recursive: true, mode: 0o700 });
  }
}

function getEncryptionKey(): Buffer {
  if (globalStore.__oauthSessionKey) {
    return globalStore.__oauthSessionKey;
  }

  ensureRuntimeDir();
  try {
    if (fs.existsSync(KEY_FILE_PATH)) {
      const hex = fs.readFileSync(KEY_FILE_PATH, 'utf8').trim();
      const parsed = Buffer.from(hex, 'hex');
      if (parsed.length === 32) {
        globalStore.__oauthSessionKey = parsed;
        return parsed;
      }
    }
  } catch {
    // Regenerate cleanly if unreadable
  }

  const fresh = crypto.randomBytes(32);
  try {
    fs.writeFileSync(KEY_FILE_PATH, fresh.toString('hex'), { mode: 0o600 });
  } catch {
    // Continue with in-memory key if filesystem is read-only
  }
  globalStore.__oauthSessionKey = fresh;
  return fresh;
}

function loadBuckets(): ProviderBuckets {
  if (globalStore.__oauthLoaded && globalStore.__oauthBuckets) {
    return globalStore.__oauthBuckets;
  }

  const buckets: ProviderBuckets = {};
  try {
    if (fs.existsSync(SESSIONS_FILE_PATH)) {
      const raw = fs.readFileSync(SESSIONS_FILE_PATH, 'utf8').trim();
      if (raw) {
        const envelope = JSON.parse(raw) as PersistedEnvelope;
        if (envelope?.v === 1 && envelope.iv && envelope.tag && envelope.data) {
          const key = getEncryptionKey();
          const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            key,
            Buffer.from(envelope.iv, 'base64'),
          );
          decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
          const decrypted = Buffer.concat([
            decipher.update(Buffer.from(envelope.data, 'base64')),
            decipher.final(),
          ]).toString('utf8');
          const parsed = JSON.parse(decrypted) as ProviderBuckets;
          if (parsed && typeof parsed === 'object') {
            const now = Date.now();
            for (const [provider, entries] of Object.entries(parsed)) {
              if (!entries || typeof entries !== 'object') continue;
              const cleanEntries: Record<string, unknown> = {};
              for (const [sid, val] of Object.entries(entries)) {
                const exp = (val as { expiresAt?: unknown })?.expiresAt;
                if (typeof exp !== 'number' || exp > now) {
                  cleanEntries[sid] = val;
                }
              }
              buckets[provider] = cleanEntries;
            }
          }
        }
      }
    }
  } catch {
    // Start fresh if store file is corrupted or from an older key
  }

  globalStore.__oauthBuckets = buckets;
  globalStore.__oauthLoaded = true;
  return buckets;
}

function flushBuckets(): void {
  const buckets = loadBuckets();
  try {
    ensureRuntimeDir();
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = JSON.stringify(buckets);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    const envelope: PersistedEnvelope = {
      v: 1,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    };
    const tmpPath = `${SESSIONS_FILE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(envelope), { mode: 0o600 });
    fs.renameSync(tmpPath, SESSIONS_FILE_PATH);
  } catch (err) {
    console.warn('[oauthSessionStore] Gagal menyimpan sesi ke disk:', err);
  }
}

export function getPersistedSession<T extends { expiresAt: number }>(
  provider: string,
  sessionId: string | undefined,
): T | null {
  if (!sessionId) return null;
  const buckets = loadBuckets();
  const providerBucket = buckets[provider];
  if (!providerBucket) return null;
  const entry = providerBucket[sessionId] as T | undefined;
  if (!entry) return null;
  if (typeof entry.expiresAt === 'number' && entry.expiresAt <= Date.now()) {
    delete providerBucket[sessionId];
    flushBuckets();
    return null;
  }
  return entry;
}

export function savePersistedSession<T extends { expiresAt: number }>(
  provider: string,
  sessionId: string,
  entry: T,
): void {
  const buckets = loadBuckets();
  if (!buckets[provider]) {
    buckets[provider] = {};
  }
  const providerBucket = buckets[provider];
  const now = Date.now();

  for (const [key, val] of Object.entries(providerBucket)) {
    const exp = (val as { expiresAt?: unknown })?.expiresAt;
    if (typeof exp === 'number' && exp <= now) {
      delete providerBucket[key];
    }
  }

  const keys = Object.keys(providerBucket);
  if (keys.length >= MAX_SESSIONS_PER_PROVIDER) {
    const overflow = keys.length - MAX_SESSIONS_PER_PROVIDER + 1;
    for (let i = 0; i < overflow; i++) {
      delete providerBucket[keys[i]];
    }
  }

  providerBucket[sessionId] = entry;
  flushBuckets();
}

export function deletePersistedSession(
  provider: string,
  sessionId: string | undefined,
): void {
  if (!sessionId) return;
  const buckets = loadBuckets();
  const providerBucket = buckets[provider];
  if (!providerBucket || !(sessionId in providerBucket)) return;
  delete providerBucket[sessionId];
  flushBuckets();
}
