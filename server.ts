import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  consumeTikTokOAuthState,
  createTikTokOAuthState,
  deleteTikTokSession,
  exchangeTikTokCode,
  fetchTikTokDashboardForSession,
  formatTikTokOAuthError,
  getTikTokRedirectUri,
  getTikTokRequestedScope,
  getTikTokSession,
  isAllowedRequestOrigin,
  isTikTokConfigured,
  renderOAuthCallbackHtml,
  saveTikTokSession,
  TIKTOK_AUTHORIZE_URL,
  TIKTOK_SESSION_COOKIE_NAME,
  TIKTOK_STATE_COOKIE_NAME,
} from './server/tiktokOAuth.ts';
import {
  consumeInstagramOAuthState,
  createInstagramOAuthState,
  deleteInstagramSession,
  exchangeInstagramCode,
  FACEBOOK_AUTHORIZE_URL,
  fetchInstagramDashboardForSession,
  getFacebookInstagramRequestedScope,
  getInstagramRedirectUri,
  getInstagramSession,
  hasInstagramPendingState,
  INSTAGRAM_AUTHORIZE_URL,
  INSTAGRAM_SCOPE,
  INSTAGRAM_SESSION_COOKIE_NAME,
  INSTAGRAM_STATE_COOKIE_NAME,
  type InstagramAuthMode,
  isInstagramConfigured,
  renderInstagramCallbackHtml,
  saveInstagramSession,
} from './server/instagramOAuth.ts';
import {
  consumeYouTubeOAuthState,
  createYouTubeOAuthState,
  deleteYouTubeSession,
  exchangeYouTubeCode,
  fetchYouTubeDashboardForSession,
  getYouTubeRedirectUri,
  getYouTubeSession,
  hasYouTubePendingState,
  isYouTubeOAuthConfigured,
  renderYouTubeCallbackHtml,
  saveYouTubeSession,
  YOUTUBE_AUTHORIZE_URL,
  YOUTUBE_SCOPE,
  YOUTUBE_SESSION_COOKIE_NAME,
  YOUTUBE_STATE_COOKIE_NAME,
} from './server/youtubeOAuth.ts';
import { PERSISTENT_COOKIE_MAX_AGE_MS } from './server/oauthSessionStore.ts';
import {
  buildPublishingCapabilities,
  checkDirectUploadEligibility,
  isValidPublishingPlatform,
} from './server/publishingCapabilities.ts';

import {
  generateGrowthStrategistAnalysis,
  generateGrowthStrategistChatAnswer,
} from './server/growthStrategistAi.ts';
import {
  generateCuriosityIdeation,
  type CuriosityIdeationMode,
  type CuriosityPillarId,
} from './server/curiosityIdeationAi.ts';
import {
  generateCpnsIdeation,
  type CpnsIdeationMode,
  type CpnsPillarId,
  type CpnsVideoFormatId,
} from './server/cpnsIdeationAi.ts';
import {
  defaultLogGeminiEvent,
  executeWithGeminiResilience,
  extractHttpStatus,
  GeminiAllUnavailableError,
  isModelInRateLimitCooldown,
  markModelRateLimited,
  sanitizeErrorMessage,
  TEXT_FALLBACK_CANDIDATES,
  TTS_FALLBACK_MAP,
  type GeminiProgressEvent,
} from './server/geminiResilience.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase projectId from firebase-applet-config.json strictly for verifyIdToken
let firebaseProjectId = '';
try {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;
const adminAuth = adminApp ? getAuth(adminApp) : null;

// Shared Gemini API clients (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);
const ALLOWED_TTS_MODELS = new Set(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

// Mencegah permintaan ganda bersamaan dari klik berulang pada operasi yang sama per pengguna (dengan TTL pengaman)
const IN_FLIGHT_LOCK_TTL_MS = 120 * 1000;
const inFlightRequests = new Map<string, number>();
let searchGroundingCooldownUntil = 0;

function acquireInFlightLock(lockKey: string): boolean {
  const existingAt = inFlightRequests.get(lockKey);
  if (existingAt && Date.now() - existingAt < IN_FLIGHT_LOCK_TTL_MS) {
    return false;
  }
  inFlightRequests.set(lockKey, Date.now());
  return true;
}

function releaseInFlightLock(lockKey: string): void {
  inFlightRequests.delete(lockKey);
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!adminAuth) {
    res.status(503).json({ error: 'Konfigurasi Firebase proyek belum tersedia di server.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan masuk dengan Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Email akun Google belum terverifikasi.' });
      return;
    }
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email ?? '',
    };
    next();
  } catch (err) {
    console.error('verifyIdToken failed:', err);
    res.status(401).json({ error: 'Token sesi tidak valid atau kedaluwarsa. Silakan muat ulang atau masuk kembali.' });
  }
}

