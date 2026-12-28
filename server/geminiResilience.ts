import type { GoogleGenAI } from '@google/genai';

export const RETRY_DELAYS_MS: readonly number[] = [1500, 3000];
export const MAX_RETRIES = RETRY_DELAYS_MS.length; // Maksimal 2 kali retry setelah permintaan awal

export const TEXT_FALLBACK_MAP: Record<string, string> = {
  'gemini-4-hydrogen': 'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite': 'gemini-4-hydrogen',
};

export const TEXT_FALLBACK_CANDIDATES: Record<string, string[]> = {
  'gemini-4-hydrogen': ['gemini-3.5-flash-lite'],
  'gemini-3.5-flash-lite': ['gemini-4-hydrogen'],
};

export const TTS_FALLBACK_MAP: Record<string, string> = {
  'gemini-3.8-flash-tts': 'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-lite-tts': 'gemini-3.8-flash-tts',
};

export interface GeminiProgressEvent {
  type: 'status';
  message: string;
  attempt: number;
  maxRetries: number;
  model: string;
  usingFallback?: boolean;
}

export interface GeminiLogEntry {
  timestamp: string;
  model: string;
  operation: string;
  httpStatus: number;
  attempts: number;
  errorMessage: string;
}

export interface GeminiResilienceResult<T> {
  data: T;
  modelUsed: string;
  usedFallback: boolean;
  totalAttempts: number;
}

export class GeminiAllUnavailableError extends Error {
  httpStatus: number;
  retryable: boolean;
  attempts: number;
  model: string;
  operation: string;

  constructor(
    message: string,
    meta: {
      httpStatus?: number;
      retryable?: boolean;
      attempts: number;
      model: string;
      operation: string;
    },
  ) {
    super(message);
    this.name = 'GeminiAllUnavailableError';
    this.httpStatus = meta.httpStatus ?? 503;
    this.retryable = meta.retryable ?? true;
    this.attempts = meta.attempts;
    this.model = meta.model;
    this.operation = meta.operation;
  }
}

export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(?:api[_-]?key|x-goog-api-key|key)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, 'apiKey=[REDACTED]')
    .slice(0, 500);
}

export function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') return true;
    const lower = err.message.toLowerCase();
    if (
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('etimedout') ||
      lower.includes('deadline_exceeded') ||
      lower.includes('aborted')
    ) {
      return true;
    }
  }
  return false;
}

export function extractHttpStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    const direct = rec.status ?? rec.statusCode ?? rec.code;
    if (typeof direct === 'number' && direct >= 400 && direct < 600) {
      return direct;
    }
    if (rec.response && typeof rec.response === 'object') {
      const respStatus = (rec.response as Record<string, unknown>).status;
      if (typeof respStatus === 'number' && respStatus >= 400 && respStatus < 600) {
        return respStatus;
      }
    }
  }

  if (isAbortOrTimeoutError(err)) {
    return 504;
  }

  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (
    /\b503\b/.test(msg) ||
    msg.includes('UNAVAILABLE') ||
    /high demand/i.test(msg) ||
    /overloaded/i.test(msg) ||
    /service unavailable/i.test(msg)
  ) {
    return 503;
  }
  if (/\b429\b/.test(msg) || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (/\b403\b/.test(msg) || msg.includes('PERMISSION_DENIED')) return 403;
  if (/\b404\b/.test(msg) || msg.includes('NOT_FOUND')) return 404;
  if (/\b400\b/.test(msg) || msg.includes('INVALID_ARGUMENT') || msg.includes('API_KEY_INVALID')) return 400;
  return 500;
}

export function isHttp503OrUnavailable(err: unknown): boolean {
  return extractHttpStatus(err) === 503;
}

export function defaultLogGeminiEvent(entry: GeminiLogEntry): void {
  const safePayload = {
    level: entry.httpStatus === 503 || entry.httpStatus === 429 || entry.httpStatus === 504 ? 'warn' : 'error',
    tag: 'GEMINI_API_LOG',
    timestamp: entry.timestamp,
    model: entry.model,
    operation: entry.operation,
    httpStatus: entry.httpStatus,
    attempts: entry.attempts,
    errorMessage: sanitizeErrorMessage(entry.errorMessage),
  };
  // Gunakan stdout untuk warning/retry 503/429/504 yang sudah ditangani agar tidak memicu false-positive stderr crash;
  // hanya error tak terduga non-503/429/504 yang dicatat ke console.error.
  if (entry.httpStatus === 503 || entry.httpStatus === 429 || entry.httpStatus === 504) {
    console.log(JSON.stringify(safePayload));
  } else {
    console.error(JSON.stringify(safePayload));
  }
}

