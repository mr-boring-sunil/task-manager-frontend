import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Topbar } from '../../components/layout/Topbar';
import { SettingsPage } from '../../pages/SettingsPage';
import { BackendProvider } from '../../context/BackendContext';
import { MetricsProvider } from '../../context/MetricsContext';

vi.mock('../../context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => ({
    user: { id: 1, username: 'admin', role: 'admin', permissions: [] },
    role: 'admin',
    permissions: [],
    isAuthenticated: false,
    isLoading: false,
    selectedDevice: null,
    hasPermission: () => true,
    login: vi.fn(),
    logout: vi.fn(),
    selectDevice: vi.fn(),
    clearDevice: vi.fn(),
    checkSession: vi.fn().mockResolvedValue(false),
  }),
}));

const renderTopbarAt = (route: string, extraChild?: React.ReactNode) => {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <BackendProvider>
        <MetricsProvider>
          <Topbar onToggleSidebar={vi.fn()} />
          {extraChild}
        </MetricsProvider>
      </BackendProvider>
    </MemoryRouter>
  );
};

describe('Topbar Page Metadata', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it.each([
    ['/', 'System Overview', 'Real-time Raspberry Pi hardware telemetry and health'],
    ['/processes', 'Linux Process Manager', 'Inspect, filter, schedule, and safely control host processes'],
    ['/performance', 'Hardware Performance & Telemetry', 'Detailed Linux kernel metrics, per-core load, and hardware counters'],
    ['/storage', 'Storage & Mounted Filesystems', 'Capacity, mount points, and partition utilization on Raspberry Pi'],
    ['/network', 'Network Interfaces & Traffic', 'Live bandwidth transfer rates and packet counters per interface'],
    ['/bluetooth', 'Bluetooth Management', 'Search for, pair, connect, and transfer files with nearby Bluetooth devices'],
    ['/settings', 'Dashboard Settings', 'Customize telemetry streaming, host connection, and process management preferences'],
  ])('renders canonical title and subtitle for %s', (route, title, subtitle) => {
    renderTopbarAt(route);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(subtitle)).toBeInTheDocument();
  });

  it('renders Dashboard Settings only once when Topbar and SettingsPage are rendered together', () => {
    renderTopbarAt('/settings', <SettingsPage />);

    expect(screen.getAllByText('Dashboard Settings')).toHaveLength(1);
    expect(
      screen.getAllByText('Customize telemetry streaming, host connection, and process management preferences')
    ).toHaveLength(1);
  });
});
