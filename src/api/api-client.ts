import { APIRequestContext, request as playwrightRequest } from '@playwright/test';
import { env } from '../support/env';

export interface ApiError {
  errorCode?: string | number;
  description?: string;
  fieldName?: string;
}

export interface ApiResult<T> {
  success: boolean;
  errors?: ApiError[] | null;
  data: T;
}

export type TokenProvider = () => Promise<string | undefined> | string | undefined;

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

/**
 * Thin wrapper around Playwright's APIRequestContext for the Kompta API.
 * Every backend action returns `{ success, errors, data }`; `call()` unwraps it and throws on failure.
 */
export class ApiClient {
  constructor(
    private readonly ctx: APIRequestContext,
    private readonly token: TokenProvider = () => undefined,
  ) {}

  static async create(token?: TokenProvider): Promise<ApiClient> {
    const ctx = await playwrightRequest.newContext({ ignoreHTTPSErrors: true });
    return new ApiClient(ctx, token);
  }

  withToken(token: TokenProvider): ApiClient {
    return new ApiClient(this.ctx, token);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

  /** Raw request returning the parsed JSON body (no success check). */
  async raw<T = unknown>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    options: { data?: unknown; params?: Record<string, string | number | boolean> } = {},
  ): Promise<{ status: number; body: T }> {
    const url = path.startsWith('http') ? path : `${env.apiUrl}/${path.replace(/^\//, '')}`;
    const token = await this.token();
    const response = await this.ctx.fetch(url, {
      method,
      data: options.data,
      params: options.params,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      failOnStatusCode: false,
    });
    const text = await response.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      // keep text body
    }
    return { status: response.status(), body: body as T };
  }

  /** Multipart/form-data POST (used by endpoints accepting file uploads, e.g. expenses). */
  async rawMultipart(path: string, form: Record<string, string>): Promise<{ status: number; body: unknown }> {
    const token = await this.token();
    const response = await this.ctx.post(`${env.apiUrl}/${path.replace(/^\//, '')}`, {
      multipart: form,
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      failOnStatusCode: false,
    });
    const text = await response.text();
    try {
      return { status: response.status(), body: text ? JSON.parse(text) : undefined };
    } catch {
      return { status: response.status(), body: text };
    }
  }

  /** Request expecting a `BaseResult<T>`; returns `data` or throws with the API errors. */
  async call<T = unknown>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    options: { data?: unknown; params?: Record<string, string | number | boolean> } = {},
  ): Promise<T> {
    const { status, body } = await this.raw<ApiResult<T>>(method, path, options);
    if (status >= 400 || !body || typeof body !== 'object' || body.success === false) {
      const detail =
        body && typeof body === 'object' && 'errors' in body
          ? JSON.stringify((body as ApiResult<T>).errors)
          : JSON.stringify(body)?.slice(0, 500);
      throw new ApiRequestError(`${method} ${path} failed (${status}): ${detail}`, status, body);
    }
    return body.data;
  }

  get<T = unknown>(path: string, params?: Record<string, string | number | boolean>) {
    return this.call<T>('GET', path, { params });
  }

  post<T = unknown>(path: string, data?: unknown) {
    return this.call<T>('POST', path, { data: data ?? {} });
  }

  put<T = unknown>(path: string, data?: unknown) {
    return this.call<T>('PUT', path, { data: data ?? {} });
  }

  patch<T = unknown>(path: string, data?: unknown) {
    return this.call<T>('PATCH', path, { data: data ?? {} });
  }

  delete<T = unknown>(path: string, params?: Record<string, string | number | boolean>) {
    return this.call<T>('DELETE', path, { params });
  }
}