// Cache ketersediaan model sementara (TTL 5 menit) agar tidak membebani endpoint models.get
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
const MODEL_429_COOLDOWN_MS = 90 * 1000;
const MODEL_SLOW_COOLDOWN_MS = 60 * 1000;
const MODEL_503_COOLDOWN_MS = 60 * 1000;
const modelAvailabilityCache = new Map<string, { available: boolean; checkedAt: number }>();
const modelRateLimitCooldown = new Map<string, number>();
const modelSlowCooldown = new Map<string, number>();
const modelUnavailableCooldown = new Map<string, number>();

export function clearModelAvailabilityCache(): void {
  modelAvailabilityCache.clear();
  modelRateLimitCooldown.clear();
  modelSlowCooldown.clear();
  modelUnavailableCooldown.clear();
}

export function markModelRateLimited(modelName: string, cooldownMs = MODEL_429_COOLDOWN_MS): void {
  if (!modelName) return;
  modelRateLimitCooldown.set(modelName, Date.now() + cooldownMs);
}

export function isModelInRateLimitCooldown(modelName: string): boolean {
  const until = modelRateLimitCooldown.get(modelName);
  if (!until) return false;
  if (Date.now() >= until) {
    modelRateLimitCooldown.delete(modelName);
    return false;
  }
  return true;
}

export function markModelSlow(modelName: string, cooldownMs = MODEL_SLOW_COOLDOWN_MS): void {
  if (!modelName) return;
  modelSlowCooldown.set(modelName, Date.now() + cooldownMs);
}

export function isModelInSlowCooldown(modelName: string): boolean {
  const until = modelSlowCooldown.get(modelName);
  if (!until) return false;
  if (Date.now() >= until) {
    modelSlowCooldown.delete(modelName);
    return false;
  }
  return true;
}

export function markModelUnavailable(modelName: string, cooldownMs = MODEL_503_COOLDOWN_MS): void {
  if (!modelName) return;
  modelUnavailableCooldown.set(modelName, Date.now() + cooldownMs);
}

export function isModelUnavailableCooldown(modelName: string): boolean {
  const until = modelUnavailableCooldown.get(modelName);
  if (!until) return false;
  if (Date.now() >= until) {
    modelUnavailableCooldown.delete(modelName);
    return false;
  }
  return true;
}

