import { auth } from './firebase';

export class ApiError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status = 500, retryable = true) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = retryable;
  }
}

export interface ProtectedApiOptions {
  onStatus?: (message: string) => void;
}

export async function callProtectedApi<TResponse>(
  endpoint: string,
  body: Record<string, unknown>,
  options?: ProtectedApiOptions,
): Promise<TResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new ApiError(
      'Silakan masuk dengan akun Google terlebih dahulu untuk menggunakan fitur AI.',
      401,
      false,
    );
  }

  const idToken = await currentUser.getIdToken();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/x-ndjson, application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') || '';

  if (response.ok && contentType.includes('application/x-ndjson') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalResult: TResponse | null = null;
    let hasResult = false;

    const processLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        return;
      }

      if (parsed.type === 'status' && typeof parsed.message === 'string') {
        options?.onStatus?.(parsed.message);
      } else if (parsed.type === 'error') {
        const errMsg =
          typeof parsed.error === 'string' && parsed.error.trim().length > 0
            ? parsed.error
            : 'AI sementara tidak tersedia. Silakan coba kembali.';
        const errStatus = typeof parsed.status === 'number' ? parsed.status : 503;
        const retryable = typeof parsed.retryable === 'boolean' ? parsed.retryable : true;
        throw new ApiError(errMsg, errStatus, retryable);
      } else if (parsed.type === 'result') {
        finalResult = parsed.data as TResponse;
        hasResult = true;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      processLine(buffer);
    }

    if (hasResult) {
      return finalResult as TResponse;
    }

    throw new ApiError('AI sementara tidak tersedia. Silakan coba kembali.', 503, true);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Permintaan gagal dengan kode ${response.status}.`;
    const retryable = typeof data?.retryable === 'boolean' ? data.retryable : response.status >= 500 || response.status === 429;
    throw new ApiError(message, response.status, retryable);
  }

  return data as TResponse;
}
