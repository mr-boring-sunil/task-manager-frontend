import { ApiResponse, ApiErrorResponse, ErrorCode } from '../types/api';
import { mapBackendError } from '../utils/errorMapper';

export class ApiClientError extends Error {
  statusCode: number;
  code: ErrorCode | string;
  details: any;

  constructor(message: string, statusCode = 500, code: string = 'INTERNAL_ERROR', details: any = null) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

// Storage keys
const BASE_URL_STORAGE_KEY = 'rpi_taskmgr_base_url';
const API_TOKEN_STORAGE_KEY = 'rpi_taskmgr_api_token';
const AUTH_TYPE_STORAGE_KEY = 'rpi_taskmgr_auth_type'; // 'apiKey' | 'bearer'
const SELECTED_DEVICE_KEY = 'rpi_taskmgr_selected_device';

export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private authType: 'apiKey' | 'bearer' = 'apiKey';
  private csrfToken: string | null = null;
  private defaultTimeout = 10000;
  private unauthorizedListeners: Array<() => void> = [];

  constructor() {
    let savedUrl: string | null = null;
    let savedToken: string | null = null;
    let savedAuthType: 'apiKey' | 'bearer' = 'apiKey';

    if (typeof window !== 'undefined') {
      try {
        const rawDevice = localStorage.getItem(SELECTED_DEVICE_KEY);
        if (rawDevice) {
          const parsed = JSON.parse(rawDevice);
          if (parsed && parsed.url) {
            savedUrl = parsed.url;
          }
        }
      } catch (_) {}

      if (!savedUrl) {
        savedUrl = localStorage.getItem(BASE_URL_STORAGE_KEY) || sessionStorage.getItem(BASE_URL_STORAGE_KEY);
      }

      // Never persist long-lived tokens in localStorage; clean up any legacy entries
      try {
        localStorage.removeItem(API_TOKEN_STORAGE_KEY);
        localStorage.removeItem(AUTH_TYPE_STORAGE_KEY);
      } catch (_) {}

      savedToken = sessionStorage.getItem(API_TOKEN_STORAGE_KEY);
      savedAuthType = (sessionStorage.getItem(AUTH_TYPE_STORAGE_KEY) || 'apiKey') as any;

      if (!savedUrl && window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        savedUrl = `http://${window.location.hostname}:5000`;
      }
    }

    this.baseUrl = (savedUrl || 'http://localhost:5000').trim().replace(/\/+$/, '');
    this.token = savedToken || null;
    this.authType = savedAuthType;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setBaseUrl(url: string): void {
    if (!url) return;
    // Strip trailing slashes
    this.baseUrl = url.trim().replace(/\/+$/, '');
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(BASE_URL_STORAGE_KEY, this.baseUrl);
        sessionStorage.setItem(BASE_URL_STORAGE_KEY, this.baseUrl);
      } catch (_) {}
    }
  }

  public getAuthCredentials(): { token: string | null; authType: 'apiKey' | 'bearer' } {
    return { token: this.token, authType: this.authType };
  }

  public setAuthCredentials(token: string | null, authType: 'apiKey' | 'bearer' = 'apiKey'): void {
    this.token = token && token.trim() ? token.trim() : null;
    this.authType = authType;

    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(API_TOKEN_STORAGE_KEY);
        localStorage.removeItem(AUTH_TYPE_STORAGE_KEY);
        if (this.token) {
          sessionStorage.setItem(API_TOKEN_STORAGE_KEY, this.token);
          sessionStorage.setItem(AUTH_TYPE_STORAGE_KEY, this.authType);
        } else {
          sessionStorage.removeItem(API_TOKEN_STORAGE_KEY);
          sessionStorage.removeItem(AUTH_TYPE_STORAGE_KEY);
        }
      } catch (_) {}
    }
  }

  public setCsrfToken(csrf: string | null): void {
    this.csrfToken = csrf;
  }

  public getCsrfToken(): string | null {
    return this.csrfToken;
  }

  public onUnauthorized(listener: () => void): () => void {
    this.unauthorizedListeners.push(listener);
    return () => {
      this.unauthorizedListeners = this.unauthorizedListeners.filter((l) => l !== listener);
    };
  }

  private buildUrl(path: string): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${cleanPath}`;
  }

  private getHeaders(customHeaders: Record<string, string> = {}, method = 'GET'): Headers {
    const headers = new Headers();
    headers.set('Accept', 'application/json');

    if (this.token) {
      if (this.authType === 'apiKey') {
        headers.set('x-api-key', this.token);
      } else {
        headers.set('Authorization', `Bearer ${this.token}`);
      }
    }

    const effectiveCsrf = this.csrfToken || this.readCsrfCookie();
    if (effectiveCsrf && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method.toUpperCase())) {
      headers.set('x-csrf-token', effectiveCsrf);
    }

    Object.entries(customHeaders).forEach(([k, v]) => {
      headers.set(k, v);
    });

    return headers;
  }

  private readCsrfCookie(): string | null {
    if (typeof document === 'undefined' || !document.cookie) return null;
    const match = document.cookie.match(/(?:^|;\s*)taskmgr_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  public async download(path: string): Promise<Blob> {
    const response = await fetch(this.buildUrl(path), {
      headers: this.getHeaders(),
      credentials: 'include',
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.message || `Download failed (HTTP ${response.status})`);
    }
    return response.blob();
  }

  public async request<T = any>(
    path: string,
    options: RequestInit = {},
    timeoutMs: number = this.defaultTimeout
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const method = (options.method || 'GET').toUpperCase();
    const url = this.buildUrl(path);
    const headers = this.getHeaders(options.headers as Record<string, string>, method);

    if (options.body && typeof options.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include', // Ensure session cookies are sent across origins
        signal: controller.signal,
      });

      clearTimeout(timer);

      let json: any;
      const text = await response.text();
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        throw new ApiClientError(
          `Unexpected non-JSON response from backend (${response.status})`,
          response.status,
          'INTERNAL_ERROR'
        );
      }

      if (response.status === 401 && !path.includes('/auth/login') && !path.includes('/auth/session')) {
        // Clear stale credentials and trigger unauthorized listeners for session expiry / revocation
        this.csrfToken = null;
        this.setAuthCredentials(null);
        this.unauthorizedListeners.forEach((fn) => {
          try {
            fn();
          } catch (e) {}
        });
      }

      if (!response.ok) {
        const errorData = json as ApiErrorResponse;
        const code = errorData?.error?.code || 'INTERNAL_ERROR';
        const message = mapBackendError(code, errorData?.message || `Request failed with status ${response.status}`);
        const details: any = errorData?.error?.details && typeof errorData.error.details === 'object'
          ? { ...errorData.error.details }
          : errorData?.error?.details;
        const retryHeader = response.headers && typeof response.headers.get === 'function'
          ? response.headers.get('Retry-After')
          : null;
        if (retryHeader) {
          const parsedRetry = parseInt(retryHeader, 10);
          if (!Number.isNaN(parsedRetry)) {
            if (details && typeof details === 'object') {
              if (details.retryAfterSeconds === undefined) {
                details.retryAfterSeconds = parsedRetry;
              }
            } else {
              throw new ApiClientError(message, response.status, code, { retryAfterSeconds: parsedRetry });
            }
          }
        }
        throw new ApiClientError(message, response.status, code, details);
      }

      return json as ApiResponse<T>;
    } catch (err: any) {
      clearTimeout(timer);

      if (err instanceof ApiClientError) {
        throw err;
      }

      if (err.name === 'AbortError') {
        throw new ApiClientError(
          'Request timed out. The Raspberry Pi backend took too long to respond.',
          408,
          'TIMEOUT_ERROR'
        );
      }

      throw new ApiClientError(
        'Unable to reach backend. Verify network connection and Raspberry Pi host address.',
        0,
        'NETWORK_ERROR',
        err.message
      );
    }
  }

  public get<T = any>(path: string, queryParams?: Record<string, any>): Promise<ApiResponse<T>> {
    let fullPath = path;
    if (queryParams) {
      const params = new URLSearchParams();
      Object.entries(queryParams).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          params.append(key, String(val));
        }
      });
      const queryString = params.toString();
      if (queryString) {
        fullPath += (fullPath.includes('?') ? '&' : '?') + queryString;
      }
    }
    return this.request<T>(fullPath, { method: 'GET' });
  }

  public post<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public patch<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public delete<T = any>(path: string, queryParams?: Record<string, any>): Promise<ApiResponse<T>> {
    let fullPath = path;
    if (queryParams) {
      const params = new URLSearchParams();
      Object.entries(queryParams).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          params.append(key, String(val));
        }
      });
      const queryString = params.toString();
      if (queryString) {
        fullPath += (fullPath.includes('?') ? '&' : '?') + queryString;
      }
    }
    return this.request<T>(fullPath, { method: 'DELETE' });
  }
}

// Export singleton instance
export const apiClient = new ApiClient();