async function runWithOptionalTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs?: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  if (parentSignal?.aborted) {
    const abortErr = new Error('Permintaan dibatalkan oleh pengguna.');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const controller = new AbortController();
  const onParentAbort = () => {
    const abortErr = new Error('Permintaan dibatalkan oleh pengguna.');
    abortErr.name = 'AbortError';
    controller.abort(abortErr);
  };
  parentSignal?.addEventListener('abort', onParentAbort, { once: true });

  let timer: ReturnType<typeof setTimeout> | null = null;
  let onAbortReject: (() => void) | null = null;
  const cleanup = () => {
    if (timer) clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
    if (onAbortReject) {
      parentSignal?.removeEventListener('abort', onAbortReject);
    }
  };

  return await new Promise<T>((resolve, reject) => {
    let settled = false;

    const finishResolve = (val: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(val);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    if (parentSignal) {
      onAbortReject = () => {
        const abortErr = new Error('Permintaan dibatalkan oleh pengguna.');
        abortErr.name = 'AbortError';
        finishReject(abortErr);
      };
      parentSignal.addEventListener('abort', onAbortReject, { once: true });
    }

    if (timeoutMs && timeoutMs > 0) {
      timer = setTimeout(() => {
        const timeoutErr = new Error(`Permintaan AI melebihi batas waktu ${Math.round(timeoutMs / 1000)} detik.`);
        timeoutErr.name = 'TimeoutError';
        controller.abort(timeoutErr);
        finishReject(timeoutErr);
      }, timeoutMs);
    }

    Promise.resolve()
      .then(() => fn(controller.signal))
      .then(finishResolve, finishReject);
  });
}

export async function checkModelAvailability(
  client: Pick<GoogleGenAI, 'models'>,
  modelName: string,
  operation = 'model-availability-check',
  logger: (entry: GeminiLogEntry) => void = defaultLogGeminiEvent,
): Promise<boolean> {
  const cached = modelAvailabilityCache.get(modelName);
  if (cached && Date.now() - cached.checkedAt < MODEL_CACHE_TTL_MS) {
    return cached.available;
  }

  try {
    const info = await runWithOptionalTimeout(
      (signal) => client.models.get({ model: modelName, config: { abortSignal: signal } }),
      4500,
    );
    const supportedActions = Array.isArray(info?.supportedActions) ? info.supportedActions : null;
    const isAvailable =
      Boolean(info) &&
      (!supportedActions ||
        supportedActions.length === 0 ||
        supportedActions.includes('generateContent'));

    modelAvailabilityCache.set(modelName, { available: isAvailable, checkedAt: Date.now() });
    return isAvailable;
  } catch (err) {
    const status = extractHttpStatus(err);
    logger({
      timestamp: new Date().toISOString(),
      model: modelName,
      operation,
      httpStatus: status,
      attempts: 1,
      errorMessage: `Pemeriksaan ketersediaan model alternatif gagal: ${sanitizeErrorMessage(err)}`,
    });
    if (status === 404 || status === 403 || status === 400) {
      modelAvailabilityCache.set(modelName, { available: false, checkedAt: Date.now() });
      return false;
    }
    // Untuk error sementara (503/504/429) saat models.get, jangan blokir fallback secara permanen
    return true;
  }
}

export interface ExecuteResilienceOptions<T> {
  operation: string;
  primaryModel: string;
  fallbackModel?: string | string[];
  allowedModels?: Set<string>;
  client: Pick<GoogleGenAI, 'models'>;
  runFn: (activeModel: string, signal?: AbortSignal) => Promise<T>;
  attemptTimeoutMs?: number;
  fast503Fallback?: boolean;
  signal?: AbortSignal;
  onProgress?: (event: GeminiProgressEvent) => void;
  sleepFn?: (ms: number) => Promise<void>;
  availabilityChecker?: (modelName: string) => Promise<boolean>;
  logger?: (entry: GeminiLogEntry) => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runModelWithBackoff<T>(params: {
  model: string;
  operation: string;
  usingFallback: boolean;
  maxRetries?: number;
  attemptTimeoutMs?: number;
  signal?: AbortSignal;
  runFn: (activeModel: string, signal?: AbortSignal) => Promise<T>;
  onProgress?: (event: GeminiProgressEvent) => void;
  sleepFn: (ms: number) => Promise<void>;
  logger: (entry: GeminiLogEntry) => void;
}): Promise<
  | { ok: true; data: T; attempts: number }
  | { ok: false; err: unknown; attempts: number; httpStatus: number; cancelled?: boolean }
> {
  const retryLimit = Math.min(params.maxRetries ?? MAX_RETRIES, MAX_RETRIES);
  const maxAttempts = 1 + retryLimit;
  let lastErr: unknown = null;
  let lastStatus = 500;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (params.signal?.aborted) {
      const abortErr = new Error('Permintaan dibatalkan oleh pengguna.');
      abortErr.name = 'AbortError';
      return { ok: false, err: abortErr, attempts: attempt - 1, httpStatus: 499, cancelled: true };
    }

    try {
      const data = await runWithOptionalTimeout(
        (attemptSignal) => params.runFn(params.model, attemptSignal),
        params.attemptTimeoutMs,
        params.signal,
      );
      return { ok: true, data, attempts: attempt };
    } catch (err) {
      if (params.signal?.aborted) {
        const abortErr = new Error('Permintaan dibatalkan oleh pengguna.');
        abortErr.name = 'AbortError';
        return { ok: false, err: abortErr, attempts: attempt, httpStatus: 499, cancelled: true };
      }

      lastErr = err;
      lastStatus = extractHttpStatus(err);
      const safeErrMsg = sanitizeErrorMessage(err);

      params.logger({
        timestamp: new Date().toISOString(),
        model: params.model,
        operation: params.operation,
        httpStatus: lastStatus,
        attempts: attempt,
        errorMessage: safeErrMsg,
      });

      // Jika timeout (504), langsung keluar agar cepat beralih ke model alternatif tanpa mengulang timeout di model yang sama
      if (lastStatus !== 503) {
        return { ok: false, err, attempts: attempt, httpStatus: lastStatus };
      }

      if (attempt < maxAttempts) {
        const delayMs = RETRY_DELAYS_MS[attempt - 1];
        params.onProgress?.({
          type: 'status',
          message: params.usingFallback
            ? `Server AI sedang sibuk. Sistem sedang mencoba menghubungkan kembali dengan model alternatif (${attempt}/${retryLimit})...`
            : `Server AI sedang sibuk. Sistem sedang mencoba menghubungkan kembali (percobaan ulang ${attempt}/${retryLimit})...`,
          attempt,
          maxRetries: retryLimit,
          model: params.model,
          usingFallback: params.usingFallback,
        });
        await params.sleepFn(delayMs);
      }
    }
  }

  return { ok: false, err: lastErr, attempts: maxAttempts, httpStatus: lastStatus };
}

export async function executeWithGeminiResilience<T>(
  options: ExecuteResilienceOptions<T>,
): Promise<GeminiResilienceResult<T>> {
  const sleepFn = options.sleepFn ?? defaultSleep;
  const logger = options.logger ?? defaultLogGeminiEvent;
  const checkAvailability =
    options.availabilityChecker ??
    ((modelName: string) =>
      checkModelAvailability(options.client, modelName, `${options.operation}:availability`, logger));

  const rawCandidates = Array.isArray(options.fallbackModel)
    ? options.fallbackModel
    : options.fallbackModel
    ? [options.fallbackModel]
    : [];

  const candidates = rawCandidates.filter(
    (m, idx, arr) =>
      typeof m === 'string' &&
      m.length > 0 &&
      m !== options.primaryModel &&
      arr.indexOf(m) === idx &&
      (!options.allowedModels || options.allowedModels.has(m)),
  );

  // Jika model utama baru saja terkena 429, 503, atau timeout/lambat dan kandidat alternatif sehat,
  // langsung dahulukan kandidat alternatif agar pengguna langsung mendapat hasil cepat.
  const primaryInCooldown =
    isModelInRateLimitCooldown(options.primaryModel) ||
    isModelInSlowCooldown(options.primaryModel) ||
    (Boolean(options.fast503Fallback) && isModelUnavailableCooldown(options.primaryModel));

  if (primaryInCooldown && candidates.length > 0) {
    for (const candidate of candidates) {
      if (
        isModelInRateLimitCooldown(candidate) ||
        isModelInSlowCooldown(candidate) ||
        isModelUnavailableCooldown(candidate)
      ) {
        continue;
      }
      const candidateAvailable = await checkAvailability(candidate);
      if (!candidateAvailable) continue;
      options.onProgress?.({
        type: 'status',
        message: `Menggunakan model cepat (${candidate}) agar hasil lebih responsif...`,
        attempt: 1,
        maxRetries: MAX_RETRIES,
        model: candidate,
        usingFallback: true,
      });
      const outcome = await runModelWithBackoff({
        model: candidate,
        operation: options.operation,
        usingFallback: true,
        maxRetries: 1,
        attemptTimeoutMs: options.attemptTimeoutMs,
        signal: options.signal,
        runFn: options.runFn,
        onProgress: options.onProgress,
        sleepFn,
        logger,
      });
      if (outcome.ok) {
        return {
          data: outcome.data,
          modelUsed: candidate,
          usedFallback: true,
          totalAttempts: outcome.attempts,
        };
      }
      if (outcome.cancelled) {
        throw outcome.err;
      }
      if (outcome.httpStatus === 429) {
        markModelRateLimited(candidate);
      } else if (outcome.httpStatus === 504) {
        markModelSlow(candidate);
      } else if (outcome.httpStatus === 503 && options.fast503Fallback) {
        markModelUnavailable(candidate);
      }
    }
  }

  const primaryRetries =
    options.fast503Fallback && candidates.length > 0
      ? 0
      : primaryInCooldown
      ? 0
      : MAX_RETRIES;

  const primaryOutcome = await runModelWithBackoff({
    model: options.primaryModel,
    operation: options.operation,
    usingFallback: false,
    maxRetries: primaryRetries,
    attemptTimeoutMs: options.attemptTimeoutMs,
    signal: options.signal,
    runFn: options.runFn,
    onProgress: options.onProgress,
    sleepFn,
    logger,
  });

  if (primaryOutcome.ok) {
    return {
      data: primaryOutcome.data,
      modelUsed: options.primaryModel,
      usedFallback: false,
      totalAttempts: primaryOutcome.attempts,
    };
  }

  if (primaryOutcome.cancelled) {
    throw primaryOutcome.err;
  }

  if (primaryOutcome.httpStatus === 429) {
    markModelRateLimited(options.primaryModel);
  } else if (primaryOutcome.httpStatus === 504) {
    markModelSlow(options.primaryModel);
  } else if (primaryOutcome.httpStatus === 503 && options.fast503Fallback && candidates.length > 0) {
    markModelUnavailable(options.primaryModel);
  }

  // 503, 429, atau 504 (timeout) dapat berpindah ke model alternatif;
  // error 400/403/404/500 langsung diteruskan tanpa fallback.
  const canTryFallback =
    primaryOutcome.httpStatus === 503 ||
    primaryOutcome.httpStatus === 429 ||
    primaryOutcome.httpStatus === 504;
  if (!canTryFallback) {
    throw primaryOutcome.err;
  }

  if (candidates.length === 0) {
    if (primaryOutcome.httpStatus === 429 || primaryOutcome.httpStatus === 504) {
      throw primaryOutcome.err;
    }
    throw new GeminiAllUnavailableError('AI sementara tidak tersedia. Silakan coba kembali.', {
      httpStatus: 503,
      retryable: true,
      attempts: primaryOutcome.attempts,
      model: options.primaryModel,
      operation: options.operation,
    });
  }

  let totalAttempts = primaryOutcome.attempts;
  let lastModelTried = options.primaryModel;
  let lastFallbackStatus = primaryOutcome.httpStatus;
  let lastFallbackErr = primaryOutcome.err;

  for (let i = 0; i < candidates.length; i++) {
    const candidateFallback = candidates[i];
    const fallbackAvailable = await checkAvailability(candidateFallback);
    if (!fallbackAvailable) {
      logger({
        timestamp: new Date().toISOString(),
        model: candidateFallback,
        operation: options.operation,
        httpStatus: 404,
        attempts: totalAttempts,
        errorMessage: `Model alternatif ${candidateFallback} tidak tersedia; fallback dilewati.`,
      });
      continue;
    }

    lastModelTried = candidateFallback;
    options.onProgress?.({
      type: 'status',
      message:
        primaryOutcome.httpStatus === 504
          ? `Model utama terlalu lambat. Beralih ke model cepat (${candidateFallback})...`
          : `Server AI sedang sibuk. Sistem sedang mencoba menghubungkan kembali menggunakan model ${candidateFallback}...`,
      attempt: 1,
      maxRetries: MAX_RETRIES,
      model: candidateFallback,
      usingFallback: true,
    });

    const isSingleOrLast = candidates.length === 1 || i === candidates.length - 1;
    const fallbackOutcome = await runModelWithBackoff({
      model: candidateFallback,
      operation: options.operation,
      usingFallback: true,
      maxRetries: isSingleOrLast ? MAX_RETRIES : 1,
      attemptTimeoutMs: options.attemptTimeoutMs,
      signal: options.signal,
      runFn: options.runFn,
      onProgress: options.onProgress,
      sleepFn,
      logger,
    });

    totalAttempts += fallbackOutcome.attempts;

    if (fallbackOutcome.ok) {
      return {
        data: fallbackOutcome.data,
        modelUsed: candidateFallback,
        usedFallback: true,
        totalAttempts,
      };
    }

    if (fallbackOutcome.cancelled) {
      throw fallbackOutcome.err;
    }

    lastFallbackStatus = fallbackOutcome.httpStatus;
    lastFallbackErr = fallbackOutcome.err;

    if (fallbackOutcome.httpStatus === 429) {
      markModelRateLimited(candidateFallback);
    } else if (fallbackOutcome.httpStatus === 504) {
      markModelSlow(candidateFallback);
    }

    if (
      fallbackOutcome.httpStatus !== 503 &&
      fallbackOutcome.httpStatus !== 429 &&
      fallbackOutcome.httpStatus !== 504
    ) {
      throw fallbackOutcome.err;
    }
  }

  if (lastFallbackStatus === 429 || lastFallbackStatus === 504) {
    throw lastFallbackErr;
  }

  throw new GeminiAllUnavailableError('AI sementara tidak tersedia. Silakan coba kembali.', {
    httpStatus: 503,
    retryable: true,
    attempts: totalAttempts,
    model: lastModelTried,
    operation: options.operation,
  });
}
