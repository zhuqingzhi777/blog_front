import { SITE } from './config';
import type { Result } from './types';

export class ApiError extends Error {
  constructor(public code: number, message: string) { super(message); }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('stacknote.token');
  const res = await fetch(`${SITE.apiBase}${path}`, {
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401) {
    localStorage.removeItem('stacknote.token');
    throw new ApiError(40100, '登录已失效');
  }
  const body = (await res.json()) as Result<T>;
  if (body.code !== 0) throw new ApiError(body.code, body.message);
  return body.data;
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  put: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  del: <T>(p: string) => request<T>(p, { method: 'DELETE' }),
};
