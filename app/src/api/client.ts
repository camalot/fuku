import type {
  ApiErrorBody,
  FsTreeResponse,
  HealthResponse,
  MotdResponse,
  TelnetConnectRequest,
  TelnetHostsResponse,
  TelnetSessionResponse,
} from '@fuku/shared';

/** Thrown for any failed API call. `status` is 0 when the server could not be reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Every frontend-to-backend call goes through here. Add a method per API route. */
export interface ApiClient {
  health(): Promise<HealthResponse>;
  motd(): Promise<MotdResponse>;
  fsTree(): Promise<FsTreeResponse>;
  telnetHosts(): Promise<TelnetHostsResponse>;
  telnetConnect(request: TelnetConnectRequest): Promise<TelnetSessionResponse>;
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = options.baseUrl ?? import.meta.env.VITE_API_BASE ?? '/api';
  const doFetch = options.fetch ?? ((...args) => fetch(...args));
  const timeoutMs = options.timeoutMs ?? 5000;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${path}`, {
        ...init,
        headers: { 'content-type': 'application/json', ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ApiError(0, 'cannot reach the fuku API');
    }
    const text = await response.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = undefined;
    }
    if (!response.ok) {
      const errorBody = body as ApiErrorBody | undefined;
      throw new ApiError(
        response.status,
        errorBody?.message ?? `${response.status} ${response.statusText}`,
        errorBody,
      );
    }
    return body as T;
  }

  return {
    health: () => request('/health'),
    motd: () => request('/motd'),
    fsTree: () => request('/fs/tree'),
    telnetHosts: () => request('/telnet/hosts'),
    telnetConnect: (body) =>
      request('/telnet/sessions', { method: 'POST', body: JSON.stringify(body) }),
  };
}
