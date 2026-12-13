import { describe, it, expect, beforeEach, vi } from 'vitest';
import { apiClient } from '../../services/apiClient';
import { streamManager } from '../../services/streamService';

describe('Security Regression: Browser Token, CSRF & SSE Ticket Handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    streamManager.disconnectAll();
    apiClient.setBaseUrl('http://localhost:5000');
    apiClient.setAuthCredentials(null);
    apiClient.setCsrfToken(null);
  });

  it('never persists auth tokens in localStorage and clears credentials on 401', async () => {
    apiClient.setAuthCredentials('session_secret_abc', 'bearer');

    expect(localStorage.getItem('rpi_taskmgr_api_token')).toBeNull();
    expect(sessionStorage.getItem('rpi_taskmgr_api_token')).toBe('session_secret_abc');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: () => Promise.resolve(JSON.stringify({ success: false, message: 'Expired', error: { code: 'UNAUTHORIZED' } })),
    });
    globalThis.fetch = mockFetch;

    await expect(apiClient.get('/api/v1/metrics/overview')).rejects.toThrow();
    expect(apiClient.getAuthCredentials().token).toBeNull();
    expect(sessionStorage.getItem('rpi_taskmgr_api_token')).toBeNull();
  });

  it('sends CSRF token from cookie fallback on mutating requests', async () => {
    document.cookie = 'taskmgr_csrf=cookie_csrf_xyz; path=/';

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(JSON.stringify({ success: true, data: {} })),
    });
    globalThis.fetch = mockFetch;

    await apiClient.post('/api/v1/processes', { command: 'node' });

    const headers = mockFetch.mock.calls[0][1].headers;
    expect(headers.get('x-csrf-token')).toBe('cookie_csrf_xyz');
  });

  it('exchanges bearer token for single-use stream ticket instead of placing raw token in SSE URL', async () => {
    apiClient.setAuthCredentials('long_lived_bearer_token', 'bearer');

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'ok',
      data: { ticket: 'single_use_ticket_999', expiresIn: 30 },
      timestamp: new Date().toISOString(),
    });

    const urls: string[] = [];
    const OrigES = globalThis.EventSource;
    globalThis.EventSource = class MockEventSource {
      constructor(url: string) {
        urls.push(url);
      }
      addEventListener() {}
      close() {}
    } as any;

    try {
      const unsub = streamManager.subscribe('metrics', {
        id: 'sec-test-sub',
        onData: () => {},
      });

      await new Promise((r) => setTimeout(r, 20));

      expect(postSpy).toHaveBeenCalledWith('/api/v1/auth/stream-ticket');
      expect(urls.length).toBe(1);
      expect(urls[0]).toContain('ticket=single_use_ticket_999');
      expect(urls[0]).not.toContain('long_lived_bearer_token');
      expect(urls[0]).not.toContain('apiKey=');

      unsub();
    } finally {
      globalThis.EventSource = OrigES;
    }
  });
});
