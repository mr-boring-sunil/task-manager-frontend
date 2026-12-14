/**
 * Raspberry Pi Device Discovery Service
 * Scans local network via Vite LAN discovery endpoint + candidate hostnames,
 * verifies backend /health endpoints, deduplicates nodes, and manages selection.
 * Raspberry Pi Task Manager — Dashboard
 */

import { DiscoveredDevice } from '../types/auth';

const KNOWN_CANDIDATE_HOSTS = [
  'task-manager',
  'task-manager2',
  'raspberrypi',
  'localhost',
  '127.0.0.1',
];

const DEFAULT_PORT = 5000;
const TIMEOUT_MS = 2500;
const SELECTED_DEVICE_KEY = 'rpi_taskmgr_selected_device';
const RECENT_DEVICES_KEY = 'rpi_taskmgr_recent_devices';

const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function normalizeHost(host: string): string {
  return host
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/\.+$/, '')
    .replace(/\.local$/i, '');
}

function isIpOrLocalhost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || IPV4_REGEX.test(host);
}

interface ProbeResult {
  healthy: boolean;
  uptime?: number;
  hostname?: string;
  nodeId?: string;
  error?: string;
}

interface LanDiscoveryEntry {
  host: string;
  ip?: string;
  hostname?: string;
  nodeId?: string;
  port?: number;
  uptime?: number;
}

export class DeviceDiscoveryService {
  /**
   * Probe an endpoint URL with GET /health
   */
  async probeEndpoint(url: string, timeout = TIMEOUT_MS): Promise<ProbeResult> {
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const healthUrl = `${cleanUrl}/health`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) {
        return { healthy: false, error: `HTTP ${res.status}` };
      }

      const json = await res.json();
      if (json.success === true && json.data && json.data.status === 'healthy') {
        const hostname = json.data.hostname ? normalizeHost(String(json.data.hostname)) : undefined;
        const nodeId = json.data.nodeId ? String(json.data.nodeId) : hostname;
        return {
          healthy: true,
          uptime: json.data.uptime,
          hostname,
          nodeId,
        };
      }

