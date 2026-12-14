import { describe, it, expect, beforeEach, vi } from 'vitest';
import { deviceDiscoveryService, normalizeHost } from '../../services/deviceDiscoveryService';

describe('Device Discovery Service Unit Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('probes healthy endpoint and returns status and uptime', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          message: 'Engine healthy',
          data: { status: 'healthy', uptime: 12345.6 },
        }),
    });
    globalThis.fetch = mockFetch;

    const probe = await deviceDiscoveryService.probeEndpoint('http://localhost:5000');
    expect(probe.healthy).toBe(true);
    expect(probe.uptime).toBe(12345.6);
  });

  it('rejects endpoint when health check returns non-healthy or error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });
    globalThis.fetch = mockFetch;

    const probe = await deviceDiscoveryService.probeEndpoint('http://offline-device:5000');
    expect(probe.healthy).toBe(false);
  });

  it('handles network error or abort gracefully', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
    globalThis.fetch = mockFetch;

    const probe = await deviceDiscoveryService.probeEndpoint('http://unreachable:5000');
    expect(probe.healthy).toBe(false);
  });

  it('manages selected device in localStorage without storing secrets', () => {
    expect(deviceDiscoveryService.getSelectedDevice()).toBeNull();

    const device = {
      id: 'dev_taskmgr_5000',
      name: 'Raspberry Pi 4B',
      host: 'task-manager.local',
      port: 5000,
      url: 'http://task-manager.local:5000',
      status: 'online' as const,
    };

    deviceDiscoveryService.setSelectedDevice(device);

    const saved = deviceDiscoveryService.getSelectedDevice();
    expect(saved).toBeDefined();
    expect(saved?.host).toBe('task-manager.local');
    expect(saved?.port).toBe(5000);
    // Ensure no password or secret fields exist
    expect((saved as any).password).toBeUndefined();
    expect((saved as any).token).toBeUndefined();

    deviceDiscoveryService.clearSelectedDevice();
    expect(deviceDiscoveryService.getSelectedDevice()).toBeNull();
  });

  it('strips .local suffix and deduplicates LAN-discovered devices sharing the same nodeId', async () => {
    expect(normalizeHost('task-manager2.local')).toBe('task-manager2');
    expect(normalizeHost('http://rpi-3.local/')).toBe('rpi-3');

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/__discover') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              devices: [
                {
                  host: '10.185.233.172',
                  ip: '10.185.233.172',
                  hostname: 'task-manager2',
                  nodeId: 'node-abc-123',
                  port: 5000,
                },
                {
                  host: '10.185.233.199',
                  ip: '10.185.233.199',
                  hostname: 'new-pi',
                  nodeId: 'node-new-456',
                  port: 5000,
                },
              ],
            }),
        });
      }

      if (url === 'http://task-manager2:5000/health' || url === 'http://10.185.233.172:5000/health') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: { status: 'healthy', uptime: 120, hostname: 'task-manager2', nodeId: 'node-abc-123' },
            }),
        });
      }

      if (url === 'http://10.185.233.199:5000/health') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              data: { status: 'healthy', uptime: 45, hostname: 'new-pi', nodeId: 'node-new-456' },
            }),
        });
      }

      return Promise.reject(new Error('Host unreachable'));
    });

    globalThis.fetch = mockFetch;

    const results = await deviceDiscoveryService.discoverDevices();
    const online = results.filter((d) => d.status === 'online');

    // task-manager2 and 10.185.233.172 deduplicated into single entry preferring bare hostname;
    // newly scanned 10.185.233.199 (new-pi) included; no .local hosts probed.
    expect(online).toHaveLength(2);
    expect(online.map((d) => d.host)).toEqual(['task-manager2', '10.185.233.199']);
    expect(results.some((d) => d.host.endsWith('.local'))).toBe(false);
  });
});
