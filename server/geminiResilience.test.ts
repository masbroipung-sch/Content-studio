import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkModelAvailability,
  clearModelAvailabilityCache,
  executeWithGeminiResilience,
  GeminiAllUnavailableError,
  sanitizeErrorMessage,
  TEXT_FALLBACK_MAP,
  TTS_FALLBACK_MAP,
  type GeminiLogEntry,
  type GeminiProgressEvent,
} from './geminiResilience.ts';

function make503Error(msg = 'This model is currently experiencing high demand.') {
  const err = new Error(`503 UNAVAILABLE: ${msg}`) as Error & { status?: number };
  err.status = 503;
  return err;
}

function make400Error() {
  const err = new Error('400 INVALID_ARGUMENT: Bad request') as Error & { status?: number };
  err.status = 400;
  return err;
}

test('Retry otomatis 503 menggunakan exponential backoff ~1.5s lalu ~3s, maksimal 2 kali retry', async () => {
  const delays: number[] = [];
  const progressEvents: GeminiProgressEvent[] = [];
  const logs: GeminiLogEntry[] = [];
  const calledModels: string[] = [];

  let attempts = 0;
  const result = await executeWithGeminiResilience({
    operation: 'analyze-curriculum',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
    client: { models: {} as never },
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    availabilityChecker: async () => true,
    onProgress: (ev) => progressEvents.push(ev),
    logger: (entry) => logs.push(entry),
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      attempts += 1;
      if (attempts <= 2) {
        throw make503Error();
      }
      return { ok: true };
    },
  });

  assert.deepEqual(result.data, { ok: true });
  assert.equal(result.modelUsed, 'gemini-4-hydrogen');
  assert.equal(result.usedFallback, false);
  assert.equal(result.totalAttempts, 3);
  assert.deepEqual(delays, [1500, 3000]);
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-4-hydrogen']);
  assert.equal(progressEvents.length, 2);
  assert.match(progressEvents[0].message, /Server AI sedang sibuk\. Sistem sedang mencoba menghubungkan kembali/);
  assert.equal(logs.length, 2);
  assert.equal(logs[0].httpStatus, 503);
  assert.equal(logs[0].operation, 'analyze-curriculum');
  assert.equal(logs[0].model, 'gemini-4-hydrogen');
  assert.equal(logs[0].attempts, 1);
  assert.equal(logs[1].attempts, 2);
});

test('Error non-503 tidak melakukan retry maupun fallback', async () => {
  const delays: number[] = [];
  const logs: GeminiLogEntry[] = [];
  let availabilityChecked = false;
  let callCount = 0;

  await assert.rejects(
    () =>
      executeWithGeminiResilience({
        operation: 'generate-ideas',
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
        client: { models: {} as never },
        sleepFn: async (ms) => {
          delays.push(ms);
        },
        availabilityChecker: async () => {
          availabilityChecked = true;
          return true;
        },
        logger: (entry) => logs.push(entry),
        runFn: async () => {
          callCount += 1;
          throw make400Error();
        },
      }),
    /400 INVALID_ARGUMENT/,
  );

  assert.equal(callCount, 1);
  assert.deepEqual(delays, []);
  assert.equal(availabilityChecked, false);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].httpStatus, 400);
});

test('Fallback teks beralih ke gemini-3.5-flash-lite hanya jika model alternatif tersedia', async () => {
  const delays: number[] = [];
  const calledModels: string[] = [];
  const checkedModels: string[] = [];

  const result = await executeWithGeminiResilience({
    operation: 'generate-script-narration',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
    client: { models: {} as never },
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    availabilityChecker: async (modelName) => {
      checkedModels.push(modelName);
      return modelName === 'gemini-3.5-flash-lite';
    },
    logger: () => {},
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      if (activeModel === 'gemini-4-hydrogen') {
        throw make503Error();
      }
      return { narrationText: 'Halo adik-adik!', visualDirections: 'Animasi kelas' };
    },
  });

  assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(result.usedFallback, true);
  assert.deepEqual(checkedModels, ['gemini-3.5-flash-lite']);
  assert.deepEqual(delays, [1500, 3000]);
  assert.deepEqual(calledModels, [
    'gemini-4-hydrogen',
    'gemini-4-hydrogen',
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
  ]);
});

