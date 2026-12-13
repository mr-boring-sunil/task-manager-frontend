import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TemperatureCard } from '../../components/metrics/TemperatureCard';
import { OverviewPage } from '../../pages/OverviewPage';
import { PerformancePage } from '../../pages/PerformancePage';
import { SettingsPage } from '../../pages/SettingsPage';
import { AuthProvider } from '../../context/AuthContext';
import { BackendProvider } from '../../context/BackendContext';
import { MetricsProvider } from '../../context/MetricsContext';
import { metricsService } from '../../services/metricsService';
import { healthService } from '../../services/healthService';

vi.mock('../../services/metricsService', () => ({
  metricsService: {
    getOverview: vi.fn(),
    getCpu: vi.fn(),
    getMemory: vi.fn(),
    getDisk: vi.fn(),
    getNetwork: vi.fn(),
    getTemperature: vi.fn(),
  },
}));

vi.mock('../../services/healthService', () => ({
  healthService: {
    checkHealth: vi.fn(),
    getStreamStatus: vi.fn(),
  },
}));

vi.mock('../../context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => ({
    user: { id: 1, username: 'admin', role: 'admin', permissions: [] },
    role: 'admin',
    permissions: [],
    isAuthenticated: true,
    isLoading: false,
    selectedDevice: null,
    hasPermission: () => true,
    login: vi.fn(),
    logout: vi.fn(),
    selectDevice: vi.fn(),
    clearDevice: vi.fn(),
    checkSession: vi.fn().mockResolvedValue(true),
  }),
}));

const renderWithProviders = (ui: React.ReactElement, initialEntries: string[] = ['/']) => {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <BackendProvider>
          <MetricsProvider>{ui}</MetricsProvider>
        </BackendProvider>
      </AuthProvider>
    </MemoryRouter>
  );
};

describe('Temperature Unit Consistency Across Settings, Overview, and Performance', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();

    vi.mocked(healthService.checkHealth).mockResolvedValue({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: 100,
    } as any);

    vi.mocked(metricsService.getOverview).mockResolvedValue({
      cpuUtilization: 12.5,
      totalRam: 1000000000,
      usedRam: 500000000,
      availableRam: 500000000,
      ramUtilizationPercentage: 50,
      diskTotal: 10000000000,
      diskUsed: 4000000000,
      diskAvailable: 6000000000,
      diskUtilizationPercentage: 40,
      cpuTemperature: 50,
      cpuTemperatureStatus: 'available',
      systemUptime: 3600,
    });

    vi.mocked(metricsService.getCpu).mockResolvedValue({
      overallCpuUtilization: 12.5,
      perCoreUtilization: [{ core: 0, load: 12.5 }],
      cpuModel: 'ARM Cortex-A53',
      cores: 4,
      frequencyGhz: 1.2,
    });

    vi.mocked(metricsService.getMemory).mockResolvedValue({
      total: 1000000000,
      used: 500000000,
      free: 200000000,
      available: 500000000,
      swap: { total: 100000000, used: 0, free: 100000000 },
    });

    vi.mocked(metricsService.getDisk).mockResolvedValue([]);
    vi.mocked(metricsService.getNetwork).mockResolvedValue([]);
    vi.mocked(metricsService.getTemperature).mockResolvedValue({
      celsius: 50,
      status: 'available',
    });
  });

  it('TemperatureCard respects celsius and fahrenheit preferences', () => {
    localStorage.setItem('rpi_taskmgr_temp_unit', 'celsius');
    const { rerender } = render(
      <TemperatureCard celsius={50} status="available" />
    );
    expect(screen.getByText('50.0 °C')).toBeInTheDocument();
    expect(screen.getByText('< 70.0 °C')).toBeInTheDocument();

    localStorage.setItem('rpi_taskmgr_temp_unit', 'fahrenheit');
    rerender(<TemperatureCard celsius={50} status="available" />);
    expect(screen.getByText('122.0 °F')).toBeInTheDocument();
    expect(screen.getByText('< 158.0 °F')).toBeInTheDocument();
  });

  it('OverviewPage displays temperatures in Fahrenheit when set in Settings', async () => {
    renderWithProviders(
      <>
        <SettingsPage />
        <OverviewPage />
      </>
    );

    await waitFor(() => {
      expect(screen.getAllByText('50.0 °C').length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getByText('Fahrenheit (°F)'));

    await waitFor(() => {
      // TemperatureCard, CPU Core Temperature chart header, and chart Low/Avg/High ticker all update to °F
      expect(screen.getAllByText('122.0 °F').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('< 158.0 °F')).toBeInTheDocument();
      expect(screen.queryByText('50.0 °C')).not.toBeInTheDocument();
    });
  });

  it('PerformancePage thermal tab displays Core Temp and thresholds in Fahrenheit when set', async () => {
    localStorage.setItem('rpi_taskmgr_temp_unit', 'fahrenheit');

    renderWithProviders(<PerformancePage />, ['/performance?tab=temperature']);

    await waitFor(() => {
      expect(screen.getAllByText('122.0 °F').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Normal: < 149.0 °F')).toBeInTheDocument();
      expect(screen.getByText('Warm: 149.0 - 175.8 °F')).toBeInTheDocument();
      expect(screen.getByText(/Throttling:.*176\.0 °F/)).toBeInTheDocument();
    });
  });
});