      return { healthy: false, error: 'Invalid health signature' };
    } catch (err: any) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        return { healthy: false, error: 'Connection timed out' };
      }
      return { healthy: false, error: err.message || 'Host unreachable' };
    }
  }

  /**
   * Ask the local dev/preview server middleware to scan LAN/mDNS for any Task Manager nodes.
   * Gracefully returns [] if running in static hosting where /__discover is unavailable.
   */
  async scanLanNetwork(): Promise<LanDiscoveryEntry[]> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return [];
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    try {
      const res = await fetch('/__discover', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return [];
      const json = await res.json();
      if (json?.success && Array.isArray(json.devices)) {
        return json.devices;
      }
      return [];
    } catch {
      clearTimeout(timer);
      return [];
    }
  }

  /**
   * Discover available Raspberry Pi devices on local network / known hostnames
   */
  async discoverDevices(): Promise<DiscoveredDevice[]> {
    const candidates = new Map<string, { host: string; port: number; prechecked?: LanDiscoveryEntry }>();

    const addCandidate = (rawHost: string, port = DEFAULT_PORT, prechecked?: LanDiscoveryEntry) => {
      const clean = normalizeHost(rawHost);
      if (!clean) return;
      const key = `${clean.toLowerCase()}:${port}`;
      if (!candidates.has(key)) {
        candidates.set(key, { host: clean, port, prechecked });
      }
    };

    // 1. Add current window origin if available
    if (typeof window !== 'undefined' && window.location.hostname) {
      addCandidate(window.location.hostname, DEFAULT_PORT);
    }

    // 2. Add standard known hostnames (without .local duplicates)
    KNOWN_CANDIDATE_HOSTS.forEach((host) => {
      addCandidate(host, DEFAULT_PORT);
    });

    // 3. Add previously connected custom devices (normalized without .local)
    const recent = this.getRecentDevices();
    recent.forEach((d) => {
      addCandidate(d.host, d.port || DEFAULT_PORT);
    });

    // 4. Scan active LAN/mDNS for any newly added Raspberry Pi hosts
    const lanHosts = await this.scanLanNetwork();
    lanHosts.forEach((entry) => {
      if (entry?.host) {
        addCandidate(entry.host, entry.port || DEFAULT_PORT, entry);
      }
    });

    const probePromises = Array.from(candidates.values()).map(
      async ({ host, port, prechecked }): Promise<DiscoveredDevice> => {
        const url = `http://${host}:${port}`;
        const check = await this.probeEndpoint(url);

        const resolvedHostname = check.hostname || (prechecked?.hostname ? normalizeHost(prechecked.hostname) : undefined);
        const resolvedNodeId = check.nodeId || prechecked?.nodeId || resolvedHostname;

        const displayName =
          host === 'localhost' || host === '127.0.0.1'
            ? resolvedHostname
              ? `Local SBC (${resolvedHostname})`
              : 'Local SBC Server'
            : resolvedHostname
            ? `Raspberry Pi (${resolvedHostname})`
            : host.includes('task-manager')
            ? 'Task Manager SBC'
            : 'Raspberry Pi SBC';

        return {
          id: `dev_${host}_${port}`,
          name: displayName,
          host,
          port,
          url,
          status: check.healthy ? 'online' : 'offline',
          uptime: check.uptime,
          hostname: resolvedHostname,
          nodeId: resolvedNodeId,
          lastSeen: check.healthy ? new Date() : undefined,
          error: check.error,
        };
      }
    );

    const results = await Promise.all(probePromises);

    // Deduplicate online devices representing the same physical node (e.g., IP vs hostname vs localhost)
    const dedupedOnline = new Map<string, DiscoveredDevice>();
    const offlineDevices: DiscoveredDevice[] = [];

    for (const dev of results) {
      if (dev.status !== 'online') {
        offlineDevices.push(dev);
        continue;
      }

      const identityKey = `${(dev.nodeId || dev.hostname || dev.host).toLowerCase()}:${dev.port}`;
      const existing = dedupedOnline.get(identityKey);
      if (!existing) {
        dedupedOnline.set(identityKey, dev);
      } else {
        // Prefer named LAN hostname over raw IP or localhost/127.0.0.1
        const existingIsGeneric = isIpOrLocalhost(existing.host);
        const currentIsGeneric = isIpOrLocalhost(dev.host);
        if (existingIsGeneric && !currentIsGeneric) {
          dedupedOnline.set(identityKey, dev);
        } else if (existing.host === '127.0.0.1' && dev.host === 'localhost') {
          dedupedOnline.set(identityKey, dev);
        }
      }
    }

    return [...Array.from(dedupedOnline.values()), ...offlineDevices];
  }

  /**
   * Verify single custom device host and port
   */
  async verifyCustomDevice(host: string, port = DEFAULT_PORT): Promise<DiscoveredDevice> {
    const cleanHost = normalizeHost(host);
    const cleanPort = port || DEFAULT_PORT;
    const url = `http://${cleanHost}:${cleanPort}`;

    const check = await this.probeEndpoint(url, 4000);
    const resolvedHostname = check.hostname;

    const device: DiscoveredDevice = {
      id: `dev_${cleanHost}_${cleanPort}`,
      name: resolvedHostname ? `Raspberry Pi (${resolvedHostname})` : `Raspberry Pi (${cleanHost})`,
      host: cleanHost,
      port: cleanPort,
      url,
      status: check.healthy ? 'online' : 'offline',
      uptime: check.uptime,
      hostname: resolvedHostname,
      nodeId: check.nodeId,
      lastSeen: check.healthy ? new Date() : undefined,
      error: check.error,
    };

    if (check.healthy) {
      this.saveRecentDevice(device);
    }

    return device;
  }

  /**
   * Get currently selected device from localStorage (strictly non-sensitive)
   */
  getSelectedDevice(): DiscoveredDevice | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(SELECTED_DEVICE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  /**
   * Save selected device
   */
  setSelectedDevice(device: DiscoveredDevice): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(
      SELECTED_DEVICE_KEY,
      JSON.stringify({
        id: device.id,
        name: device.name,
        host: device.host,
        port: device.port,
        url: device.url,
        hostname: device.hostname,
        nodeId: device.nodeId,
      })
    );
    this.saveRecentDevice(device);
  }

  /**
   * Clear selected device
   */
  clearSelectedDevice(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(SELECTED_DEVICE_KEY);
  }

  /**
   * Get recently connected devices
   */
  getRecentDevices(): DiscoveredDevice[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(RECENT_DEVICES_KEY);
      if (!raw) return [];
      const parsed: DiscoveredDevice[] = JSON.parse(raw);
      return parsed.map((d) => {
        const cleanHost = normalizeHost(d.host || '');
        const cleanPort = d.port || DEFAULT_PORT;
        return {
          ...d,
          host: cleanHost,
          port: cleanPort,
          url: `http://${cleanHost}:${cleanPort}`,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Add to recent devices list
   */
  private saveRecentDevice(device: DiscoveredDevice): void {
    if (typeof window === 'undefined') return;
    try {
      const cleanHost = normalizeHost(device.host);
      const cleanPort = device.port || DEFAULT_PORT;
      const recent = this.getRecentDevices().filter(
        (d) =>
          !(normalizeHost(d.host).toLowerCase() === cleanHost.toLowerCase() && d.port === cleanPort) &&
          !(device.nodeId && d.nodeId && d.nodeId === device.nodeId && d.port === cleanPort)
      );
      recent.unshift({
        id: `dev_${cleanHost}_${cleanPort}`,
        name: device.name,
        host: cleanHost,
        port: cleanPort,
        url: `http://${cleanHost}:${cleanPort}`,
        status: device.status,
        hostname: device.hostname,
        nodeId: device.nodeId,
      });
      localStorage.setItem(RECENT_DEVICES_KEY, JSON.stringify(recent.slice(0, 5)));
    } catch {}
  }
}

export const deviceDiscoveryService = new DeviceDiscoveryService();