test('Fallback TTS dari gemini-3.8-flash-tts ke gemini-3.8-flash-lite-tts saat model utama 503', async () => {
  const calledModels: string[] = [];

  const result = await executeWithGeminiResilience({
    operation: 'generate-speech',
    primaryModel: 'gemini-3.8-flash-tts',
    fallbackModel: TTS_FALLBACK_MAP['gemini-3.8-flash-tts'],
    client: { models: {} as never },
    sleepFn: async () => {},
    availabilityChecker: async (modelName) => modelName === 'gemini-3.8-flash-lite-tts',
    logger: () => {},
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      if (activeModel === 'gemini-3.8-flash-tts') {
        throw make503Error();
      }
      return Buffer.from('RIFF_AUDIO');
    },
  });

  assert.equal(result.modelUsed, 'gemini-3.8-flash-lite-tts');
  assert.equal(result.usedFallback, true);
  assert.equal(calledModels.at(-1), 'gemini-3.8-flash-lite-tts');
});

test('Tidak melakukan fallback jika model alternatif tidak tersedia', async () => {
  const calledModels: string[] = [];
  clearModelAvailabilityCache();

  const fakeClient = {
    models: {
      get: async () => {
        const err = new Error('404 NOT_FOUND') as Error & { status?: number };
        err.status = 404;
        throw err;
      },
    },
  } as unknown as Parameters<typeof checkModelAvailability>[0];

  await assert.rejects(
    () =>
      executeWithGeminiResilience({
        operation: 'generate-speech',
        primaryModel: 'gemini-3.8-flash-tts',
        fallbackModel: 'gemini-3.8-flash-lite-tts',
        client: fakeClient,
        sleepFn: async () => {},
        logger: () => {},
        runFn: async (activeModel) => {
          calledModels.push(activeModel);
          throw make503Error();
        },
      }),
    (err: unknown) => {
      assert.ok(err instanceof GeminiAllUnavailableError);
      assert.equal(err.httpStatus, 503);
      assert.equal(err.message, 'AI sementara tidak tersedia. Silakan coba kembali.');
      return true;
    },
  );

  // Hanya memanggil model utama maksimal 3 kali (1 awal + 2 retry), tidak pernah memanggil fallback yang 404
  assert.deepEqual(calledModels, [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts',
  ]);
});

test('Jika semua percobaan utama dan fallback gagal 503, berhenti dengan pesan ramah pengguna', async () => {
  const delays: number[] = [];
  const logs: GeminiLogEntry[] = [];
  let totalCalls = 0;

  await assert.rejects(
    () =>
      executeWithGeminiResilience({
        operation: 'generate-script-prompt',
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.5-flash-lite',
        client: { models: {} as never },
        sleepFn: async (ms) => {
          delays.push(ms);
        },
        availabilityChecker: async () => true,
        logger: (entry) => logs.push(entry),
        runFn: async () => {
          totalCalls += 1;
          throw make503Error();
        },
      }),
    (err: unknown) => {
      assert.ok(err instanceof GeminiAllUnavailableError);
      assert.equal(err.httpStatus, 503);
      assert.equal(err.message, 'AI sementara tidak tersedia. Silakan coba kembali.');
      return true;
    },
  );

  assert.equal(totalCalls, 6); // 3 percobaan primary + 3 percobaan fallback (terbatas, tidak pernah loop tanpa batas)
  assert.deepEqual(delays, [1500, 3000, 1500, 3000]);
  assert.equal(logs.length, 6);
});