function getSafeTextModel(requested?: unknown): string {
  if (typeof requested === 'string' && ALLOWED_TEXT_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-4-hydrogen';
}

function getSafeTtsModel(requested?: unknown): string {
  if (typeof requested === 'string' && ALLOWED_TTS_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-3.8-flash-tts';
}

function getFastThinkingConfig(modelName: string) {
  if (modelName === 'gemini-4-hydrogen') {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

function safeParseAiJson<T extends Record<string, unknown>>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function mapGeminiError(
  err: unknown,
  operation = 'gemini-request',
  fallbackModelName = 'unknown',
): { status: number; message: string; retryable: boolean } {
  if (err instanceof GeminiAllUnavailableError) {
    return {
      status: 503,
      message: 'AI sementara tidak tersedia. Silakan coba kembali.',
      retryable: true,
    };
  }

  if (err instanceof Error && err.name === 'AbortError') {
    return {
      status: 499,
      message: 'Permintaan dibatalkan.',
      retryable: false,
    };
  }

  const status = extractHttpStatus(err);
  const safeMsg = sanitizeErrorMessage(err);

  if (status === 504) {
    return {
      status: 504,
      message: 'Server AI membutuhkan waktu terlalu lama untuk merespons. Silakan coba kembali.',
      retryable: true,
    };
  }
  if (status === 503) {
    return {
      status: 503,
      message: 'AI sementara tidak tersedia. Silakan coba kembali.',
      retryable: true,
    };
  }
  if (status === 403 || safeMsg.includes('API_KEY_INVALID') || safeMsg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Kunci API Gemini belum valid atau tidak memiliki izin. Silakan periksa API key Anda di panel Settings > Secrets.',
      retryable: false,
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'Kuota permintaan Gemini API sedang penuh (429). Silakan tunggu beberapa saat lalu coba lagi, atau gunakan API key berbayar melalui panel Settings > Secrets.',
      retryable: true,
    };
  }
  if (status === 404) {
    return {
      status: 404,
      message: 'Model Gemini yang dipilih tidak tersedia pada endpoint saat ini.',
      retryable: false,
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'Permintaan tidak valid untuk Gemini API. Periksa kembali masukan Anda.',
      retryable: false,
    };
  }

  defaultLogGeminiEvent({
    timestamp: new Date().toISOString(),
    model: fallbackModelName,
    operation,
    httpStatus: status,
    attempts: 1,
    errorMessage: safeMsg,
  });

  return {
    status: 500,
    message: 'Terjadi kesalahan pada server AI. Silakan coba kembali.',
    retryable: true,
  };
}

function createAiResponder(req: Request, res: Response, lockKey?: string) {
  req.setTimeout?.(0);
  res.setTimeout?.(0);
  const wantsNdjson = Boolean(req.headers.accept?.includes('application/x-ndjson'));
  const abortController = new AbortController();
  let streamStarted = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastProgressMessage = 'Menghubungkan ke AI...';

  const stopHeartbeat = () => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const ensureStreamHeaders = () => {
    if (wantsNdjson && !streamStarted && !res.headersSent && !res.writableEnded) {
      streamStarted = true;
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    }
  };

  const writeNdjsonLine = (payload: unknown) => {
    if (res.writableEnded || res.destroyed) return;
    ensureStreamHeaders();
    if (!res.writableEnded && !res.destroyed) {
      res.write(`${JSON.stringify(payload)}\n`);
    }
  };

  res.on('close', () => {
    stopHeartbeat();
    if (!res.writableEnded) {
      const abortErr = new Error('Koneksi klien terputus sebelum selesai.');
      abortErr.name = 'AbortError';
      abortController.abort(abortErr);
    }
    if (lockKey) {
      releaseInFlightLock(lockKey);
    }
  });

  return {
    signal: abortController.signal,
    startHeartbeat(initialMessage: string) {
      lastProgressMessage = initialMessage;
      if (!wantsNdjson) return;
      writeNdjsonLine({
        type: 'status',
        message: initialMessage,
        attempt: 1,
        maxRetries: 2,
        model: 'auto',
      });
      stopHeartbeat();
      heartbeatTimer = setInterval(() => {
        if (res.writableEnded || res.destroyed || abortController.signal.aborted) {
          stopHeartbeat();
          return;
        }
        writeNdjsonLine({
          type: 'status',
          message: lastProgressMessage,
          attempt: 1,
          maxRetries: 2,
          model: 'auto',
        });
      }, 6000);
    },
    sendProgress(event: GeminiProgressEvent) {
      if (event.message) {
        lastProgressMessage = event.message;
      }
      if (!wantsNdjson) return;
      writeNdjsonLine(event);
    },
    sendResult(data: unknown) {
      stopHeartbeat();
      if (res.writableEnded || res.destroyed) return;
      if (wantsNdjson) {
        writeNdjsonLine({ type: 'result', data });
        res.end();
        return;
      }
      res.json(data);
    },
    sendError(status: number, message: string, retryable = true) {
      stopHeartbeat();
      if (res.writableEnded || res.destroyed) return;
      if (wantsNdjson && streamStarted) {
        res.write(`${JSON.stringify({ type: 'error', status, error: message, retryable })}\n`);
        res.end();
        return;
      }
      res.status(status).json({ error: message, retryable });
    },
  };
}

function splitTextForTts(text: string, maxChunkLength = 1400): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (cleaned.length <= maxChunkLength) {
    return [cleaned];
  }

  const paragraphs = cleaned.split(/\n+/).filter((p) => p.trim().length > 0);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).trim().length <= maxChunkLength) {
      current = current ? `${current}\n\n${para}` : para;
    } else {
      if (current) chunks.push(current);
      if (para.length <= maxChunkLength) {
        current = para;
      } else {
        // Split long paragraph by sentence
        const sentences = para.match(/[^.!?]+[.!?]+(\s|$)/g) || [para];
        let sub = '';
        for (const sent of sentences) {
          if ((sub + ' ' + sent).trim().length <= maxChunkLength) {
            sub = sub ? `${sub} ${sent.trim()}` : sent.trim();
          } else {
            if (sub) chunks.push(sub);
            sub = sent.trim().slice(0, maxChunkLength);
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [cleaned.slice(0, maxChunkLength)];
}

function concatenateWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 0) {
    return Buffer.alloc(0);
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  // Standard RIFF WAV header is 44 bytes (Gemini unary TTS outputs 24kHz mono 16-bit WAV)
  const firstHeader = Buffer.from(wavBuffers[0].subarray(0, 44));
  const pcmChunks = wavBuffers.map((buf) => (buf.length > 44 ? buf.subarray(44) : buf));
  const totalDataLength = pcmChunks.reduce((acc, b) => acc + b.length, 0);

  // Update RIFF chunk size (total length - 8) and data subchunk size
  firstHeader.writeUInt32LE(36 + totalDataLength, 4);
  firstHeader.writeUInt32LE(totalDataLength, 40);

  return Buffer.concat([firstHeader, ...pcmChunks]);
}

function estimateWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  // Read byteRate from WAV header bytes 28..31 (fallback 48000 for 24kHz mono 16-bit)
  const byteRate = wavBuffer.readUInt32LE(28) || 48000;
  const dataSize = wavBuffer.length - 44;
  return Math.max(0.1, Number((dataSize / byteRate).toFixed(1)));
}

function cleanNarrationForSpeech(rawText: string): string {
  // Strip any stray bracketed visual instructions if user accidentally left them
  return rawText
    .replace(/\[(?:VISUAL|ARAHAN VISUAL|LAYAR|GAMBAR|CATATAN VISUAL)[^\]]*\]/gi, '')
    .replace(/\((?:VISUAL|ARAHAN VISUAL|GAMBAR):[^)]*\)/gi, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20mb' }));
  app.use(cookieParser());

  const TIKTOK_SESSION_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  const TIKTOK_STATE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'EDUCONTENT STUDIO' });
  });

  // --- TikTok OAuth 2.0 (Login Kit v2 + optional Display API v2) ---
  app.get('/api/tiktok/status', (req: Request, res: Response) => {
    const sid = req.cookies?.[TIKTOK_SESSION_COOKIE_NAME] as string | undefined;
    const session = getTikTokSession(sid);
    if (session && sid) {
      res.cookie(TIKTOK_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
    }
    res.json({
      configured: isTikTokConfigured(),
      connected: Boolean(session),
      grantedScopes: session?.grantedScopes || [],
      hasDisplayApiScopes: Boolean(
        session?.grantedScopes.includes('user.info.stats') ||
          session?.grantedScopes.includes('video.list'),
      ),
    });
  });

  app.get('/api/tiktok/auth/url', (req: Request, res: Response) => {
    const clientKey = process.env['TIKTOK_CLIENT_KEY']?.trim();
    if (!clientKey || !process.env['TIKTOK_CLIENT_SECRET']?.trim()) {
      res.status(400).json({
        error:
          'TIKTOK_CLIENT_KEY dan TIKTOK_CLIENT_SECRET belum diisi di Settings > Secrets.',
      });
      return;
    }

    const includeDisplayApi = req.query['includeDisplayApi'] === '1';
    const requestedScope = getTikTokRequestedScope(includeDisplayApi);
    const { state, nonce } = createTikTokOAuthState();
    res.cookie(TIKTOK_STATE_COOKIE_NAME, nonce, {
      ...TIKTOK_STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_key: clientKey,
      redirect_uri: getTikTokRedirectUri(),
      response_type: 'code',
      scope: requestedScope,
      state,
    });
    res.json({ url: `${TIKTOK_AUTHORIZE_URL}?${params.toString()}` });
  });

  // Register BOTH /auth/callback and /auth/callback/ so trailing slash differences never 404.
  // Dispatches cleanly between Instagram and TikTok based on single-use pending state.
  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDescription =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;

    const isYouTubeCallback = hasYouTubePendingState(state);

    if (isYouTubeCallback) {
      const ytStateNonce = req.cookies?.[YOUTUBE_STATE_COOKIE_NAME] as string | undefined;
      res.clearCookie(YOUTUBE_STATE_COOKIE_NAME, TIKTOK_STATE_COOKIE_BASE);

      const consumedYt = consumeYouTubeOAuthState(state, ytStateNonce);
      if (error || !code || !consumedYt.valid || !consumedYt.codeVerifier) {
        res
          .status(400)
          .type('html')
          .send(
            renderYouTubeCallbackHtml(
              false,
              errorDescription || error || 'Validasi keamanan OAuth YouTube gagal atau kedaluwarsa.',
            ),
          );
        return;
      }

      try {
        const exchanged = await exchangeYouTubeCode(code, consumedYt.codeVerifier);
        const sessionId = crypto.randomBytes(32).toString('hex');
        saveYouTubeSession(
          sessionId,
          exchanged.accessToken,
          exchanged.refreshToken,
          exchanged.expiresInSec,
        );
        res.cookie(YOUTUBE_SESSION_COOKIE_NAME, sessionId, {
          ...TIKTOK_SESSION_COOKIE_BASE,
          maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
        });
        res.type('html').send(renderYouTubeCallbackHtml(true));
      } catch (err) {
        console.error('YouTube OAuth callback error:', err);
        res
          .status(500)
          .type('html')
          .send(
            renderYouTubeCallbackHtml(
              false,
              err instanceof Error ? err.message : 'Gagal menukar token YouTube.',
            ),
          );
      }
      return;
    }

    const isInstagramCallback = hasInstagramPendingState(state);

    if (isInstagramCallback) {
      const igStateNonce = req.cookies?.[INSTAGRAM_STATE_COOKIE_NAME] as string | undefined;
      res.clearCookie(INSTAGRAM_STATE_COOKIE_NAME, TIKTOK_STATE_COOKIE_BASE);

      const consumed = consumeInstagramOAuthState(state, igStateNonce);
      if (error || !code || !consumed.valid) {
        res
          .status(400)
          .type('html')
          .send(
            renderInstagramCallbackHtml(
              false,
              errorDescription || error || 'Validasi keamanan OAuth Instagram gagal atau kedaluwarsa.',
            ),
          );
        return;
      }

      try {
        const exchanged = await exchangeInstagramCode(code, consumed.mode);
        const sessionId = crypto.randomBytes(32).toString('hex');
        saveInstagramSession(
          sessionId,
          exchanged.accessToken,
          exchanged.userId,
          exchanged.expiresInSec,
          exchanged.mode,
        );
        res.cookie(INSTAGRAM_SESSION_COOKIE_NAME, sessionId, {
          ...TIKTOK_SESSION_COOKIE_BASE,
          maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
        });
        res.type('html').send(renderInstagramCallbackHtml(true));
      } catch (err) {
        console.error('Instagram OAuth callback error:', err);
        res
          .status(500)
          .type('html')
          .send(
            renderInstagramCallbackHtml(
              false,
              err instanceof Error ? err.message : 'Gagal menukar token Instagram.',
            ),
          );
      }
      return;
    }

    const stateNonce = req.cookies?.[TIKTOK_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(TIKTOK_STATE_COOKIE_NAME, TIKTOK_STATE_COOKIE_BASE);

    const stateValid = consumeTikTokOAuthState(state, stateNonce);
    if (error || !code || !stateValid) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            formatTikTokOAuthError(error, errorDescription),
          ),
        );
      return;
    }

    try {
      const exchanged = await exchangeTikTokCode(code);
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveTikTokSession(
        sessionId,
        exchanged.accessToken,
        exchanged.openId,
        exchanged.expiresInSec,
        exchanged.grantedScopes,
        exchanged.refreshToken,
        exchanged.refreshExpiresInSec,
      );
      res.cookie(TIKTOK_SESSION_COOKIE_NAME, sessionId, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('TikTok OAuth callback error:', err);
      // Avoid 502/503/504 (intercepted by AI Studio Nginx warmup.html)
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            err instanceof Error ? err.message : 'Gagal menukar token TikTok.',
          ),
        );
    }
  });

  app.get('/api/tiktok/dashboard', async (req: Request, res: Response) => {
    const sid = req.cookies?.[TIKTOK_SESSION_COOKIE_NAME] as string | undefined;
    const session = getTikTokSession(sid);
    if (!session || !sid) {
      res.status(401).json({
        error: 'Akun TikTok belum terhubung atau sesi sudah kedaluwarsa.',
      });
      return;
    }

    try {
      const dashboard = await fetchTikTokDashboardForSession(sid, session);
      res.cookie(TIKTOK_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
      res.json(dashboard);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        deleteTikTokSession(sid);
        res.clearCookie(TIKTOK_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
        res.status(401).json({
          error:
            err instanceof Error
              ? err.message
              : 'Sesi TikTok sudah berakhir. Silakan hubungkan ulang TikTok.',
        });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memuat data TikTok.',
      });
    }
  });

  app.post('/api/tiktok/logout', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[TIKTOK_SESSION_COOKIE_NAME] as string | undefined;
    deleteTikTokSession(sid);
    res.clearCookie(TIKTOK_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
    res.json({ ok: true });
  });

  // --- Instagram OAuth 2.0 (Instagram Login OR Facebook Login + Graph API v21) ---
  app.get('/api/instagram/status', (req: Request, res: Response) => {
    const sid = req.cookies?.[INSTAGRAM_SESSION_COOKIE_NAME] as string | undefined;
    const session = getInstagramSession(sid);
    if (session && sid) {
      res.cookie(INSTAGRAM_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
    }
    res.json({
      configured: isInstagramConfigured(),
      connected: Boolean(session),
      mode: session?.mode || null,
    });
  });

  app.get('/api/instagram/auth/url', (req: Request, res: Response) => {
    const clientId = process.env['INSTAGRAM_CLIENT_ID']?.trim();
    if (!clientId || !process.env['INSTAGRAM_CLIENT_SECRET']?.trim()) {
      res.status(400).json({
        error:
          'INSTAGRAM_CLIENT_ID dan INSTAGRAM_CLIENT_SECRET belum diisi di Settings > Secrets.',
      });
      return;
    }

    const mode: InstagramAuthMode =
      req.query['mode'] === 'facebook' ? 'facebook' : 'instagram';
    const includeInsights = req.query['includeInsights'] === '1';
    const includeBusiness = req.query['includeBusiness'] === '1';
    const { state, nonce } = createInstagramOAuthState(mode);
    res.cookie(INSTAGRAM_STATE_COOKIE_NAME, nonce, {
      ...TIKTOK_STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getInstagramRedirectUri(),
      response_type: 'code',
      scope:
        mode === 'facebook'
          ? getFacebookInstagramRequestedScope(includeInsights, includeBusiness)
          : INSTAGRAM_SCOPE,
      state,
    });
    if (mode === 'facebook') {
      params.set('auth_type', 'reauthorize');
    }
    const baseUrl =
      mode === 'facebook' ? FACEBOOK_AUTHORIZE_URL : INSTAGRAM_AUTHORIZE_URL;
    res.json({ url: `${baseUrl}?${params.toString()}` });
  });

  app.get('/api/instagram/dashboard', async (req: Request, res: Response) => {
    const sid = req.cookies?.[INSTAGRAM_SESSION_COOKIE_NAME] as string | undefined;
    const session = getInstagramSession(sid);
    if (!session || !sid) {
      res.status(401).json({
        error: 'Akun Instagram belum terhubung atau sesi sudah kedaluwarsa.',
      });
      return;
    }

    try {
      const dashboard = await fetchInstagramDashboardForSession(sid, session);
      res.cookie(INSTAGRAM_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
      res.json(dashboard);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        deleteInstagramSession(sid);
        res.clearCookie(INSTAGRAM_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
        res.status(401).json({
          error:
            err instanceof Error
              ? err.message
              : 'Sesi Instagram sudah berakhir. Silakan hubungkan ulang Instagram.',
        });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memuat data Instagram.',
      });
    }
  });

  app.post('/api/instagram/logout', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[INSTAGRAM_SESSION_COOKIE_NAME] as string | undefined;
    deleteInstagramSession(sid);
    res.clearCookie(INSTAGRAM_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
    res.json({ ok: true });
  });

  // --- Standalone YouTube OAuth 2.0 (User's own Google Cloud project, e.g. Educontent) ---
  app.get('/api/youtube/status', (req: Request, res: Response) => {
    const sid = req.cookies?.[YOUTUBE_SESSION_COOKIE_NAME] as string | undefined;
    const session = getYouTubeSession(sid);
    if (session && sid) {
      res.cookie(YOUTUBE_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
    }
    res.json({
      configured: isYouTubeOAuthConfigured(),
      connected: Boolean(session),
    });
  });

  app.get('/api/youtube/auth/url', (_req: Request, res: Response) => {
    const clientId = process.env['YOUTUBE_CLIENT_ID']?.trim();
    if (!clientId || !process.env['YOUTUBE_CLIENT_SECRET']?.trim()) {
      res.status(400).json({
        error:
          'YOUTUBE_CLIENT_ID dan YOUTUBE_CLIENT_SECRET belum diisi di Settings > Secrets.',
      });
      return;
    }

    const { state, nonce, codeChallenge } = createYouTubeOAuthState();
    res.cookie(YOUTUBE_STATE_COOKIE_NAME, nonce, {
      ...TIKTOK_STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getYouTubeRedirectUri(),
      response_type: 'code',
      scope: YOUTUBE_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    res.json({ url: `${YOUTUBE_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get('/api/youtube/dashboard', async (req: Request, res: Response) => {
    const sid = req.cookies?.[YOUTUBE_SESSION_COOKIE_NAME] as string | undefined;
    const session = getYouTubeSession(sid);
    if (!session || !sid) {
      res.status(401).json({
        error: 'Akun YouTube belum terhubung atau sesi sudah kedaluwarsa.',
      });
      return;
    }

    try {
      const dashboard = await fetchYouTubeDashboardForSession(session, sid);
      res.cookie(YOUTUBE_SESSION_COOKIE_NAME, sid, {
        ...TIKTOK_SESSION_COOKIE_BASE,
        maxAge: PERSISTENT_COOKIE_MAX_AGE_MS,
      });
      res.json(dashboard);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        deleteYouTubeSession(sid);
        res.clearCookie(YOUTUBE_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
        res.status(401).json({
          error:
            err instanceof Error
              ? err.message
              : 'Sesi YouTube sudah berakhir. Silakan hubungkan ulang YouTube.',
        });
        return;
      }
      res.status(status && status >= 400 && status < 500 ? status : 400).json({
        error: err instanceof Error ? err.message : 'Gagal memuat data YouTube.',
      });
    }
  });

  app.post('/api/youtube/logout', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[YOUTUBE_SESSION_COOKIE_NAME] as string | undefined;
    deleteYouTubeSession(sid);
    res.clearCookie(YOUTUBE_SESSION_COOKIE_NAME, TIKTOK_SESSION_COOKIE_BASE);
    res.json({ ok: true });
  });

  // 1. Social Media Trend & Viral Learning Content Analysis Endpoint
  app.post('/api/ai/analyze-curriculum', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:analyze-curriculum`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan analisa sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menganalisa tren konten pembelajaran...');
    let selectedModel = 'gemini-4-hydrogen';

    try {
      const {
        topic = 'Konten Edukasi Anak SD',
        targetAudience = 'Semua Siswa SD & Orang Tua',
        platform = 'Semua Platform Sosmed (TikTok, Reels, Shorts)',
        englishLibraryContext = null,
        curiosityLibraryContext = null,
        cpnsLibraryContext = null,
        model,
      } = req.body ?? {};

      const cleanTopic = String(topic || 'Konten Edukasi Anak SD').trim().slice(0, 500);
      const cleanAudience = String(targetAudience || 'Semua Siswa SD & Orang Tua').trim().slice(0, 100);
      const cleanPlatform = String(platform || 'Semua Platform Sosmed').trim().slice(0, 100);
      const engCtx =
        englishLibraryContext && typeof englishLibraryContext === 'object'
          ? {
              pillarLabel: String((englishLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((englishLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((englishLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 200),
            }
          : null;
      const curiosityCtx =
        curiosityLibraryContext && typeof curiosityLibraryContext === 'object'
          ? {
              pillarLabel: String((curiosityLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((curiosityLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((curiosityLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 240),
              visualStyle: String((curiosityLibraryContext as Record<string, unknown>).visualStyle || '').trim().slice(0, 160),
            }
          : null;
      const cpnsCtx =
        cpnsLibraryContext && typeof cpnsLibraryContext === 'object'
          ? {
              pillarLabel: String((cpnsLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((cpnsLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((cpnsLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 240),
              visualStyle: String((cpnsLibraryContext as Record<string, unknown>).visualStyle || '').trim().slice(0, 160),
            }
          : null;
      selectedModel = getSafeTextModel(model);

      // Step 1: Gather live social media trend context via Google Search grounding (best-effort, fast 8.5s timeout)
      let liveTrendContext = '';
      let searchSources: string[] = [];
      let step1PrimaryUnavailable = isModelInRateLimitCooldown(selectedModel);

      if (Date.now() >= searchGroundingCooldownUntil && !responder.signal.aborted) {
        const searchCandidates = [
          selectedModel,
          ...(TEXT_FALLBACK_CANDIDATES[selectedModel] || []),
        ]
          .filter(
            (m, idx, arr) =>
              ALLOWED_TEXT_MODELS.has(m) &&
              arr.indexOf(m) === idx &&
              !isModelInRateLimitCooldown(m),
          )
          .slice(0, 1);

        for (const searchModel of searchCandidates) {
          const searchAbort = AbortSignal.any
            ? AbortSignal.any([responder.signal, AbortSignal.timeout(8500)])
            : AbortSignal.timeout(8500);
          try {
            const searchResp = await ai.models.generateContent({
              model: searchModel,
              contents: `Cari tahu tren konten edukasi dan pembelajaran anak/sekolah dasar yang sedang ramai diminati atau viral di media sosial Indonesia saat ini (${cleanPlatform}) terkait topik "${cleanTopic}" untuk audiens "${cleanAudience}". Sebutkan pola topik, gaya penyajian, dan alasan kenapa banyak ditonton, di-save, atau di-share.`,
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: getFastThinkingConfig(searchModel),
                abortSignal: searchAbort,
              },
            });

            liveTrendContext = (searchResp.text ?? '').trim();
            const chunks = searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(chunks)) {
              searchSources = chunks
                .map((c: { web?: { title?: string; uri?: string } }) => c.web?.title || '')
                .filter((t: string) => t.length > 0)
                .slice(0, 5);
            }
            searchGroundingCooldownUntil = 0;
            break;
          } catch (searchErr) {
            if (responder.signal.aborted) throw searchErr;
            const searchStatus = extractHttpStatus(searchErr);
            if (searchStatus === 429) {
              searchGroundingCooldownUntil = Date.now() + 30 * 60 * 1000;
            } else if (searchStatus === 503 || searchStatus === 504) {
              if (searchModel === selectedModel) {
                step1PrimaryUnavailable = true;
              }
              searchGroundingCooldownUntil = Date.now() + 2 * 60 * 1000;
            } else if (searchStatus === 403 || searchStatus === 400 || searchStatus === 404) {
              searchGroundingCooldownUntil = Date.now() + 30 * 60 * 1000;
            }
            console.info(
              `[analyze-curriculum] Search grounding dilewati (${searchModel}, status ${searchStatus}), lanjut analisa langsung.`,
            );
          }
        }
      }

      const systemInstruction = `Anda adalah Analis Tren Media Sosial & Strategi Konten Edukasi Indonesia.
Tugas Anda sederhana dan praktis: menganalisa konten pembelajaran apa yang sedang banyak peminatnya atau berpotensi viral di media sosial sekarang, lalu memberikan rekomendasi konten saran yang konkret.
Jangan membahas Capaian Pembelajaran (CP), Tujuan Pembelajaran (TP), atau birokrasi kurikulum yang rumit. Fokus pada minat audiens sosmed, daya tarik visual/emosional, potensi save & share, dan saran konten siap eksekusi dalam Bahasa Indonesia.`;

      const englishResearchNote = engCtx?.topicTitle
        ? `\nKONTEKS ENGLISH CONTENT LIBRARY (ENGLISH MADE EASY – INDONESIAN KIDS):
- Pilar & Sub-bagian: ${engCtx.pillarLabel}${engCtx.subSectionTitle ? ` · ${engCtx.subSectionTitle}` : ''}
- Materi Terpilih: ${engCtx.topicTitle}
- Situasi yang Diangkat: Gunakan situasi umum kehidupan sehari-hari yang paling relevan dengan topik "${engCtx.topicTitle}", dekat dengan audiens secara luas, dan memiliki potensi viral tinggi (memicu rasa ingin tahu, save, dan share).
- Standar: Target audiens anak Indonesia usia 8–12 tahun (kelas 3–6 SD), level Beginner–Elementary, bahasa pengantar Bahasa Indonesia, praktis, komunikatif, bukan ceramah buku pelajaran.\n`
        : '';

      const curiosityResearchNote = curiosityCtx?.topicTitle
        ? `\nKONTEKS CURIOSITY & FUN FACTS:
- Pilar & Sub-bagian: ${curiosityCtx.pillarLabel}${curiosityCtx.subSectionTitle ? ` · ${curiosityCtx.subSectionTitle}` : ''}
- Topik Materi Umum Terpilih: ${curiosityCtx.topicTitle} (ini adalah tema materi umum — bebas dieksplorasi ke berbagai sudut pandang, pertanyaan unik, mitos vs fakta, dan judul video yang menarik).
- Pendekatan Visual: ${curiosityCtx.visualStyle || 'Visual edukatif / ilustrasi menarik sesuai format platform pilihan'}
- Standar: Eksplorasi berbagai sudut pandang paling menarik & dekat dengan kehidupan sehari-hari dari tema "${curiosityCtx.topicTitle}", jaga akurasi fakta (bedakan fakta ilmiah, hipotesis, dan mitos), dan sesuaikan penyajiannya secara fleksibel untuk "${cleanPlatform}" (video pendek maupun video edukasi berdurasi panjang).\n`
        : '';

      const cpnsResearchNote = cpnsCtx?.topicTitle
        ? `\nKONTEKS STRATEGI KONTEN CPNS & ASN:
- Pilar & Sub-bagian: ${cpnsCtx.pillarLabel}${cpnsCtx.subSectionTitle ? ` · ${cpnsCtx.subSectionTitle}` : ''}
- Topik Materi Umum Terpilih: ${cpnsCtx.topicTitle} (topik umum CPNS untuk dieksplorasi menjadi konsep soal singkat, trik cepat, jebakan umum, atau tips persiapan).
- Pendekatan Visual: ${cpnsCtx.visualStyle || 'Ilustrasi kartun 2D, teks layar tegas, dan storytelling edukasi ringan'}
- Standar Akurasi: Verifikasi logika soal TIU, pastikan fakta TWK sesuai UUD 1945/Pancasila/sejarah, jelaskan pertimbangan nilai TKP secara etis (bukan manipulasi), serta bedakan latihan belajar dari pengumuman resmi BKN/PANRB/SSCASN (jangan klaim bocoran soal).\n`
        : '';

      const userPrompt = `Analisa peluang konten pembelajaran yang berpotensi ramai peminat atau viral di media sosial sekarang:
- Fokus Topik / Bidang: ${cleanTopic}
- Target Audiens: ${cleanAudience}
- Platform Utama: ${cleanPlatform}
${englishResearchNote}${curiosityResearchNote}${cpnsResearchNote}${liveTrendContext ? `\nRingkasan Riset Tren Terkini:\n${liveTrendContext}\n` : ''}

Berikan hasil analisa yang ringkas, jelas, dan langsung pakai:
1. title: Judul ringkas laporan analisa tren (maks 120 karakter).
2. socialTrendSummary: Ringkasan kondisi dunia sosmed sekarang — jenis konten belajar apa yang sedang ramai dicari, ditonton, dan disukai audiens (2-3 paragraf singkat padat).
3. trendingTopics: 4-6 poin topik/tema pembelajaran yang sedang naik daun atau banyak peminatnya di sosmed sekarang.
4. viralReasons: 4-6 alasan psikologis & algoritma mengapa konten tersebut berpotensi viral (banyak save, share, komentar).
5. suggestedContents: 5-7 saran konten konkret yang bisa langsung dibuat (sertakan sudut pandang eksekusinya).
6. hookAndTips: 4-5 saran hook 3 detik pertama & cara penyampaian agar penonton betah menonton sampai habis.
7. catchyShortTitles: 6-8 saran judul SINGKAT yang unik, kuat hook-nya, dan memikat penonton (WAJIB 3-7 kata saja, siap pasang di cover TikTok, IG Reels, & YouTube Shorts). Buat bervariasi menggunakan berbagai rumus hook: rasa penasaran/curiosity gap, plot twist/kontraintuitif, mitos vs fakta, tantangan cepat, trik/hack unik, dan POV relatable. Hindari judul kaku seperti buku pelajaran!
8. uploadScheduleSuggestions: 3 rekomendasi jadwal upload layaknya asisten pribadi yang memberi saran & mengingatkan — masing-masing untuk TikTok, Instagram Reels, dan YouTube Shorts (sebutkan hari terbaik, jam prime time WIB untuk audiens siswa/orang tua Indonesia, dan pengingat strategi singkatnya).`;

      const step2Primary = step1PrimaryUnavailable
        ? (TEXT_FALLBACK_CANDIDATES[selectedModel]?.[0] || selectedModel)
        : selectedModel;
      const step2Result = await executeWithGeminiResilience({
        operation: 'analyze-curriculum',
        primaryModel: step2Primary,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[step2Primary],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: 30000,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: userPrompt,
            config: {
              systemInstruction,
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  socialTrendSummary: { type: Type.STRING },
                  trendingTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  viralReasons: { type: Type.ARRAY, items: { type: Type.STRING } },
                  suggestedContents: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hookAndTips: { type: Type.ARRAY, items: { type: Type.STRING } },
                  catchyShortTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
                  uploadScheduleSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'title',
                  'socialTrendSummary',
                  'trendingTopics',
                  'viralReasons',
                  'suggestedContents',
                  'hookAndTips',
                  'catchyShortTitles',
                  'uploadScheduleSuggestions',
                ],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(step2Result.data.text, {});
      const mappedAnalysis = {
        title: String(parsed.title || `Analisa Tren: ${cleanTopic}`).slice(0, 200),
        isVerifiedAgainstDoc: searchSources.length > 0,
        verificationNote:
          searchSources.length > 0
            ? `Analisa diperkaya riset tren web terkini (${searchSources.join(', ')}).`
            : 'Analisa tren sosmed dan potensi viral disusun berdasarkan pola minat konten edukasi terkini.',
        learningOutcomes: String(parsed.socialTrendSummary || '').slice(0, 4000),
        relevantMaterials: Array.isArray(parsed.trendingTopics) ? parsed.trendingTopics.slice(0, 15) : [],
        dailyLifeConnections: Array.isArray(parsed.viralReasons) ? parsed.viralReasons.slice(0, 15) : [],
        videoOpportunities: Array.isArray(parsed.suggestedContents) ? parsed.suggestedContents.slice(0, 15) : [],
        learningObjectives: Array.isArray(parsed.hookAndTips) ? parsed.hookAndTips.slice(0, 15) : [],
        conceptMap: Array.isArray(parsed.catchyShortTitles) ? parsed.catchyShortTitles.slice(0, 20) : [],
        studentDifficulties: Array.isArray(parsed.uploadScheduleSuggestions)
          ? parsed.uploadScheduleSuggestions.slice(0, 15)
          : [],
        crossCurricularLinks: [],
      };

      responder.sendResult({
        analysis: mappedAnalysis,
        modelUsed: step2Result.modelUsed,
        usedFallback: step2Result.usedFallback || step1PrimaryUnavailable,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'analyze-curriculum', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 2. Content Ideas Generation Endpoint
  app.post('/api/ai/generate-ideas', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:generate-ideas`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      analysis,
      customTopic,
      count = 4,
      preferredFormats,
      contentStyles,
      targetPlatform = 'YouTube & Shorts (Utama)',
      hookStyle = 'Semua Variasi (Beragam)',
      englishLibraryContext = null,
      curiosityLibraryContext = null,
      cpnsLibraryContext = null,
      model,
    } = req.body ?? {};
    if (!analysis && !String(customTopic || '').trim()) {
      res.status(400).json({
        error: 'Pilih hasil analisis atau masukkan topik pembelajaran terlebih dahulu.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan generate ide sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menyusun rekomendasi ide konten...');
    const selectedModel = getSafeTextModel(model);

    try {
      const safeCount = Math.min(Math.max(Number(count) || 4, 2), 10);
      const engCtx =
        englishLibraryContext && typeof englishLibraryContext === 'object'
          ? {
              pillarLabel: String((englishLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((englishLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((englishLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 200),
            }
          : null;

      const curiosityCtx =
        curiosityLibraryContext && typeof curiosityLibraryContext === 'object'
          ? {
              pillarLabel: String((curiosityLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((curiosityLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((curiosityLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 240),
              visualStyle: String((curiosityLibraryContext as Record<string, unknown>).visualStyle || '').trim().slice(0, 160),
            }
          : null;

      const cpnsCtx =
        cpnsLibraryContext && typeof cpnsLibraryContext === 'object'
          ? {
              pillarLabel: String((cpnsLibraryContext as Record<string, unknown>).pillarLabel || '').trim().slice(0, 120),
              subSectionTitle: String((cpnsLibraryContext as Record<string, unknown>).subSectionTitle || '').trim().slice(0, 120),
              topicTitle: String((cpnsLibraryContext as Record<string, unknown>).topicTitle || '').trim().slice(0, 240),
              visualStyle: String((cpnsLibraryContext as Record<string, unknown>).visualStyle || '').trim().slice(0, 160),
            }
          : null;

      const allowedFormatsList = [
        'Video edukasi singkat',
        'Storytelling',
        'Fakta menarik',
        'Penjelasan konsep',
        'Tips pembelajaran',
        'Animasi edukatif',
        'Video edukasi berdurasi panjang',
      ];

      const contextText = analysis
        ? `Berdasarkan hasil analisa tren konten pembelajaran berikut:
Judul Analisa: ${analysis.title}
Platform / Fokus: ${analysis.curriculum} · ${analysis.subject}
Topik: ${analysis.topic}
Tren Sosmed Saat Ini: ${analysis.learningOutcomes || ''}
Topik Ramai Peminat: ${(analysis.relevantMaterials || []).join('; ')}
Saran Konten Berpotensi Viral: ${(analysis.videoOpportunities || []).join('; ')}
Alasan Potensi Viral: ${(analysis.dailyLifeConnections || []).join('; ')}`
        : `Berdasarkan topik pembelajaran: ${String(customTopic || '').slice(0, 500)}`;

      const englishIdeaGuidance = engCtx?.topicTitle
        ? `
ATURAN KHUSUS ENGLISH CONTENT LIBRARY (ENGLISH MADE EASY – INDONESIAN KIDS):
- Pilar: ${engCtx.pillarLabel}${engCtx.subSectionTitle ? ` (${engCtx.subSectionTitle})` : ''}
- Satu Topik Utama Spesifik: ${engCtx.topicTitle} (jangan gabungkan topik besar lain)
- Situasi yang Diangkat: Bebas dan bersifat umum sesuai topik "${engCtx.topicTitle}" — pilih situasi keseharian yang paling relatable, segar, dan berpotensi viral tinggi (banyak komentar, save, atau share).
- Target Audiens: Anak Indonesia usia 8–12 tahun (Kelas 3–6 SD, level Beginner–Elementary).
- Gunakan bahasa pengantar Indonesia yang komunikatif dan contoh kalimat/percakapan bahasa Inggris yang akurat secara tata bahasa, dekat dengan keseharian anak Indonesia, serta bukan ceramah buku pelajaran kaku.
- Hindari slang kasar/vulgar/palsu; jika topik informal, jelaskan bahwa ungkapan itu bersifat informal dan kapan tepat dipakai.`
        : curiosityCtx?.topicTitle
        ? `
ATURAN KHUSUS CURIOSITY & FUN FACTS:
- Pilar: ${curiosityCtx.pillarLabel}${curiosityCtx.subSectionTitle ? ` (${curiosityCtx.subSectionTitle})` : ''}
- Topik Materi Umum Terpilih: ${curiosityCtx.topicTitle}
- Kebebasan Eksplorasi Judul & Sudut Pandang: Topik di atas adalah TEMA MATERI UMUM (bukan judul jadi). Eksplorasi berbagai sudut cerita segar, misteri, fakta mengejutkan, perbandingan, atau mitos vs fakta dari topik tersebut untuk menghasilkan judul & ide yang beragam dan memicu rasa penasaran tinggi.
- Pendekatan Visual: ${curiosityCtx.visualStyle || 'Visual edukatif / ilustrasi menarik sesuai format konten pilihan'}
- Jaga akurasi fakta (bedakan fakta ilmiah vs hipotesis/mitos) dan sesuaikan fleksibel dengan format "${targetPlatform}".`
        : cpnsCtx?.topicTitle
        ? `
ATURAN KHUSUS STRATEGI KONTEN CPNS & ASN:
- Pilar: ${cpnsCtx.pillarLabel}${cpnsCtx.subSectionTitle ? ` (${cpnsCtx.subSectionTitle})` : ''}
- Topik Materi Umum Terpilih: ${cpnsCtx.topicTitle}
- Eksplorasi Format Video CPNS: Gunakan variasi dari Format A (Tes Kemampuan 25–40d dengan jeda tebak), Format B (Trik Cepat 25–45d), Format C (Jangan Sampai Terjebak 30–45d), hingga Format D (Persiapan Pejuang 30–50d) atau pembahasan lebih dalam jika memilih video panjang.
- Alur Storytelling: Hook (1–3 detik) -> Curiosity -> Content -> Payoff -> Ending (tanpa sapaan panjang/klise).
- Pendekatan Visual: ${cpnsCtx.visualStyle || 'Ilustrasi kartun 2D ekspresif, papan soal, dan teks layar tegas'}.
- Akurasi CPNS: Verifikasi jawaban soal TIU secara matematis/logis, akurasi konstitusi/sejarah TWK, logika etis nilai TKP (tanpa manipulasi), dan pisahkan latihan persiapan dari aturan resmi BKN/PANRB/SSCASN (dilarang mengklaim bocoran soal).`
        : `
ATURAN SITUASI UMUM & POTENSI VIRAL:
- Angkat situasi umum yang paling dekat dengan kehidupan sehari-hari audiens dan 100% relevan dengan topik yang dipilih, dengan sudut pandang yang berpotensi viral tinggi (relatable, memancing reaksi, save, dan share).`;

      const safePlatform = String(targetPlatform || 'YouTube & Shorts (Utama)').trim().slice(0, 80);
      const safeStyles = Array.isArray(contentStyles)
        ? contentStyles.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10)
        : [];
      const defaultContentStyles = [
        'Kuis & Tebak Cepat (pertanyaan layar + hitung mundur + ajak komentar)',
        'Tutorial / Whiteboard (langkah visual berurutan, dicari di YouTube Search)',
        'Eksperimen / Demo Nyata (pembuktian langsung pakai benda sehari-hari)',
        'Roleplay / Dialog 2 Karakter (sketsa mini POV seru antar tokoh)',
        'Mitos vs Fakta / Komparasi (split-screen Benar vs Salah / Sebelum vs Sesudah)',
        'Listicle / Top 3–5 Poin (ringkas, mudah di-save, ramah pencarian YouTube)',
        'Bedah Kasus / Q&A (menjawab kesalahan atau pertanyaan populer penonton)',
        'Infografis Teks + Musik (minim bicara, fokus teks layar besar & visual jelas)',
        'Lagu / Chant Hafalan (ritme seru yang mudah diingat & sering di-replay)',
        'Narasi Cerita Visual (bercerita pendek — pakai maksimal 1 ide per batch)',
      ];
      const contentStyleInstruction =
        safeStyles.length > 0
          ? `WAJIB prioritaskan dan variasikan BENTUK PENYAJIAN dari pilihan pengguna berikut: ${safeStyles.join(' | ')}. Jangan ubah semuanya menjadi narasi ceramah satu arah!`
          : `JANGAN hanya menawarkan bentuk narasi/monolog voice-over! WAJIB hadirkan variasi BENTUK PENYAJIAN yang BERBEDA antar ide (mayoritas non-narasi/interaktif/visual), pilih merata dari: ${defaultContentStyles.join('; ')}. Maksimal 1 ide boleh berbentuk Narasi Cerita Visual dalam 1 batch.`;

      const formatInstruction =
        Array.isArray(preferredFormats) && preferredFormats.length > 0
          ? `Prioritaskan variasi dari format berikut: ${preferredFormats.join(', ')}.`
          : 'Gunakan variasi format video yang beragam (kombinasikan yang cocok untuk short-form maupun pencarian YouTube).';

      const safeHookStyle = String(hookStyle || 'Semua Variasi (Beragam)').trim().slice(0, 80);
      const hookVarieties = [
        'Open Loop / Penasaran Akhir (janji jawaban mengejutkan di akhir video)',
        'Pattern Interrupt / Kontradiksi (mematahkan anggapan umum di kalimat pertama)',
        'Kesalahan Umum / Peringatan ("Stop lakukan ini..." atau salah paham yang sering terjadi)',
        'Tantangan / Tebak-Tebakan Cepat (ajak penonton menebak & tunggu jawabannya di akhir)',
        'POV / Situasi Relatable (langsung masuk adegan nyata tanpa salam pembuka)',
        'Plot Twist / Fakta Tak Terduga (awal terdengar biasa lalu dibelokkan tiba-tiba)',
        'Trik / Shortcut Cepat (janji cara ringkas yang langsung bikin penasaran)',
        'Cerita Mini / Cliffhanger (langsung mulai di tengah momen seru atau konflik)',
      ];
      const hookFocusInstruction =
        safeHookStyle && safeHookStyle !== 'Semua Variasi (Beragam)'
          ? `Fokuskan gaya hook UTAMA setiap ide pada variasi "${safeHookStyle}" (tetap dengan sudut kalimat berbeda-beda), lalu isi "hookOptions" dengan 3 gaya hook BERBEDA lainnya agar kreator tetap punya opsi bervariasi.`
          : `WAJIB bedakan rumus "hookType" antar ide dalam 1 batch ini (JANGAN ada dua ide yang memakai jenis hook atau pola kalimat pembuka yang sama). Rotasikan secara merata dari daftar: ${hookVarieties.join('; ')}.`;

      const result = await executeWithGeminiResilience({
        operation: 'generate-ideas',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: 32000,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `${contextText}
${englishIdeaGuidance}

Target Platform Utama: ${safePlatform}
Hasilkan ${safeCount} rekomendasi ide konten edukasi yang segar, kreatif, punya retensi penonton tinggi, dicari masyarakat di media sosial (terutama YouTube), dan 100% setia pada topik di atas.
${formatInstruction}
Format video (field "format") WAJIB dipilih tepat dari daftar berikut: ${allowedFormatsList.join(' | ')}.

ATURAN VARIASI BENTUK KONTEN (TIDAK HANYA NARASI):
- ${contentStyleInstruction}
- Pastikan konsep ide, sudut pandang ("angle"), alur ("summary"), dan saran visual ("visualSuggestions") benar-benar dirancang sesuai "contentStyle" tersebut (misal: jika Kuis tulis mekanisme tebakan/pilihan & hitung mundur; jika Roleplay tulis skenario 2 tokoh; jika Tutorial/Whiteboard tulis langkah visual yang dicari di YouTube; jika Infografis Teks + Musik fokus pada teks layar kuat tanpa banyak omongan; jika Demo/Eksperimen tulis properti & aksi pembuktiannya).
- Optimalkan daya tarik pencarian & watch-time untuk "${safePlatform}" (masalah nyata yang sering diketik orang di YouTube, rasa penasaran tinggi, mudah di-save/di-share, atau enak diputar ulang).

ATURAN HOOK & RETENSI (PRIORITAS UTAMA — PENONTON SERING TIDAK MENONTON SAMPAI SELESAI):
- DILARANG keras memakai pembuka klise/basa-basi seperti "Halo teman-teman", "Hai guys", "Selamat datang", "Hari ini kita belajar...", "Pernahkah kamu...", atau "Tahukah kamu...".
- Hook (3 detik pertama) WAJIB langsung menembak inti rasa penasaran, kejutan, masalah nyata, atau tantangan singkat (1–2 kalimat tajam siap ucap/tampil di layar, maksimal ±22 kata) agar penonton berhenti scroll DAN punya alasan menunggu sampai akhir video.
- ${hookFocusInstruction}
- Sertakan field "hookType" (label singkat jenis hook utama, misal: Open Loop, Pattern Interrupt, Kesalahan Umum, Tantangan Cepat, POV Relatable, Plot Twist, Trik Cepat, atau Cliffhanger).
- Sertakan field "hookOptions" berisi TEPAT 3 alternatif pembuka topik untuk ide yang sama dengan GAYA hook yang saling BERBEDA satu sama lain (jangan sekadar mengganti sinonim; ubah cara membuka topiknya).
- Pada "summary", sertakan alur retensi singkat: bagaimana hook dibuka -> titik kejutan/interaksi penjaga retensi di pertengahan (open loop/kuis/plot twist/langkah inti) -> jawaban/payoff memuaskan di akhir video sehingga penonton bertahan sampai selesai.

Untuk setiap ide:
- Pastikan "title", "mainTopic", "contentStyle", "hook", "hookOptions", "angle", "summary", dan "keyMessage" konsisten membahas topik yang diminta di atas (jangan melenceng ke topik lain).
- Buat "title" yang singkat (3-8 kata saja), unik, ramah pencarian YouTube/sosmed, punya hook kuat (memancing rasa penasaran, plot twist, atau solusi nyata) agar penonton mengklik dan berhenti scroll. Jangan pakai judul kaku seperti "Belajar Materi X".
- Sertakan 4 alternatif judul singkat tambahan pada "shortTitleOptions" (masing-masing 3-8 kata) yang 100% masih membahas "mainTopic" dan "summary" ide tersebut, hanya berbeda sudut pandang hook (curiosity gap, mitos vs fakta, POV relatable, atau tips cepat).`,
            config: {
              systemInstruction:
                'Anda adalah Produser Kreatif Konten Edukasi & Ahli Strategi YouTube / Short-Form Video Indonesia. Anda paham format apa yang benar-benar dicari masyarakat di YouTube dan sosmed (kuis interaktif, tutorial whiteboard, eksperimen nyata, roleplay/dialog, mitos vs fakta, listicle, bedah kasus/Q&A, infografis teks+musik, lagu/chant hafalan — bukan sekadar narasi ceramah satu arah). Anda selalu meracik hook 3 detik yang bervariasi, anti-klise, dan alur retensi tinggi. Semua respons wajib dalam Bahasa Indonesia yang komunikatif.',
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  ideas: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: {
                          type: Type.STRING,
                          description: 'Judul singkat unik, ramah pencarian YouTube & punya hook kuat menarik penonton (maksimal 3-7 kata)',
                        },
                        shortTitleOptions: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: '4 pilihan judul singkat alternatif (3-7 kata) dengan variasi hook unik (curiosity gap, twist, tantangan, POV)',
                        },
                        contentStyle: {
                          type: Type.STRING,
                          description: 'Bentuk penyajian spesifik non-narasi/hybrid (contoh: Kuis & Tebak Cepat, Tutorial / Whiteboard, Eksperimen / Demo Nyata, Roleplay / Dialog 2 Karakter, Mitos vs Fakta / Komparasi, Listicle / Top 3–5 Poin, Bedah Kasus / Q&A, Infografis Teks + Musik, Lagu / Chant Hafalan, atau Narasi Cerita Visual)',
                        },
                        mainTopic: { type: Type.STRING },
                        targetAudience: { type: Type.STRING },
                        hookType: {
                          type: Type.STRING,
                          description: 'Jenis rumus hook utama (contoh: Open Loop, Pattern Interrupt, Kesalahan Umum, Tantangan Cepat, POV Relatable, Plot Twist, Trik Cepat, Cliffhanger)',
                        },
                        hook: {
                          type: Type.STRING,
                          description: 'Kalimat pembuka 3 detik pertama yang tajam, bebas salam klise, langsung memicu penasaran & alasan menonton sampai akhir (1-2 kalimat singkat)',
                        },
                        hookOptions: {
                          type: Type.ARRAY,
                          description: 'Tepat 3 variasi alternatif kalimat hook pembuka dengan gaya yang saling berbeda',
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              style: {
                                type: Type.STRING,
                                description: 'Nama gaya hook singkat (misal: POV Relatable, Plot Twist, Tantangan Cepat)',
                              },
                              text: {
                                type: Type.STRING,
                                description: 'Kalimat hook siap ucap/tampil layar 1-2 kalimat tanpa salam basa-basi',
                              },
                            },
                            required: ['style', 'text'],
                          },
                        },
                        angle: { type: Type.STRING, description: 'Sudut pandang & konsep penyajian yang unik (selaras dengan contentStyle)' },
                        summary: {
                          type: Type.STRING,
                          description: 'Ringkasan alur retensi sesuai bentuk konten: hook -> aksi/interaksi/kejutan tengah -> payoff jawaban di akhir',
                        },
                        keyMessage: { type: Type.STRING, description: 'Pesan inti pembelajaran' },
                        format: { type: Type.STRING, enum: allowedFormatsList },
                        estimatedDuration: { type: Type.STRING, description: 'Contoh: 45 detik, 60 detik, atau 5-8 menit (YouTube)' },
                        visualSuggestions: { type: Type.STRING, description: 'Arahan visual konkret sesuai contentStyle (misal properti demo, layout split-screen, papan tulis, teks besar, countdown kuis)' },
                        whyWorthCreating: { type: Type.STRING, description: 'Alasan konten ini dicari di YouTube/sosmed & mengapa efektif menahan penonton sampai selesai' },
                      },
                      required: [
                        'title',
                        'shortTitleOptions',
                        'contentStyle',
                        'mainTopic',
                        'targetAudience',
                        'hookType',
                        'hook',
                        'hookOptions',
                        'angle',
                        'summary',
                        'keyMessage',
                        'format',
                        'estimatedDuration',
                        'visualSuggestions',
                        'whyWorthCreating',
                      ],
                    },
                  },
                },
                required: ['ideas'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<{ ideas?: unknown[] }>(result.data.text, { ideas: [] });
      responder.sendResult({
        ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [],
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'generate-ideas', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 3. Script & Prompt Generation Endpoint
  app.post('/api/ai/generate-script', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const {
      mode,
      title,
      ideaMainTopic,
      ideaFormat,
      ideaHook,
      ideaAngle,
      ideaSummary,
      targetAudience,
      platform,
      duration,
      languageStyle,
      narratorCharacter,
      deliveryStyle,
      keyMessage,
      englishLibraryMode = false,
      englishPillar = '',
      curiosityLibraryMode = false,
      curiosityPillar = '',
      cpnsLibraryMode = false,
      cpnsPillar = '',
      includeVisualDirections = true,
      model,
    } = req.body ?? {};

    const normalizedMode = mode === 'prompt' ? 'prompt' : 'narration';
    const operation = normalizedMode === 'prompt' ? 'generate-script-prompt' : 'generate-script-narration';
    const lockKey = `${uid}:${operation}`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!title || String(title).trim().length === 0) {
      res.status(400).json({
        error: 'Judul konten wajib diisi untuk membuat prompt atau naskah.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan pembuatan prompt/naskah sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat(
      normalizedMode === 'prompt'
        ? 'Menyusun prompt AI sesuai ide...'
        : 'Menulis naskah video sesuai ide Anda...',
    );
    const selectedModel = getSafeTextModel(model);

    try {
      const safeAudience = String(targetAudience || '').trim() || 'Penonton Indonesia sesuai topik';
      const isEnglishMode = Boolean(englishLibraryMode);
      const isCuriosityMode = Boolean(curiosityLibraryMode);
      const isCpnsMode = Boolean(cpnsLibraryMode);
      const wantsVisuals = includeVisualDirections !== false;
      const safeEnglishPillar = String(englishPillar || '').trim();
      const safeCuriosityPillar = String(curiosityPillar || '').trim();
      const safeCpnsPillar = String(cpnsPillar || '').trim();
      const hasIdeaContext = Boolean(
        String(ideaHook || '').trim() ||
          String(ideaAngle || '').trim() ||
          String(ideaSummary || '').trim() ||
          String(ideaMainTopic || '').trim(),
      );

      const parseDurationTarget = (raw: unknown) => {
        const text = String(raw || '1 menit').trim().toLowerCase().replace(',', '.');
        let seconds = 60;
        const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:-|s\.?d\.?|sampai|hingga|to)\s*(\d+(?:\.\d+)?)\s*(jam|menit|mnt|min|detik|dtk|sec)/i);
        const singleMatch = text.match(/(\d+(?:\.\d+)?)\s*(jam|menit|mnt|min|detik|dtk|sec)/i);

        const unitToSec = (unit: string) => {
          if (/^jam/i.test(unit)) return 3600;
          if (/^(menit|mnt|min)/i.test(unit)) return 60;
          return 1;
        };

        if (rangeMatch) {
          const avg = (Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2;
          seconds = avg * unitToSec(rangeMatch[3]);
        } else if (singleMatch) {
          seconds = Number(singleMatch[1]) * unitToSec(singleMatch[2]);
        } else {
          const bareNum = text.match(/(\d+(?:\.\d+)?)/);
          if (bareNum) {
            const n = Number(bareNum[1]);
            seconds = n <= 15 ? n * 60 : n;
          }
        }

        const targetSeconds = Math.max(15, Math.min(1800, Math.round(seconds || 60)));
        const wpm = 130; // Kecepatan bicara natural Bahasa Indonesia yang jelas untuk TTS / voice-over
        const targetWords = Math.max(30, Math.round((targetSeconds / 60) * wpm));
        const minWords = Math.max(25, Math.round(targetWords * 0.9));
        const maxWords = Math.round(targetWords * 1.12);
        const label = String(raw || '1 menit').trim() || '1 menit';

        let structureBudget: string;
        if (targetSeconds <= 45) {
          structureBudget = `Bagi menjadi 2–3 paragraf sangat singkat: Hook tajam (~15 kata) → Inti & contoh kilat (~${Math.max(10, targetWords - 28)} kata) → Penutup singkat (~13 kata).`;
        } else if (targetSeconds <= 120) {
          structureBudget = `Bagi menjadi 3–5 paragraf padat: Hook 3 detik (~20 kata) → Konteks/masalah & penjelasan inti (~${Math.round(targetWords * 0.45)} kata) → Contoh nyata/tebakan singkat (~${Math.round(targetWords * 0.25)} kata) → Payoff & penutup (~${Math.round(targetWords * 0.15)} kata).`;
        } else if (targetSeconds <= 240) {
          structureBudget = `Bagi menjadi 5–7 paragraf narasi utuh: Hook (~30 kata) → Pengantar situasi nyata (~${Math.round(targetWords * 0.12)} kata) → 2–3 poin pembahasan lengkap dengan contoh & analogi (~${Math.round(targetWords * 0.56)} kata) → Penjaga retensi/kuis singkat (~${Math.round(targetWords * 0.12)} kata) → Rangkuman, payoff & penutup (~${Math.round(targetWords * 0.12)} kata).`;
        } else if (targetSeconds <= 480) {
          structureBudget = `Bagi menjadi 8–11 paragraf narasi utuh dan mendalam (JANGAN diringkas!):
     * Pembukaan/Hook & janji nilai video (~${Math.round(targetWords * 0.08)} kata)
     * Situasi nyata & kenapa topik ini penting (~${Math.round(targetWords * 0.12)} kata)
     * Pembahasan Bagian 1 + contoh konkret langkah demi langkah (~${Math.round(targetWords * 0.20)} kata)
     * Pembahasan Bagian 2 + analogi/cerita relatable (~${Math.round(targetWords * 0.20)} kata)
     * Penjaga retensi tengah (kuis/tebakan/plot twist/kesalahan umum) (~${Math.round(targetWords * 0.10)} kata)
     * Pembahasan Bagian 3 / trik praktis yang bisa langsung dicoba (~${Math.round(targetWords * 0.18)} kata)
     * Rangkuman, payoff jawaban hook & penutup hangat (~${Math.round(targetWords * 0.12)} kata)`;
        } else {
          structureBudget = `Bagi menjadi 12–18 paragraf narasi panjang dan mendalam per babak (JANGAN diringkas!):
     * Pembukaan/Hook & peta isi video (~${Math.round(targetWords * 0.07)} kata)
     * Konteks & kesalahan umum yang sering terjadi (~${Math.round(targetWords * 0.11)} kata)
     * 3–4 Babak Materi Utama lengkap dengan contoh nyata, simulasi/dialog singkat, dan latihan/kuis kecil di tiap babak (~${Math.round(targetWords * 0.62)} kata)
     * Studi kasus / tips praktis harian (~${Math.round(targetWords * 0.11)} kata)
     * Rangkuman lengkap, payoff akhir & penutup positif (~${Math.round(targetWords * 0.09)} kata)`;
        }

        const attemptTimeoutMs = targetSeconds >= 420 ? 75000 : targetSeconds >= 210 ? 55000 : 35000;
        const maxOutputTokens = targetSeconds >= 420 ? 16384 : targetSeconds >= 210 ? 12288 : 8192;

        return {
          label,
          targetSeconds,
          targetWords,
          minWords,
          maxWords,
          wpm,
          structureBudget,
          attemptTimeoutMs,
          maxOutputTokens,
        };
      };

      const countWords = (str: string) =>
        str.trim() ? str.trim().split(/\s+/).filter(Boolean).length : 0;

      const durationTarget = parseDurationTarget(duration);

      const durationRule = `ATURAN PANJANG & DURASI NASKAH (WAJIB DIPENUHI — BUKAN PERKIRAAN KASAR):
- Target durasi dipilih pengguna: "${durationTarget.label}" (≈ ${durationTarget.targetSeconds} detik).
- Dengan kecepatan bicara natural Bahasa Indonesia yang jelas (±${durationTarget.wpm} kata/menit), isi "narrationText" WAJIB memiliki panjang antara ${durationTarget.minWords} hingga ${durationTarget.maxWords} KATA (target ideal: ~${durationTarget.targetWords} kata).
- DILARANG menghentikan naskah lebih cepat dari ${durationTarget.minWords} kata atau hanya menulis ringkasan pendek! Kembangkan pembahasan dengan contoh konkret, analogi dekat kehidupan nyata, pertanyaan interaktif, atau langkah praktis yang bermutu (bukan kalimat berulang/basa-basi kosong).
- Panduan pembagian porsi narasi:
  ${durationTarget.structureBudget}`;

      const specSummary = `Judul Konten: ${title}
Topik Utama: ${ideaMainTopic || title}
${isEnglishMode && safeEnglishPillar ? `Pilar Library English Made Easy: ${safeEnglishPillar}\n` : ''}Format / Gaya Konten: ${ideaFormat || 'Video edukasi singkat'}
Hook Pembuka Wajib: ${ideaHook || '-'}
Sudut Pandang (Angle) Wajib: ${ideaAngle || '-'}
Ringkasan Alur Ide: ${ideaSummary || '-'}
Pesan Utama: ${keyMessage || '-'}
Target Penonton: ${safeAudience}
Platform: ${platform || 'YouTube Shorts / Reels / TikTok'}
Target Durasi: ${durationTarget.label} (WAJIB ${durationTarget.minWords}–${durationTarget.maxWords} kata, ideal ~${durationTarget.targetWords} kata)
Gaya Bahasa: ${languageStyle || 'Ramah, komunikatif, dan mudah dipahami'}
Karakter Narator: ${narratorCharacter || 'Pendidik yang hangat dan komunikatif'}
Gaya Penyampaian: ${deliveryStyle || 'Bercerita interaktif'}`;

      const ideaAdherenceRule = hasIdeaContext
        ? `ATURAN KESETIAAN IDE (MUTLAK):
- Naskah/prompt WAJIB mengikuti 100% Judul Konten, Topik Utama, Hook Pembuka Wajib, Sudut Pandang (Angle) Wajib, Ringkasan Alur Ide, dan Pesan Utama di atas.
- JANGAN keluar topik, JANGAN mengganti premis utama, dan JANGAN mengarang konsep baru di luar Ringkasan Alur Ide yang dipilih.
- Bagian pembuka (3 detik pertama) WAJIB langsung mengadaptasi Hook Pembuka Wajib dan Sudut Pandang (Angle) di atas.
- Gunakan contoh dan bahasa yang tepat untuk Target Penonton "${safeAudience}", jangan memaksakan audiens lain.`
        : `ATURAN FOKUS TOPIK:
- Fokus penuh pada Judul Konten, Pesan Utama, dan Target Penonton "${safeAudience}". Jangan melebar ke topik lain di luar judul.`;

      const englishLibraryRules = isEnglishMode
        ? `
ATURAN KHUSUS ENGLISH MADE EASY – INDONESIAN KIDS (WAJIB DIPATUHI):
- Fokus HANYA pada satu topik utama di atas (${ideaMainTopic || title}). Jangan menggabungkan beberapa topik besar dalam satu naskah.
- Target audiens: anak Indonesia usia 8–12 tahun (kelas 3–6 SD), level Beginner hingga Elementary.
- Posisi konten: praktis, sederhana, komunikatif, dan menyenangkan — BUKAN ceramah atau penjelasan buku pelajaran yang kaku.
- Bahasa lisan bilingual Indonesia–Inggris yang natural: Bahasa Indonesia dipakai untuk menjelaskan arti dan konteks dengan kalimat pendek yang ramah anak; setiap ungkapan/kalimat bahasa Inggris WAJIB disertai arti bahasa Indonesia yang alami (hindari terjemahan harfiah yang kaku).
- Standar akurasi & keamanan:
  * Semua kalimat bahasa Inggris WAJIB benar secara tata bahasa (grammar) dan alami digunakan penutur asli.
  * Jangan menyederhanakan materi hingga menyampaikan aturan grammar yang salah.
  * Jangan membuat slang atau singkatan palsu, jangan mengklaim sesuatu sedang tren tanpa bukti, dan jangan memakai slang kasar/vulgar/tidak sesuai usia.
  * Jika membahas bahasa informal/slang (Pilar 4), jelaskan secara eksplisit bahwa ungkapan itu bersifat informal dan kapan tepat digunakan.
  * Gunakan nama tokoh dan situasi nyata yang dekat dengan keseharian anak Indonesia (misalnya di rumah, kantin sekolah, main bersama teman).
- Alur pengembangan narasi:
  1. Pembukaan menarik yang langsung memperkenalkan situasi sehari-hari atau pertanyaan pemantik (hindari basa-basi panjang).
  2. Penjelasan materi bertahap dengan kalimat pendek dan mudah diucapkan.
  3. Contoh kalimat bahasa Inggris lengkap dengan arti bahasa Indonesia + contoh percakapan singkat yang sesuai.
  4. Ajak penonton mencoba mengucapkan/menjawab + 1 latihan atau kuis singkat interaktif.
  5. Rangkuman singkat dan penutup positif yang menyemangati anak.
- ${
  wantsVisuals
    ? 'Jika menyertakan arahan visual, pisahkan sepenuhnya ke field visualDirections — jangan pernah mencampurnya ke dalam teks narasi lisan.'
    : 'JANGAN menyertakan arahan visual, prompt gambar, atau arahan editing apa pun karena pengguna tidak memintanya — fokus 100% pada teks narasi voice-over murni.'
}`
        : isCuriosityMode
        ? `
ATURAN KHUSUS CURIOSITY & FUN FACTS:
- Pilar Konten: ${safeCuriosityPillar || 'Pengetahuan Menarik & Fakta Unik'}.
- Terapkan alur storytelling yang memicu rasa penasaran: Hook Pembuka -> Bangun Rasa Penasaran -> Penjelasan Inti Akurat -> Payoff & Kesimpulan, dengan kedalaman materi yang menyesuaikan target durasi (${durationTarget.label}) dan platform ("${platform || 'Semua Platform'}").
- Akurasi fakta mutlak dijaga: bedakan fakta ilmiah, teori/hipotesis, dan mitos; jangan menyederhanakan penjelasan sampai mengubah makna ilmiahnya.
- Uraikan arahan visual yang mendukung penyampaian konsep (ilustrasi, karakter ekspresif, diagram metafora, demo, atau teks layar) di field "visualDirections", dan jaga "narrationText" murni kalimat lisan natural.`
        : isCpnsMode
        ? `
ATURAN KHUSUS STRATEGI KONTEN CPNS & ASN:
- Pilar Konten: ${safeCpnsPillar || 'Persiapan Seleksi CPNS (TIU / TWK / TKP / Trik / ASN)'}.
- Terapkan alur storytelling: Hook (1–3 detik, tanpa salam panjang) -> Curiosity -> Content -> Payoff -> Ending (jangan memaksakan CTA di akhir jika tidak natural).
- Kedalaman materi & panjang naskah menyesuaikan durasi pilihan (${durationTarget.label}) dan format konten (${ideaFormat || 'Shorts / Edukasi CPNS'}).
- Akurasi CPNS mutlak dijaga:
  * Soal & hitungan TIU wajib benar logika & angkanya.
  * Konsep TWK wajib sesuai UUD 1945, Pancasila, NKRI, dan sejarah resmi.
  * Studi kasus TKP jelaskan alasan profesionalisme/pelayanan/integritas di balik poin terbaik tanpa mengajarkan manipulasi jawaban.
  * Informasi ASN/seleksi wajib membedakan latihan persiapan dari aturan resmi BKN/PANRB/SSCASN (dilarang mengklaim bocoran soal).
- Pisahkan arahan adegan kartun 2D & teks layar ke "visualDirections", jaga "narrationText" murni kalimat lisan siap voice-over.`
        : '';

      if (normalizedMode === 'prompt') {
        const result = await executeWithGeminiResilience({
          operation: 'generate-script-prompt',
          primaryModel: selectedModel,
          fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
          allowedModels: ALLOWED_TEXT_MODELS,
          client: ai,
        fast503Fallback: true,
          attemptTimeoutMs: durationTarget.attemptTimeoutMs,
          signal: responder.signal,
          onProgress: (ev) => responder.sendProgress(ev),
          runFn: async (activeModel, signal) =>
            ai.models.generateContent({
              model: activeModel,
              contents: `Buatkan satu prompt profesional dalam Bahasa Indonesia yang siap disalin dan digunakan untuk menghasilkan naskah narasi video yang utuh dan tepat sasaran berdasarkan spesifikasi berikut:
${specSummary}

${ideaAdherenceRule}
${durationRule}
${englishLibraryRules}

Prompt harus memuat peran AI, konteks audiens ("${safeAudience}"), kewajiban mempertahankan Topik Utama, Hook, Angle, dan Ringkasan Alur Ide di atas, TARGET PANJANG KATA EKSPLISIT (${durationTarget.minWords}–${durationTarget.maxWords} kata, ideal ~${durationTarget.targetWords} kata untuk durasi ${durationTarget.label}) beserta panduan pembagian segmennya, struktur alur narasi yang jelas (pembukaan langsung ke situasi/hook, pembahasan bertahap dengan contoh konkret, ajakan interaksi/kuis bila relevan, kesimpulan dan penutup positif), aturan menulis kalimat narasi utuh yang natural diucapkan untuk voice-over (bukan poin-poin), serta ${
                isEnglishMode && !wantsVisuals
                  ? 'larangan menyertakan arahan visual, prompt gambar, atau arahan editing apa pun.'
                  : 'pemisahan tegas antara teks narasi TTS dan arahan visual.'
              }`,
              config: {
                systemInstruction:
                  'Anda adalah Prompt Engineer profesional untuk produksi naskah video edukasi Indonesia. Pastikan prompt mengunci topik, target jumlah kata/durasi bicara secara presisi, keakuratan materi, dan audiens tanpa melenceng.',
                thinkingConfig: getFastThinkingConfig(activeModel),
                abortSignal: signal,
                maxOutputTokens: durationTarget.maxOutputTokens,
              },
            }),
        });

        responder.sendResult({
          generatedPrompt: (result.data.text ?? '').trim(),
          modelUsed: result.modelUsed,
          usedFallback: result.usedFallback,
        });
        return;
      }

      // mode === 'narration'
      const result = await executeWithGeminiResilience({
        operation: 'generate-script-narration',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: durationTarget.attemptTimeoutMs,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Tuliskan naskah narasi video yang LENGKAP, tepat durasi, dan 100% setia pada topik/ide berikut:
${specSummary}

${ideaAdherenceRule}
${durationRule}
${englishLibraryRules}

ATURAN PENULISAN NASKAH (SANGAT PENTING — ADAPTIF SESUAI BENTUK KONTEN & ANTI DROP-OFF):
1. Adaptasikan struktur naskah sesuai bentuk konten yang tertera pada Sudut Pandang/Format (JANGAN selalu dibuat seperti ceramah/narasi monolog satu arah!):
   - Jika Kuis / Tebak Cepat: tulis pertanyaan tajam → jeda tantangan singkat → pembahasan & pengungkapan jawaban di akhir.
   - Jika Roleplay / Dialog 2 Karakter: tulis percakapan natural bergantian antar tokoh (gunakan intonasi berbeda yang enak diucapkan, tanpa tanda kurung siku arahan panggung di dalam narrationText; letakkan nama/adegan di visualDirections).
   - Jika Tutorial / Whiteboard / Listicle: susun langkah/poin berurutan yang ringkas, jelas, dan mudah diikuti.
   - Jika Mitos vs Fakta / Komparasi: kontras tegas antara anggapan salah vs fakta benarnya.
   - Jika Eksperimen / Demo Nyata: ajak penonton mengamati apa yang terjadi sebelum & sesudah percobaan.
   - Jika Lagu / Chant Hafalan: susun bait berirama yang pendek, ceria, dan mudah diulang.
   - Jika Infografis Teks + Musik: buat kalimat lisan super singkat & padat yang melengkapi teks layar di visualDirections.
2. Alur retensi membuat penonton bertahan sampai akhir:
   - Detik 0–3 (Pembukaan): LANGSUNG masuk ke Hook Pembuka Wajib tanpa salam klise ("Halo teman-teman", "Hari ini kita belajar..."). Bangun rasa penasaran atau konflik sejak kalimat pertama!
   - Penjelasan bertahap yang jelas, mendalam sesuai target durasi ${durationTarget.label}, & mudah dipahami "${safeAudience}" (hindari kalimat bertele-tele kosong)
   - Pertengahan (Penjaga Retensi): sisipkan transisi penasaran / fakta mengejutkan / pertanyaan tebakan singkat ("Tunggu dulu, bagian ini yang paling sering bikin ketipu..." atau kuis cepat) agar penonton tidak kabur di tengah video
   - Contoh nyata & percakapan singkat yang relevan (plus terjemahan bahasa Indonesia bila mode bilingual)
   - Akhir (Payoff & Penutup): jawab tuntas rasa penasaran/tantangan yang dibuka di awal video, lalu tutup singkat & positif yang natural untuk "${platform || 'media sosial'}"
3. Field "narrationText" HARUS berisi kalimat utuh yang natural saat diucapkan oleh voice over / TTS, BUKAN poin-poin bullet mentah. Panjangnya WAJIB ${durationTarget.minWords}–${durationTarget.maxWords} kata!
4. JANGAN masukkan label seperti "[Hook]:", "(Visual: ...)", instruksi kamera, nama pembicara dalam kurung siku, atau efek suara ke dalam "narrationText". Teks dalam "narrationText" harus 100% murni kalimat yang dibacakan!
5. ${
              wantsVisuals
                ? 'Seluruh arahan visual, ilustrasi, teks layar, urutan adegan/langkah, dan transisi video dipisahkan ke dalam field "visualDirections" yang disusun berurutan per segmen (mengikuti total durasi video).'
                : 'JANGAN buat arahan visual, prompt gambar, atau arahan editing sama sekali. Isi field "visualDirections" dengan string kosong "".'
            }`,
            config: {
              systemInstruction: isEnglishMode
                ? `Anda adalah Penulis Naskah Edukasi Bilingual Indonesia–Inggris untuk anak SD Indonesia (English Made Easy). Pastikan seluruh kalimat bahasa Inggris 100% akurat secara grammar, alami, ramah anak usia 8–12 tahun, tanpa bahasa kaku buku teks, panjang narrationText WAJIB sesuai target ${durationTarget.minWords}–${durationTarget.maxWords} kata (${durationTarget.label}), dan 100% siap dibacakan voice-over.`
                : `Anda adalah Penulis Naskah Video profesional Indonesia. Anda WAJIB setia pada ide, hook, angle, ringkasan, target penonton, dan TARGET DURASI/JUMLAH KATA (${durationTarget.minWords}–${durationTarget.maxWords} kata untuk ${durationTarget.label}) yang diberikan—jangan menulis naskah terlalu pendek! Pisahkan mutlak teks lisan TTS dari arahan visual.`,
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: durationTarget.maxOutputTokens,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  narrationText: {
                    type: Type.STRING,
                    description:
                      `Teks narasi utuh murni siap dibacakan oleh Text-to-Speech sepanjang ${durationTarget.minWords}–${durationTarget.maxWords} kata (target ~${durationTarget.targetWords} kata untuk durasi ${durationTarget.label}), tanpa instruksi visual, prompt gambar, atau tag panggung.`,
                  },
                  visualDirections: {
                    type: Type.STRING,
                    description: wantsVisuals
                      ? 'Panduan visual, ilustrasi, B-roll, dan teks layar terpisah yang selaras dengan alur narasi.'
                      : 'Biarkan kosong "" karena arahan visual tidak diminta.',
                  },
                },
                required: ['narrationText', 'visualDirections'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      let cleanNarration = cleanNarrationForSpeech(String(parsed.narrationText ?? ''));
      let finalVisuals = wantsVisuals ? String(parsed.visualDirections ?? '').trim() : '';
      let actualWords = countWords(cleanNarration);

      // Automatic expansion pass when a medium/long script (>= 90s) comes back noticeably short
      if (
        durationTarget.targetSeconds >= 90 &&
        actualWords > 0 &&
        actualWords < Math.round(durationTarget.minWords * 0.85) &&
        !responder.signal.aborted
      ) {
        responder.sendProgress({
          type: 'status',
          message: `Memperpanjang naskah agar pas ${durationTarget.label} (dari ${actualWords} ke ~${durationTarget.targetWords} kata)...`,
          attempt: 1,
          maxRetries: 1,
          model: result.modelUsed,
        });
        try {
          const expanded = await executeWithGeminiResilience({
            operation: 'generate-script-expand',
            primaryModel: result.modelUsed,
            fallbackModel: TEXT_FALLBACK_CANDIDATES[result.modelUsed],
            allowedModels: ALLOWED_TEXT_MODELS,
            client: ai,
            fast503Fallback: true,
            attemptTimeoutMs: durationTarget.attemptTimeoutMs,
            signal: responder.signal,
            runFn: async (activeModel, signal) =>
              ai.models.generateContent({
                model: activeModel,
                contents: `Naskah narasi berikut masih terlalu pendek (${actualWords} kata), padahal pengguna memilih target durasi "${durationTarget.label}" yang membutuhkan ${durationTarget.minWords}–${durationTarget.maxWords} kata (ideal ~${durationTarget.targetWords} kata pada kecepatan bicara ~${durationTarget.wpm} kata/menit).

DRAF SAAT INI (${actualWords} kata):
${cleanNarration}

KONTEKS TOPIK & AUDIENS:
${specSummary}

TUGAS PERLUASAN (WAJIB):
- Tulis ulang dan PERDALAM naskah tersebut agar mencapai **${durationTarget.minWords}–${durationTarget.maxWords} kata** (ideal ~${durationTarget.targetWords} kata).
- Tambahkan minimal ${Math.max(80, durationTarget.targetWords - actualWords)} kata bermutu berupa: penjelasan lebih rinci langkah demi langkah, 1–2 contoh nyata baru yang dekat dengan kehidupan "${safeAudience}", analogi/cerita pendek yang mudah dibayangkan, dan mini-tantangan/pertanyaan interaktif di pertengahan.
- DILARANG mengulang-ulang kalimat yang sama atau menambah basa-basi kosong!
- Pertahankan Hook Pembuka di awal dan kesetiaan 100% pada topik yang sama.
- Field "narrationText" harus 100% murni kalimat siap dibacakan voice-over/TTS (tanpa tag [Hook], tanda kurung arahan visual, atau bullet points).
- ${
                  wantsVisuals
                    ? 'Lengkapi juga "visualDirections" agar mencakup seluruh segmen yang sudah diperpanjang.'
                    : 'Isi "visualDirections" dengan string kosong "".'
                }`,
                config: {
                  systemInstruction:
                    'Anda adalah Editor Naskah Video Indonesia ahli pacing & durasi. Perluas draf narasi hingga mencapai rentang jumlah kata yang diminta secara alami, kaya contoh nyata, bebas pengulangan kosong, dan murni siap dibacakan TTS.',
                  thinkingConfig: getFastThinkingConfig(activeModel),
                  abortSignal: signal,
                  maxOutputTokens: durationTarget.maxOutputTokens,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      narrationText: { type: Type.STRING },
                      visualDirections: { type: Type.STRING },
                    },
                    required: ['narrationText', 'visualDirections'],
                  },
                },
              }),
          });
          const expandedParsed = safeParseAiJson<Record<string, unknown>>(expanded.data.text, {});
          const expandedNarration = cleanNarrationForSpeech(String(expandedParsed.narrationText ?? ''));
          const expandedWords = countWords(expandedNarration);
          if (expandedWords > actualWords) {
            cleanNarration = expandedNarration;
            actualWords = expandedWords;
            if (wantsVisuals) {
              const expandedVisuals = String(expandedParsed.visualDirections ?? '').trim();
              if (expandedVisuals) finalVisuals = expandedVisuals;
            }
          }
        } catch {
          // Keep the valid initial draft if the optional expansion pass fails or times out
        }
      }

      const estimatedDurationSec = Math.round((actualWords / durationTarget.wpm) * 60);
      responder.sendResult({
        narrationText: cleanNarration,
        visualDirections: finalVisuals,
        wordCount: actualWords,
        estimatedDurationSec,
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, operation, selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 4. Gemini Text-to-Speech Generation Endpoint
  app.post('/api/ai/generate-speech', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:generate-speech`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      text,
      model,
      voiceName = 'Kore',
      language = 'Bahasa Indonesia',
      speakingStyle = 'Ramah, jelas, dan edukatif',
      intonation = 'Ekspresif dan bersahabat',
      speakingRate = 'Normal',
      emotion = 'Hangat dan antusias',
    } = req.body ?? {};

    if (typeof text !== 'string' || text.trim().length === 0) {
      res.status(400).json({
        error: 'Teks narasi untuk diubah menjadi suara tidak boleh kosong.',
        retryable: false,
      });
      return;
    }

    const safeText = cleanNarrationForSpeech(text);
    if (!safeText) {
      res.status(400).json({
        error: 'Teks narasi tidak menyisakan kalimat lisan setelah pembersihan arahan visual.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Proses pembuatan suara sebelumnya masih berjalan. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menghasilkan suara AI...');
    const safeModel = getSafeTtsModel(model);

    try {
      const safeVoice = typeof voiceName === 'string' && ALLOWED_VOICES.has(voiceName) ? voiceName : 'Kore';

      const styleInstruction = [
        `Bahasa: ${String(language).slice(0, 40)}`,
        `Gaya bicara: ${String(speakingStyle).slice(0, 80)}`,
        `Intonasi: ${String(intonation).slice(0, 60)}`,
        `Kecepatan penyampaian: ${String(speakingRate).slice(0, 30)}`,
        `Emosi narasi: ${String(emotion).slice(0, 60)}`,
      ].join('. ');

      const chunks = splitTextForTts(safeText, 1400);
      const wavBuffers: Buffer[] = [];
      let currentPrimaryModel = safeModel;
      let usedFallbackOverall = false;

      // Proses per segmen dengan ketahanan individual agar segmen yang sudah selesai tidak diulang
      for (let i = 0; i < chunks.length; i++) {
        const chunkText = chunks[i];
        const chunkResult = await executeWithGeminiResilience({
          operation: 'generate-speech',
          primaryModel: currentPrimaryModel,
          fallbackModel: TTS_FALLBACK_MAP[currentPrimaryModel],
          allowedModels: ALLOWED_TTS_MODELS,
          client: ttsAi,
          fast503Fallback: true,
          attemptTimeoutMs: 35000,
          signal: responder.signal,
          onProgress: (ev) => responder.sendProgress(ev),
          runFn: async (activeModel, signal) => {
            const ttsResponse = await ttsAi.models.generateContent({
              model: activeModel,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: chunkText,
                      speechMetadata: {
                        style: styleInstruction,
                      },
                    } as unknown as { text: string },
                  ],
                },
              ],
              config: {
                abortSignal: signal,
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: safeVoice,
                    },
                  },
                },
              },
            });

            const base64Part = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!base64Part) {
              throw new Error('Gemini TTS tidak mengembalikan data audio pada salah satu segmen.');
            }
            return Buffer.from(base64Part, 'base64');
          },
        });

        wavBuffers.push(chunkResult.data);
        if (chunkResult.usedFallback) {
          usedFallbackOverall = true;
          currentPrimaryModel = chunkResult.modelUsed;
        }
      }

      const finalWav = concatenateWavBuffers(wavBuffers);
      const durationSec = estimateWavDurationSeconds(finalWav);

      responder.sendResult({
        audioBase64: finalWav.toString('base64'),
        mimeType: 'audio/wav',
        durationSec,
        sizeBytes: finalWav.length,
        modelUsed: currentPrimaryModel,
        usedFallback: usedFallbackOverall,
        voiceUsed: safeVoice,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'generate-speech', safeModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 5. Catchy Short Title Suggestions Endpoint
  app.post('/api/ai/short-titles', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:short-titles`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      topic = '',
      currentTitle = '',
      keyMessage = '',
      hook = '',
      angle = '',
      summary = '',
      targetAudience = '',
      platform = 'TikTok, IG Reels, & YouTube Shorts',
      hookStyle = 'Semua Variasi Hook',
      englishLibraryMode = false,
      englishPillar = '',
      model,
    } = req.body ?? {};
    const safeTopic = String(topic || '').trim().slice(0, 400);
    const safeCurrentTitle = String(currentTitle || '').trim().slice(0, 300);
    const safeKeyMessage = String(keyMessage || '').trim().slice(0, 500);
    const safeHook = String(hook || '').trim().slice(0, 300);
    const safeAngle = String(angle || '').trim().slice(0, 300);
    const safeSummary = String(summary || '').trim().slice(0, 600);
    const safeAudience = String(targetAudience || '').trim().slice(0, 200);
    const isEnglishMode = Boolean(englishLibraryMode);
    const safeEnglishPillar = String(englishPillar || '').trim().slice(0, 120);

    if (!safeTopic && !safeCurrentTitle && !safeKeyMessage && !safeSummary) {
      res.status(400).json({
        error: 'Isi topik atau judul awal terlebih dahulu untuk meminta saran judul singkat.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan saran judul sebelumnya masih diproses. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const contextLines = [
      safeTopic ? `Topik Utama: "${safeTopic}"` : '',
      isEnglishMode && safeEnglishPillar ? `Pilar English Made Easy: "${safeEnglishPillar}"` : '',
      safeCurrentTitle ? `Judul Saat Ini: "${safeCurrentTitle}"` : '',
      safeKeyMessage ? `Pesan Utama / Inti Isi: "${safeKeyMessage}"` : '',
      safeHook ? `Hook Pembuka: "${safeHook}"` : '',
      safeAngle ? `Sudut Pandang: "${safeAngle}"` : '',
      safeSummary ? `Ringkasan Alur Video: "${safeSummary}"` : '',
      safeAudience ? `Target Penonton: "${safeAudience}"` : '',
      `Platform: ${String(platform).slice(0, 100)}`,
      `Preferensi Gaya Hook: ${String(hookStyle).slice(0, 80)}`,
    ]
      .filter(Boolean)
      .join('\n');

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Meracik referensi judul menarik...');
    const selectedModel = getSafeTextModel(model);

    try {
      const result = await executeWithGeminiResilience({
        operation: 'short-titles',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: 25000,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Konteks Video yang Sedang Dibuat:
${contextLines}

Racik 6 saran judul SINGKAT yang unik, memancing rasa ingin tahu, punya hook kuat (scroll-stopper), dan TETAP 100% RELEVAN dengan topik dan konteks video di atas.

ATURAN KETAT KESESUAIAN TOPIK (WAJIB):
- Setiap saran judul WAJIB membahas topik yang sama persis dengan Topik Utama, Judul Saat Ini, Pesan Utama, dan Ringkasan Alur Video di atas.
- DILARANG keluar topik, DILARANG mengarang subjek/materi lain, dan DILARANG membuat clickbait umum yang mengaburkan apa isi videonya.
- Penonton harus bisa langsung menangkap kaitan judul dengan topik video tersebut dalam 1 detik.
- Jika Preferensi Gaya Hook bukan "Semua Variasi Hook", prioritaskan gaya hook yang dipilih tersebut sambil tetap menjaga akurasi topik.

Teknik variasi hook yang bisa dipakai (seluruhnya wajib terikat pada topik di atas):
1. Curiosity Gap / Misteri (memicu ingin tahu jawaban dari topik di atas)
2. Plot Twist / Kontra-Intuitif (meluruskan anggapan keliru tentang topik di atas)
3. Tips / Cara Cepat (manfaat praktis langsung dari topik di atas)
4. Mitos vs Fakta / Fakta Menarik seputar topik di atas
5. POV / Situasi Sehari-hari yang berkaitan langsung dengan topik di atas
6. Tantangan / Pertanyaan Pemantik yang relevan dengan topik di atas

Aturan bentuk judul:
- Singkat dan padat: 3 hingga 8 kata per judul agar nyaman dibaca cepat di thumbnail/cover video.
- Hindari judul terlalu kaku seperti daftar isi buku teks ("Pembelajaran Tentang...", "Mengenal Materi..."), namun jangan mengorbankan kejelasan topik.${
              isEnglishMode
                ? '\n- KHUSUS MODE ENGLISH MADE EASY: Judul wajib tetap fokus 100% pada materi/ungkapan bahasa Inggris di atas untuk anak Indonesia usia 8–12 tahun (kelas 3–6 SD), memadukan hook bahasa Indonesia yang seru dengan ungkapan bahasa Inggris yang akurat.'
                : ''
            }`,
            config: {
              systemInstruction:
                'Anda adalah Creative Director & Copywriter Konten Video Indonesia yang sangat disiplin menjaga akurasi topik. Tugas Anda adalah membuat variasi judul singkat 3-8 kata yang menarik perhatian TANPA pernah keluar dari topik asli yang diberikan pengguna.',
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: 4096,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  titles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING, description: 'Judul singkat 3-8 kata yang kuat, unik, dan 100% sesuai topik' },
                        hookType: {
                          type: Type.STRING,
                          description: 'Jenis hook singkat, misal: Curiosity Gap, Plot Twist, Tips Cepat, Mitos vs Fakta, POV Relatable, atau Tantangan',
                        },
                        reason: {
                          type: Type.STRING,
                          description: 'Alasan 1 kalimat kenapa judul ini menarik dan tetap tepat sasaran ke topik',
                        },
                      },
                      required: ['title', 'hookType', 'reason'],
                    },
                  },
                },
                required: ['titles'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<{ titles?: unknown[] }>(result.data.text, { titles: [] });
      responder.sendResult({
        titles: Array.isArray(parsed.titles) ? parsed.titles.slice(0, 8) : [],
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'short-titles', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 6. Personal Assistant Upload Schedule Advisor & Reminder (TikTok, IG Reels, YouTube Shorts)
  app.post('/api/ai/upload-assistant', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:upload-assistant`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Asisten jadwal masih menyusun saran sebelumnya. Mohon tunggu sebentar.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menyusun saran jadwal upload...');
    const selectedModel = getSafeTextModel(req.body?.model);

    try {
      const {
        displayName = 'Pendidik',
        currentDate = new Date().toISOString().slice(0, 10),
        currentDayName = 'Hari ini',
        currentTimeWib = '09:00 WIB',
        weeklyTarget = 3,
        monthlyTarget = 12,
        focusTopic = '',
        plannerSummary = [],
        ideasSummary = [],
      } = req.body ?? {};

      const safePlanner = Array.isArray(plannerSummary) ? plannerSummary.slice(0, 12) : [];
      const safeIdeas = Array.isArray(ideasSummary) ? ideasSummary.slice(0, 8) : [];

      const result = await executeWithGeminiResilience({
        operation: 'upload-assistant',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: 30000,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Data Konteks Kreator Saat Ini:
- Nama Kreator: ${String(displayName).slice(0, 80)}
- Tanggal & Waktu Sekarang: ${String(currentDayName).slice(0, 40)}, ${String(currentDate).slice(0, 20)} (${String(currentTimeWib).slice(0, 20)})
- Target Produksi: ${Number(weeklyTarget) || 3} video/minggu (${Number(monthlyTarget) || 12} video/bulan)
- Topik Fokus Tambahan: ${String(focusTopic || 'Konten edukasi anak SD & parenting').slice(0, 200)}
- Daftar Jadwal Aktif di Planner: ${JSON.stringify(safePlanner)}
- Stok Ide di Bank Ide: ${JSON.stringify(safeIdeas)}

Bertindaklah sebagai asisten pribadi yang hangat, proaktif, memberi saran praktis, dan mengingatkan pengguna:
1. Sapa pengguna dan berikan pengingat utama hari ini terkait upload atau progres jadwal mereka (jika ada item belum selesai atau deadline dekat, ingatkan dengan ramah; jika kosong, ajak mulai menjadwalkan).
2. Berikan 3-4 poin pengingat spesifik (status: 'penting' | 'saran' | 'aman').
3. Berikan rencana jadwal upload khusus untuk masing-masing platform: "TikTok", "Instagram Reels", dan "YouTube Shorts" (jam prime time WIB untuk audiens siswa SD & orang tua di Indonesia, hari terbaik, frekuensi mingguan, tips asisten, tanggal slot terdekat format YYYY-MM-DD mulai dari ${String(currentDate).slice(0, 10)}, dan 1 saran judul singkat 3-7 kata yang unik, punya hook tajam, dan memancing penonton untuk platform tersebut).`,
            config: {
              systemInstruction:
                'Anda adalah Asisten Pribadi Konten Kreator Edukasi Indonesia. Nada bicara Anda ramah, suportif, langsung ke inti, bertindak aktif mengingatkan jadwal, memberi saran jam upload TikTok/IG/Shorts, dan meracik judul pendek unik ber-hook tajam yang menghentikan scroll penonton.',
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  assistantGreeting: { type: Type.STRING },
                  reminders: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        urgency: { type: Type.STRING, enum: ['penting', 'saran', 'aman'] },
                        message: { type: Type.STRING },
                        actionHint: { type: Type.STRING },
                      },
                      required: ['urgency', 'message', 'actionHint'],
                    },
                  },
                  platformSchedules: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        platform: {
                          type: Type.STRING,
                          enum: ['TikTok', 'Instagram Reels', 'YouTube Shorts'],
                        },
                        bestDays: { type: Type.STRING },
                        bestTimes: { type: Type.STRING },
                        frequency: { type: Type.STRING },
                        assistantTip: { type: Type.STRING },
                        suggestedNextSlotDate: { type: Type.STRING },
                        suggestedTitle: {
                          type: Type.STRING,
                          description: 'Saran judul singkat 3-7 kata yang unik, ber-hook kuat (curiosity/twist/tantangan), dan memikat penonton',
                        },
                      },
                      required: [
                        'platform',
                        'bestDays',
                        'bestTimes',
                        'frequency',
                        'assistantTip',
                        'suggestedNextSlotDate',
                        'suggestedTitle',
                      ],
                    },
                  },
                },
                required: ['assistantGreeting', 'reminders', 'platformSchedules'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      responder.sendResult({
        advice: parsed,
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'upload-assistant', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 7. Social Media Caption & High-Audience Upload Advisor Endpoint
  app.post('/api/ai/caption-assistant', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:caption-assistant`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    const {
      title = '',
      contentContext = '',
      targetAudience = 'Siswa SD, Orang Tua, & Guru Indonesia',
      platforms = ['TikTok', 'Instagram Reels', 'YouTube Shorts'],
      captionStyle = 'Variasi Hook Lengkap',
      targetDayLabel = '',
      currentDayName = 'Hari ini',
      currentTimeWib = '09:00 WIB',
      model,
    } = req.body ?? {};

    const cleanTitle = String(title || '').trim().slice(0, 300);
    const cleanContext = String(contentContext || '').trim().slice(0, 2500);
    const cleanTargetDay = String(targetDayLabel || '').trim().slice(0, 80);

    if (!cleanTitle && !cleanContext) {
      res.status(400).json({
        error: 'Isi judul atau ringkasan materi konten terlebih dahulu agar asisten dapat membuat caption.',
        retryable: false,
      });
      return;
    }

    const validPlatforms = Array.isArray(platforms) && platforms.length > 0
      ? platforms.map((p) => String(p).trim().slice(0, 50)).filter(Boolean).slice(0, 6)
      : ['TikTok', 'Instagram Reels', 'YouTube Shorts'];

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Asisten caption masih memproses permintaan sebelumnya. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Meracik caption & saran upload...');
    const selectedModel = getSafeTextModel(model);

    try {
      const result = await executeWithGeminiResilience({
        operation: 'caption-assistant',
        primaryModel: selectedModel,
        fallbackModel: TEXT_FALLBACK_CANDIDATES[selectedModel],
        allowedModels: ALLOWED_TEXT_MODELS,
        client: ai,
        fast503Fallback: true,
        attemptTimeoutMs: 30000,
        signal: responder.signal,
        onProgress: (ev) => responder.sendProgress(ev),
        runFn: async (activeModel, signal) =>
          ai.models.generateContent({
            model: activeModel,
            contents: `Konteks Konten yang Akan Di-upload:
- Judul / Topik Konten: ${cleanTitle || '-'}
- Isi / Ringkasan / Potongan Naskah: ${cleanContext || '-'}
- Target Audiens: ${String(targetAudience).slice(0, 120)}
- Platform Tujuan: ${validPlatforms.join(', ')}
- Gaya Caption & Hook yang Diinginkan: ${String(captionStyle).slice(0, 100)}
- Rencana Hari Upload (Opsional): ${cleanTargetDay || 'Belum ditentukan (fleksibel)'}
- Hari & Waktu Saat Ini: ${String(currentDayName).slice(0, 40)}, ${String(currentTimeWib).slice(0, 20)}

Tugas Anda sebagai Asisten Social Media Strategist & Copywriter Konten Edukasi Indonesia:
1. Untuk SETIAP platform yang diminta (${validPlatforms.join(', ')}), buatkan 1 caption siap unggah yang SINGKAT, PADAT, UNIK, dan mengandung HOOK KUAT di baris pembuka (agar orang berhenti scroll).
   - ATURAN PANJANG CAPTION (WAJIB): Jangan menulis caption panjang atau berparagraf-paragraf! Buat "fullCaption" maksimal 2 sampai 3 kalimat pendek saja (sekitar 20–45 kata, total maksimal ~260 karakter termasuk CTA singkat dan 3 hashtag). Ringan dibaca dalam 3 detik.
   - Sesuaikan gaya caption dengan karakter tiap platform (TikTok: punchy & pancing komentar; Instagram Reels: singkat bernilai & ajak save; YouTube Shorts/YouTube: ringkas + kata kunci; Threads/Facebook: obrolan singkat yang akrab).${
     cleanTargetDay
       ? `\n   - Sesuaikan nuansa hook, konteks sapaan, dan CTA agar pas dengan momen hari upload yang dipilih (${cleanTargetDay}) secara natural (tanpa perlu kaku menyebut tanggal).`
       : ''
   }
   - Pisahkan "openingHook" (1 kalimat pembuka singkat maksimal 10 kata) dan "fullCaption" (caption ringkas lengkap termasuk openingHook, 1 kalimat inti, CTA singkat, dan 3 hashtag).
2. Di bagian "highAudienceUploadAdvice", berikan saran upload konten yang BANYAK AUDIENSNYA secara ringkas:
   - "bestAudienceWindows": Untuk tiap platform yang dipilih, jelaskan hari terbaik${
     cleanTargetDay ? ` (utamakan analisis jam prime time terbaik khusus untuk hari ${cleanTargetDay})` : ''
   }, jam prime time WIB dengan audiens terbanyak, perilaku audiens Indonesia di jam tersebut, dan 1 tips singkat agar algoritma mendorong ke lebih banyak penonton.
   - "highDemandContentAngles": Berikan 3 rekomendasi ide/angle konten lanjutan yang sedang tinggi peminatnya (judul singkat ber-hook, format, alasan singkat ramai audiens, dan hook 3 detik pertama).
   - "uploadChecklist": 4 checklist singkat dan praktis sebelum & sesudah upload.`,
            config: {
              systemInstruction:
                'Anda adalah Asisten Strategi Konten & Social Media Copywriter Edukasi Indonesia. Seluruh keluaran wajib berbahasa Indonesia yang segar, natural, kreatif, singkat, tidak bertele-tele, dan berbasis perilaku audiens media sosial Indonesia.',
              thinkingConfig: getFastThinkingConfig(activeModel),
              abortSignal: signal,
              maxOutputTokens: 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  captions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        platform: { type: Type.STRING },
                        hookType: {
                          type: Type.STRING,
                          description: 'Jenis hook unik, misal: Curiosity Gap, Plot Twist, POV Orang Tua, Tantangan Komentar, Hack Cepat',
                        },
                        openingHook: {
                          type: Type.STRING,
                          description: '1 kalimat hook pembuka singkat maksimal 10 kata',
                        },
                        fullCaption: {
                          type: Type.STRING,
                          description: 'Caption SINGKAT siap salin (maksimal 2-3 kalimat pendek, ~20-45 kata, total di bawah 260 karakter termasuk CTA singkat & 3 hashtag)',
                        },
                        ctaPrompt: {
                          type: Type.STRING,
                          description: '1 kalimat ajakan interaksi singkat maksimal 7 kata',
                        },
                        hashtags: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          description: 'Maksimal 3-4 hashtag pendek yang relevan',
                        },
                        whyItWorks: {
                          type: Type.STRING,
                          description: 'Alasan 1 kalimat singkat (maksimal 10 kata) mengapa caption ini menarik',
                        },
                      },
                      required: [
                        'platform',
                        'hookType',
                        'openingHook',
                        'fullCaption',
                        'ctaPrompt',
                        'hashtags',
                        'whyItWorks',
                      ],
                    },
                  },
                  highAudienceUploadAdvice: {
                    type: Type.OBJECT,
                    properties: {
                      bestAudienceWindows: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            platform: { type: Type.STRING },
                            peakDays: { type: Type.STRING },
                            peakHoursWib: { type: Type.STRING },
                            audienceBehavior: { type: Type.STRING },
                            expectedReachTip: { type: Type.STRING },
                          },
                          required: [
                            'platform',
                            'peakDays',
                            'peakHoursWib',
                            'audienceBehavior',
                            'expectedReachTip',
                          ],
                        },
                      },
                      highDemandContentAngles: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            titleIdea: { type: Type.STRING },
                            format: { type: Type.STRING },
                            whyHighAudience: { type: Type.STRING },
                            hookAngle: { type: Type.STRING },
                          },
                          required: ['titleIdea', 'format', 'whyHighAudience', 'hookAngle'],
                        },
                      },
                      uploadChecklist: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['bestAudienceWindows', 'highDemandContentAngles', 'uploadChecklist'],
                  },
                },
                required: ['captions', 'highAudienceUploadAdvice'],
              },
            },
          }),
      });

      const parsed = safeParseAiJson<Record<string, unknown>>(result.data.text, {});
      responder.sendResult({
        captionAdvice: parsed,
        modelUsed: result.modelUsed,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'caption-assistant', selectedModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 8. Linked Social Performance + Material Content Improvement Suggestions (Interactions API)
  app.post('/api/ai/performance-recommendations', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:performance-recommendations`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Analisa saran peningkatan sebelumnya masih berjalan. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menganalisa performa akun tertaut & menyusun saran materi...');
    let activeModel = 'gemini-4-hydrogen';

    try {
      const {
        performanceSummary,
        focusTopic = '',
        existingIdeas = [],
        materialTopics = [],
      } = req.body ?? {};

      const summaryObj =
        performanceSummary && typeof performanceSummary === 'object'
          ? (performanceSummary as Record<string, unknown>)
          : {};
      const accounts = Array.isArray(summaryObj.connectedAccounts) ? summaryObj.connectedAccounts : [];
      const topPosts = Array.isArray(summaryObj.topPosts) ? summaryObj.topPosts : [];
      const lowPosts = Array.isArray(summaryObj.underperformingPosts)
        ? summaryObj.underperformingPosts
        : [];
      const evalNotes = Array.isArray(summaryObj.manualEvaluationNotes)
        ? summaryObj.manualEvaluationNotes
        : [];

      const safeIdeas = Array.isArray(existingIdeas)
        ? existingIdeas.slice(0, 12).map((item: unknown) => {
            const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            return {
              title: String(obj.title || '').trim().slice(0, 120),
              mainTopic: String(obj.mainTopic || '').trim().slice(0, 120),
              format: String(obj.format || '').trim().slice(0, 60),
              hook: String(obj.hook || '').trim().slice(0, 200),
              status: String(obj.status || '').trim().slice(0, 30),
            };
          })
        : [];

      const safeTopics = Array.isArray(materialTopics)
        ? materialTopics
            .map((t) => String(t || '').trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 10)
        : [];
      const cleanFocusTopic = String(focusTopic || '').trim().slice(0, 200);

      if (accounts.length === 0 && topPosts.length === 0 && safeIdeas.length === 0 && !cleanFocusTopic && safeTopics.length === 0) {
        responder.sendError(
          400,
          'Hubungkan minimal satu akun sosial media atau isi topik materi / ide terlebih dahulu.',
          false,
        );
        return;
      }

      const systemInstruction = `Anda adalah Konsultan Pertumbuhan Konten Edukasi & Strategi Multi-Platform (YouTube, YouTube Shorts, Instagram Reels, TikTok).
Tugas Anda: membaca data performa nyata akun sosial media yang tertaut (views, likes, comments, retensi %, durasi, dan perbedaan performa konten teratas vs konten sepi) lalu merumuskan SARAN PENINGKATAN KONTEN & IDE YANG SPESIFIK sesuai materi/topik pengguna.
Aturan ketat:
- Hanya kutip atau rujuk angka yang benar-benar ada di data masukan; jangan mengarang metrik yang tidak diberikan.
- Jika suatu akun belum punya detail tayangan video (misal izin Insights/Display API terbatas), akui secara jujur dan manfaatkan data profil/komentar/akun lain yang tersedia.
- Fokuskan setiap saran peningkatan agar langsung bisa dieksekusi pada materi/topik atau ide konten milik kreator, memakai situasi umum yang dekat dengan keseharian audiens & berpotensi viral tinggi.
- Semua respons wajib Bahasa Indonesia yang jelas, praktis, dan langsung pakai.`;

      const promptInput = `DATA PERFORMA AKUN TERTAUT:
Ringkasan Akun Terhubung:
${JSON.stringify(accounts, null, 2)}

Konten Berperforma Tertinggi:
${JSON.stringify(topPosts, null, 2)}

Konten dengan Performa Lebih Rendah / Perlu Ditingkatkan:
${JSON.stringify(lowPosts, null, 2)}

Catatan Evaluasi Manual Kreator:
${evalNotes.length > 0 ? evalNotes.join('\n') : '(Belum ada catatan manual)'}

MATERI & IDE KONTEN KREATOR SAAT INI:
- Fokus Materi/Topik Saat Ini: ${cleanFocusTopic || '(Sesuai daftar topik & ide di bawah)'}
- Daftar Topik Riset/Materi Tersimpan: ${safeTopics.length > 0 ? safeTopics.join('; ') : '(Belum ada)'}
- Daftar Ide Konten Tersimpan:
${safeIdeas.length > 0 ? JSON.stringify(safeIdeas, null, 2) : '(Belum ada ide tersimpan)'}

Berikan analisa tajam dan 3–5 saran peningkatan konkret yang mengaitkan pola performa akun tertaut dengan materi/ide di atas.`;

      const jsonSchema = {
        type: 'object',
        properties: {
          overallDiagnosis: {
            type: 'string',
            description: 'Ringkasan kondisi performa akun tertaut saat ini dalam 2-3 kalimat lugas berdasarkan angka nyata.',
          },
          winningSignals: {
            type: 'array',
            items: { type: 'string' },
            description: '2-4 pola yang sudah bekerja baik pada akun tertaut.',
          },
          gapFindings: {
            type: 'array',
            items: { type: 'string' },
            description: '2-4 celah atau kelemahan yang perlu diperbaiki berdasarkan data performa.',
          },
          materialRecommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                materialTopic: {
                  type: 'string',
                  description: 'Nama materi atau topik yang disasar.',
                },
                targetIdeaTitle: {
                  type: 'string',
                  description: 'Judul ide/konten yang ditingkatkan atau label "Ide Baru Sesuai Materi".',
                },
                recommendedAction: {
                  type: 'string',
                  description: 'Kategori perbaikan singkat, misal: Perbaiki Hook & Judul, Ubah Format / Durasi, Tingkatkan Interaksi & Save, atau Buat Ide Baru.',
                },
                performanceReason: {
                  type: 'string',
                  description: 'Alasan perbaikan yang mengacu langsung ke performa akun tertaut.',
                },
                concreteImprovement: {
                  type: 'string',
                  description: 'Langkah perbaikan konkret pada isi, visual, situasi umum viral, atau alur retensi.',
                },
                suggestedTitle: {
                  type: 'string',
                  description: 'Contoh judul singkat ber-hook (3-8 kata).',
                },
                suggestedHook: {
                  type: 'string',
                  description: 'Contoh hook pembuka 3 detik pertama yang langsung memancing rasa penasaran tanpa basa-basi.',
                },
                suggestedFormat: {
                  type: 'string',
                  description: 'Salah satu format: Video edukasi singkat, Storytelling, Fakta menarik, Penjelasan konsep, Tips pembelajaran, Animasi edukatif, atau Video edukasi berdurasi panjang.',
                },
                suggestedPlatform: {
                  type: 'string',
                  description: 'Platform target paling cocok: YouTube Shorts, Instagram Reels, atau TikTok.',
                },
              },
              required: [
                'materialTopic',
                'targetIdeaTitle',
                'recommendedAction',
                'performanceReason',
                'concreteImprovement',
                'suggestedTitle',
                'suggestedHook',
                'suggestedFormat',
                'suggestedPlatform',
              ],
            },
          },
        },
        required: [
          'overallDiagnosis',
          'winningSignals',
          'gapFindings',
          'materialRecommendations',
        ],
      };

      const candidateModels = ['gemini-4-hydrogen', 'gemini-helium'];
      let rawOutputText = '';
      let modelUsed = candidateModels[0];
      let usedFallback = false;
      let lastErr: unknown = null;

      for (let idx = 0; idx < candidateModels.length; idx++) {
        const candidate = candidateModels[idx];
        if (idx > 0) {
          usedFallback = true;
          responder.sendProgress({
            type: 'status',
            message: 'Menggunakan model cadangan untuk menyelesaikan saran...',
            attempt: idx + 1,
            maxRetries: candidateModels.length,
            model: candidate,
          });
        }
        activeModel = candidate;
        try {
          const timeoutSignal = AbortSignal.timeout(35000);
          const combinedSignal = AbortSignal.any
            ? AbortSignal.any([responder.signal, timeoutSignal])
            : timeoutSignal;

          const interactionPromise = ai.interactions.create({
            model: candidate,
            input: promptInput,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: 'low',
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: jsonSchema,
            },
            store: false,
          });

          const interaction = await new Promise<Awaited<typeof interactionPromise>>(
            (resolve, reject) => {
              if (combinedSignal.aborted) {
                const abortErr = new Error('Permintaan dibatalkan.');
                abortErr.name = 'AbortError';
                reject(abortErr);
                return;
              }
              const onAbort = () => {
                const abortErr = new Error('Permintaan dibatalkan atau timeout.');
                abortErr.name = 'AbortError';
                reject(abortErr);
              };
              combinedSignal.addEventListener('abort', onAbort, { once: true });
              interactionPromise
                .then((val) => {
                  combinedSignal.removeEventListener('abort', onAbort);
                  resolve(val);
                })
                .catch((err) => {
                  combinedSignal.removeEventListener('abort', onAbort);
                  reject(err);
                });
            },
          );

          rawOutputText = interaction.output_text ?? '';
          modelUsed = candidate;
          lastErr = null;
          break;
        } catch (candidateErr) {
          lastErr = candidateErr;
          if (responder.signal.aborted) throw candidateErr;
          const st = extractHttpStatus(candidateErr);
          const retryable = st === 429 || st === 503 || st === 504 || st === 500;
          if (!retryable || idx === candidateModels.length - 1) {
            throw candidateErr;
          }
        }
      }

      if (lastErr && !rawOutputText) {
        throw lastErr;
      }

      const parsed = safeParseAiJson<Record<string, unknown>>(rawOutputText, {});
      responder.sendResult({
        recommendations: {
          overallDiagnosis: String(parsed.overallDiagnosis || '').trim(),
          winningSignals: Array.isArray(parsed.winningSignals) ? parsed.winningSignals.slice(0, 6) : [],
          gapFindings: Array.isArray(parsed.gapFindings) ? parsed.gapFindings.slice(0, 6) : [],
          materialRecommendations: Array.isArray(parsed.materialRecommendations)
            ? parsed.materialRecommendations.slice(0, 6)
            : [],
        },
        modelUsed,
        usedFallback,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'performance-recommendations', activeModel);
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 9. AI Growth Strategist — Multi-capability Deep Analytics Report (Interactions API)
  app.post('/api/ai/growth-strategist/analyze', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:growth-strategist-analyze`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Analisis AI Growth Strategist sebelumnya masih berjalan. Mohon tunggu hingga selesai.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Membaca performa akun terhubung & menyusun strategi pertumbuhan...');

    try {
      const {
        analyticsContext,
        periodLabel = '30 Hari',
        materialTopics = [],
        existingIdeas = [],
        creatorGoal = '',
      } = req.body ?? {};

      const ctxObj =
        analyticsContext && typeof analyticsContext === 'object'
          ? (analyticsContext as Record<string, unknown>)
          : {};
      const hasAnyData = Boolean(ctxObj.hasAnyData);
      if (!hasAnyData) {
        responder.sendError(
          400,
          'Belum ada data performa akun atau catatan tayang yang terbaca. Hubungkan akun sosmed atau catat hasil tayang terlebih dahulu.',
          false,
        );
        return;
      }

      const result = await generateGrowthStrategistAnalysis({
        ai,
        signal: responder.signal,
        onFallback: (model, attempt, maxRetries) => {
          responder.sendProgress({
            type: 'status',
            message: 'Menggunakan model cadangan untuk menyelesaikan strategi...',
            attempt,
            maxRetries,
            model,
          });
        },
        payload: {
          analyticsContext,
          periodLabel: typeof periodLabel === 'string' ? periodLabel : '30 Hari',
          materialTopics: Array.isArray(materialTopics)
            ? materialTopics.filter((t): t is string => typeof t === 'string')
            : [],
          existingIdeas: Array.isArray(existingIdeas)
            ? existingIdeas.filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
            : [],
          creatorGoal: typeof creatorGoal === 'string' ? creatorGoal : '',
        },
      });

      responder.sendResult(result);
    } catch (err) {
      const mapped = mapGeminiError(err, 'growth-strategist-analyze', 'gemini-4-hydrogen');
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // 10. AI Growth Strategist — Contextual Interactive Chat Assistant (Interactions API)
  app.post('/api/ai/growth-strategist/chat', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:growth-strategist-chat`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Pertanyaan AI Chat sebelumnya masih diproses. Mohon tunggu sebentar.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Menganalisis konteks data analitik untuk menjawab pertanyaan Anda...');

    try {
      const {
        question = '',
        analyticsContext,
        periodLabel = '30 Hari',
        history = [],
        materialTopics = [],
      } = req.body ?? {};

      const cleanQuestion = typeof question === 'string' ? question.trim() : '';
      if (!cleanQuestion) {
        responder.sendError(400, 'Tulis pertanyaan terlebih dahulu sebelum mengirim.', false);
        return;
      }

      const result = await generateGrowthStrategistChatAnswer({
        ai,
        signal: responder.signal,
        onFallback: (model, attempt, maxRetries) => {
          responder.sendProgress({
            type: 'status',
            message: 'Menyelesaikan jawaban dengan model cadangan...',
            attempt,
            maxRetries,
            model,
          });
        },
        payload: {
          question: cleanQuestion,
          analyticsContext,
          periodLabel: typeof periodLabel === 'string' ? periodLabel : '30 Hari',
          history: Array.isArray(history)
            ? history.filter((h): h is { role: string; text: string } => Boolean(h && typeof h === 'object'))
            : [],
          materialTopics: Array.isArray(materialTopics)
            ? materialTopics.filter((t): t is string => typeof t === 'string')
            : [],
        },
      });

      responder.sendResult(result);
    } catch (err) {
      const mapped = mapGeminiError(err, 'growth-strategist-chat', 'gemini-4-hydrogen');
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // Curiosity & Fun Facts – Content Ideation Assistant Endpoint
  app.post('/api/ai/curiosity-ideation', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:curiosity-ideation`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan ideasi Curiosity sebelumnya masih diproses. Mohon tunggu sebentar.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Meracik ide Curiosity & Fun Facts...');

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const allowedModes = new Set<CuriosityIdeationMode>([
        'brainstorming',
        'by_pillar',
        'viral_potential',
        'topic_development',
        'content_calendar',
        'anti_repetition',
      ]);
      const mode: CuriosityIdeationMode = allowedModes.has(body.mode as CuriosityIdeationMode)
        ? (body.mode as CuriosityIdeationMode)
        : 'brainstorming';

      const result = await generateCuriosityIdeation({
        ai,
        signal: responder.signal,
        onFallback: (fallbackModel, attempt, maxRetries) => {
          responder.sendProgress({
            type: 'status',
            message: `Melanjutkan ideasi menggunakan model ${fallbackModel}...`,
            attempt,
            maxRetries,
            model: fallbackModel,
            usingFallback: true,
          });
        },
        payload: {
          mode,
          pillarId:
            typeof body.pillarId === 'string'
              ? (body.pillarId as CuriosityPillarId)
              : undefined,
          topicFocus: typeof body.topicFocus === 'string' ? body.topicFocus : undefined,
          targetAudience: typeof body.targetAudience === 'string' ? body.targetAudience : undefined,
          visualStyle: typeof body.visualStyle === 'string' ? body.visualStyle : undefined,
          contentFormat: typeof body.contentFormat === 'string' ? body.contentFormat : undefined,
          count: typeof body.count === 'number' ? body.count : undefined,
          calendarHorizon:
            typeof body.calendarHorizon === 'string' ? body.calendarHorizon : undefined,
          existingTopics: Array.isArray(body.existingTopics)
            ? body.existingTopics.filter((t): t is string => typeof t === 'string')
            : [],
          model: typeof body.model === 'string' ? body.model : undefined,
        },
      });

      responder.sendResult(result);
    } catch (err) {
      const mapped = mapGeminiError(err, 'curiosity-ideation', 'gemini-4-hydrogen');
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // CPNS & ASN Strategy – Content Ideation Assistant Endpoint
  app.post('/api/ai/cpns-ideation', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || 'anon';
    const lockKey = `${uid}:cpns-ideation`;

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan AI belum dikonfigurasi pada server.',
        retryable: false,
      });
      return;
    }

    if (!acquireInFlightLock(lockKey)) {
      res.status(429).json({
        error: 'Permintaan ideasi CPNS sebelumnya masih diproses. Mohon tunggu sebentar.',
        retryable: true,
      });
      return;
    }

    const responder = createAiResponder(req, res, lockKey);
    responder.startHeartbeat('Meracik ide & strategi konten CPNS...');

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const allowedModes = new Set<CpnsIdeationMode>([
        'brainstorming',
        'by_pillar',
        'format_focused',
        'topic_development',
        'content_calendar',
        'anti_repetition',
      ]);
      const mode: CpnsIdeationMode = allowedModes.has(body.mode as CpnsIdeationMode)
        ? (body.mode as CpnsIdeationMode)
        : 'brainstorming';

      const allowedFormats = new Set<CpnsVideoFormatId>([
        'auto',
        'format-a',
        'format-b',
        'format-c',
        'format-d',
      ]);
      const formatId: CpnsVideoFormatId = allowedFormats.has(body.formatId as CpnsVideoFormatId)
        ? (body.formatId as CpnsVideoFormatId)
        : 'auto';

      const result = await generateCpnsIdeation({
        ai,
        signal: responder.signal,
        onFallback: (fallbackModel, attempt, maxRetries) => {
          responder.sendProgress({
            type: 'status',
            message: `Melanjutkan ideasi CPNS menggunakan model ${fallbackModel}...`,
            attempt,
            maxRetries,
            model: fallbackModel,
            usingFallback: true,
          });
        },
        payload: {
          mode,
          pillarId:
            typeof body.pillarId === 'string'
              ? (body.pillarId as CpnsPillarId)
              : undefined,
          formatId,
          topicFocus: typeof body.topicFocus === 'string' ? body.topicFocus : undefined,
          targetAudience: typeof body.targetAudience === 'string' ? body.targetAudience : undefined,
          visualStyle: typeof body.visualStyle === 'string' ? body.visualStyle : undefined,
          contentFormat: typeof body.contentFormat === 'string' ? body.contentFormat : undefined,
          count: typeof body.count === 'number' ? body.count : undefined,
          calendarHorizon:
            typeof body.calendarHorizon === 'string' ? body.calendarHorizon : undefined,
          existingTopics: Array.isArray(body.existingTopics)
            ? body.existingTopics.filter((t): t is string => typeof t === 'string')
            : [],
          mixProgressSummary:
            typeof body.mixProgressSummary === 'string' ? body.mixProgressSummary : undefined,
          analyticsPerformanceHint:
            typeof body.analyticsPerformanceHint === 'string'
              ? body.analyticsPerformanceHint
              : undefined,
          model: typeof body.model === 'string' ? body.model : undefined,
        },
      });

      responder.sendResult(result);
    } catch (err) {
      const mapped = mapGeminiError(err, 'cpns-ideation', 'gemini-4-hydrogen');
      responder.sendError(mapped.status, mapped.message, mapped.retryable);
    } finally {
      releaseInFlightLock(lockKey);
    }
  });

  // Local-First Content Publishing Studio — Read-only capabilities & eligibility check
  // Never exposes OAuth tokens, never alters existing social OAuth or analytics flows.
  app.get('/api/publishing/capabilities', requireFirebaseAuth, (req: Request, res: Response) => {
    const payload = buildPublishingCapabilities(req.cookies as Record<string, unknown> | undefined);
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });

  app.post('/api/publishing/auto-publish/check', requireFirebaseAuth, (req: Request, res: Response) => {
    const platform = req.body?.platform;
    if (!isValidPublishingPlatform(platform)) {
      res.status(400).json({ error: 'Platform tidak valid. Gunakan instagram_reels, tiktok, atau youtube_shorts.' });
      return;
    }
    const result = checkDirectUploadEligibility(
      req.cookies as Record<string, unknown> | undefined,
      platform,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.eligible ? 200 : 403).json(result);
  });

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`EDUCONTENT STUDIO server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
