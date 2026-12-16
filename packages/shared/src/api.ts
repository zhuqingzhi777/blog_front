import { SITE } from './config';
import type { Result } from './types';

export class ApiError extends Error {
  constructor(public code: number, message: string) { super(message); }
}

/** 与后端 UploadService.MAX 保持一致；nginx / Spring 容器层再放宽一层，保证超限也返回统一 JSON */
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
export const formatBytes = (n: number): string =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** 登录态变化事件：同域下前台右上角与后台登录/退出互相感知 */
export const AUTH_EVENT = 'stacknote:auth';
export const emitAuth = () => window.dispatchEvent(new Event(AUTH_EVENT));

const authHeaders = (): Record<string, string> => {
  const t = localStorage.getItem('stacknote.token');
  return t ? { Authorization: `Bearer ${t}` } : {};
};

/**
 * 统一解析 Result<T>。此前直接 res.json()，遇到 nginx 413 / 前端路由兜底返回的 HTML
 * 会抛出 "Unexpected token '<' ... is not valid JSON" 这类无法定位的错误，故先校验 Content-Type。
 */
async function parseResult<T>(res: Response): Promise<T> {
  const ctype = res.headers.get('content-type') ?? '';
  if (!ctype.toLowerCase().includes('application/json')) {
    const text = await res.text();
    const head = text.slice(0, 80).replace(/\s+/g, ' ').trim();
    throw new ApiError(res.status,
      `HTTP ${res.status} 返回了非 JSON 响应（${ctype || '无 Content-Type'}）：${head}… 通常是请求体超限或 /api/ 反代未生效`);
  }
  let body: Result<T>;
  try { body = (await res.json()) as Result<T>; }
  catch { throw new ApiError(res.status, `HTTP ${res.status} 的响应不是合法 JSON`); }
  if (res.status === 401) { localStorage.removeItem('stacknote.token'); emitAuth(); }
  // 透传后端 message（如「用户名或密码错误」「发布前必须上传封面图」「文件不得超过 100MB」）
  if (body.code !== 0) throw new ApiError(body.code, body.message);
  return body.data;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${SITE.apiBase}${path}`, {
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...authHeaders(),
      ...init.headers,
    },
  });
  return parseResult<T>(res);
}

/** fetch 不提供上传进度，改用 XHR 的 upload.onprogress；错误仍走 parseResult 统一口径 */
export function uploadWithProgress<T>(
  path: string,
  file: File,
  onProgress?: (pct: number, loaded: number, total: number) => void,
  fields?: Record<string, string>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SITE.apiBase}${path}`);
    Object.entries(authHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100), e.loaded, e.total);
    };
    xhr.onload = () => {
      const res = new Response(xhr.responseText, {
        status: xhr.status,
        headers: { 'Content-Type': xhr.getResponseHeader('Content-Type') ?? '' },
      });
      parseResult<T>(res).then(resolve, reject);
    };
    xhr.onerror = () => reject(new ApiError(0, '网络中断，上传未完成'));
    xhr.onabort = () => reject(new ApiError(0, '上传已取消'));
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(fields ?? {}).forEach(([k, v]) => fd.append(k, v));
    xhr.send(fd);
  });
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  put: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  del: <T>(p: string) => request<T>(p, { method: 'DELETE' }),
};