test('Sanitasi log selalu menghapus API key dan token rahasia', () => {
  const leaked = new Error(
    'Request failed with apiKey=AIzaSyDummySecretKey1234567890abcdef and Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
  );
  const sanitized = sanitizeErrorMessage(leaked);
  assert.doesNotMatch(sanitized, /AIzaSy/);
  assert.doesNotMatch(sanitized, /eyJhbGci/);
  assert.match(sanitized, /\[REDACTED/);
});

test('Error kuota per-model 429 langsung beralih ke model alternatif tanpa retry 503 pada model yang sama', async () => {
  const { TEXT_FALLBACK_CANDIDATES } = await import('./geminiResilience.ts');
  clearModelAvailabilityCache();
  const delays: number[] = [];
  const calledModels: string[] = [];

  const result = await executeWithGeminiResilience({
    operation: 'generate-ideas',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_CANDIDATES['gemini-4-hydrogen'],
    client: { models: {} as never },
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    availabilityChecker: async () => true,
    logger: () => {},
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      if (activeModel === 'gemini-4-hydrogen') {
        const err = new Error('429 RESOURCE_EXHAUSTED: Free tier daily quota exceeded') as Error & {
          status?: number;
        };
        err.status = 429;
        throw err;
      }
      return { ideas: [{ title: 'Trik Perkalian Jari' }] };
    },
  });

  assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(result.usedFallback, true);
  assert.deepEqual(delays, []);
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

  // Panggilan berikutnya selama cooldown 429 langsung memakai model alternatif tanpa membentur 429 lagi
  const secondCalled: string[] = [];
  const secondResult = await executeWithGeminiResilience({
    operation: 'generate-ideas',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_CANDIDATES['gemini-4-hydrogen'],
    client: { models: {} as never },
    sleepFn: async () => {},
    availabilityChecker: async () => true,
    logger: () => {},
    runFn: async (activeModel) => {
      secondCalled.push(activeModel);
      return { ideas: [{ title: 'Trik Membaca Cepat' }] };
    },
  });

  assert.equal(secondResult.modelUsed, 'gemini-3.5-flash-lite');
  assert.deepEqual(secondCalled, ['gemini-3.5-flash-lite']);
});

test('Timeout pada model utama langsung beralih ke model alternatif tanpa mengulang timeout di model yang sama', async () => {
  clearModelAvailabilityCache();
  const calledModels: string[] = [];

  const result = await executeWithGeminiResilience({
    operation: 'short-titles',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
    client: { models: {} as never },
    attemptTimeoutMs: 40,
    sleepFn: async () => {},
    availabilityChecker: async () => true,
    logger: () => {},
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      if (activeModel === 'gemini-4-hydrogen') {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      return { titles: [{ title: 'Trik Hitung Cepat!' }] };
    },
  });

  assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(result.usedFallback, true);
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
});

test('Pembatalan lewat AbortSignal langsung menghentikan eksekusi tanpa retry maupun fallback', async () => {
  clearModelAvailabilityCache();
  const controller = new AbortController();
  const calledModels: string[] = [];

  setTimeout(() => controller.abort(), 20);

  await assert.rejects(
    () =>
      executeWithGeminiResilience({
        operation: 'generate-script-narration',
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
        client: { models: {} as never },
        signal: controller.signal,
        sleepFn: async () => {},
        availabilityChecker: async () => true,
        logger: () => {},
        runFn: async (activeModel) => {
          calledModels.push(activeModel);
          await new Promise((resolve) => setTimeout(resolve, 200));
          return { ok: true };
        },
      }),
    (err: unknown) => err instanceof Error && err.name === 'AbortError',
  );

  assert.deepEqual(calledModels, ['gemini-4-hydrogen']);
});

test('fast503Fallback langsung beralih ke model alternatif saat 503 tanpa mengulang retry di model utama', async () => {
  clearModelAvailabilityCache();
  const calledModels: string[] = [];
  const delays: number[] = [];

  const first = await executeWithGeminiResilience({
    operation: 'short-titles',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
    client: { models: {} as never },
    fast503Fallback: true,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    availabilityChecker: async () => true,
    logger: () => {},
    runFn: async (activeModel) => {
      calledModels.push(activeModel);
      if (activeModel === 'gemini-4-hydrogen') {
        throw make503Error();
      }
      return { titles: ['Judul Cepat'] };
    },
  });

  assert.equal(first.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(first.usedFallback, true);
  assert.deepEqual(delays, []);
  assert.deepEqual(calledModels, ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

  const secondCalled: string[] = [];
  const second = await executeWithGeminiResilience({
    operation: 'short-titles',
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: TEXT_FALLBACK_MAP['gemini-4-hydrogen'],
    client: { models: {} as never },
    fast503Fallback: true,
    sleepFn: async () => {},
    availabilityChecker: async () => true,
    logger: () => {},
    runFn: async (activeModel) => {
      secondCalled.push(activeModel);
      return { titles: ['Judul Kedua'] };
    },
  });

  assert.equal(second.modelUsed, 'gemini-3.5-flash-lite');
  assert.deepEqual(secondCalled, ['gemini-3.5-flash-lite']);
});



