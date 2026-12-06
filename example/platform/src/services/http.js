import { Global } from '../engine/clay.js';

const DEFAULT_TIMEOUT_MS = 10000;

/**
 * 统一相对路径 HTTP 客户端（通过 Vite /api 代理访问 NestJS 后端，绝不硬编码 localhost）
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const token = Global.get('authToken');
  const reqHeaders = {
    Accept: 'application/json',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const msg =
        (payload && typeof payload === 'object' && payload.message) ||
        `请求失败 (HTTP ${res.status})`;
      const err = new Error(Array.isArray(msg) ? msg.join('；') : String(msg));
      err.statusCode = res.status;
      err.payload = payload;
      throw err;
    }

    return payload && typeof payload === 'object' && 'data' in payload ? payload : { success: true, data: payload };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('网络请求超时，请检查后端服务状态后重试');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}
