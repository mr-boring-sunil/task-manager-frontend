import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { CpuChart } from '../../components/charts/CpuChart';
import { MemoryChart } from '../../components/charts/MemoryChart';
import { NetworkChart } from '../../components/charts/NetworkChart';
import { TemperatureChart } from '../../components/charts/TemperatureChart';
import { BackendProvider } from '../../context/BackendContext';
import { MetricsProvider, useMetrics } from '../../context/MetricsContext';
import { metricsService } from '../../services/metricsService';
import { healthService } from '../../services/healthService';
import { PerformanceSample } from '../../types/metrics';

vi.mock('../../services/metricsService', () => ({
  metricsService: {
    getOverview: vi.fn(),
    getHistory: vi.fn(),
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

const sampleHistory: PerformanceSample[] = [
  {
    timestamp: 1000,
    timeStr: '10:00:01',
    cpu: 12.0,
    memory: 42.5,
    temperature: 48.2,
    networkRxBytesPerSec: 1200,
    networkTxBytesPerSec: 400,
  },
  {
    timestamp: 2000,
    timeStr: '10:00:02',
    cpu: 24.6,
    memory: 44.0,
    temperature: 49.8,
    networkRxBytesPerSec: 5400,
    networkTxBytesPerSec: 900,
  },
  {
    timestamp: 3000,
    timeStr: '10:00:03',
    cpu: 18.4,
    memory: 43.2,
    temperature: 49.0,
    networkRxBytesPerSec: 2600,
    networkTxBytesPerSec: 650,
  },
];

const HistoryProbe = () => {
  const { history } = useMetrics();
  return <div data-testid="sample-count">{history.length}</div>;
};

describe('Trading-Style Telemetry Charts & History Pipeline', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('CpuChart renders Low/Avg/H ticker stats, delta badge, and Auto/Fixed scale toggle', () => {
    render(<CpuChart data={sampleHistory} />);

    expect(screen.getByText('12.0%')).toBeInTheDocument(); // Low
    expect(screen.getByText('18.3%')).toBeInTheDocument(); // Avg
    expect(screen.getByText('24.6%')).toBeInTheDocument(); // High
    expect(screen.getByText(/▲ \+6\.4%/)).toBeInTheDocument(); // Delta 18.4 - 12.0

    const scaleBtn = screen.getByRole('button', { name: /Scale: Auto/i });
    fireEvent.click(scaleBtn);
    expect(screen.getByRole('button', { name: /Scale: Fixed/i })).toBeInTheDocument();
  });

  it('MemoryChart, TemperatureChart, and NetworkChart render multi-point ticker stats', () => {
    const { rerender } = render(<MemoryChart data={sampleHistory} />);
    expect(screen.getByText('42.5%')).toBeInTheDocument();
    expect(screen.getByText('44.0%')).toBeInTheDocument();

    rerender(<TemperatureChart data={sampleHistory} isAvailable={true} unit="celsius" />);
    expect(screen.getByText('48.2 °C')).toBeInTheDocument();
    expect(screen.getByText('49.8 °C')).toBeInTheDocument();

    rerender(<NetworkChart data={sampleHistory} />);
    expect(screen.getByText(/RX Peak:/i)).toBeInTheDocument();
    expect(screen.getByText(/TX Peak:/i)).toBeInTheDocument();
  });

  it('MetricsContext hydrates multi-point history from backend /metrics/history', async () => {
    const now = Date.now();
    vi.mocked(healthService.checkHealth).mockResolvedValue({
      status: 'ok',
      timestamp: new Date(now).toISOString(),
      uptime: 50,
    } as any);

    vi.mocked(metricsService.getHistory).mockResolvedValue([
      { timestamp: now - 3000, cpu: 10, memory: 40, temperature: 45, networkRxBytesPerSec: 100, networkTxBytesPerSec: 50 },
      { timestamp: now - 2000, cpu: 22, memory: 41, temperature: 46, networkRxBytesPerSec: 500, networkTxBytesPerSec: 80 },
      { timestamp: now - 1000, cpu: 15, memory: 40.5, temperature: 45.5, networkRxBytesPerSec: 250, networkTxBytesPerSec: 60 },
    ]);

    vi.mocked(metricsService.getOverview).mockResolvedValue({
      cpuUtilization: 19,
      totalRam: 1000,
      usedRam: 410,
      availableRam: 590,
      ramUtilizationPercentage: 41,
      diskTotal: 1000,
      diskUsed: 400,
      diskAvailable: 600,
      diskUtilizationPercentage: 40,
      cpuTemperature: 46.2,
      cpuTemperatureStatus: 'available',
      systemUptime: 50,
      networkRxBytesPerSec: 300,
      networkTxBytesPerSec: 70,
    });

    await act(async () => {
      render(
        <BackendProvider>
          <MetricsProvider>
            <HistoryProbe />
          </MetricsProvider>
        </BackendProvider>
      );
    });

    await waitFor(() => {
      expect(Number(screen.getByTestId('sample-count').textContent)).toBeGreaterThanOrEqual(3);
    });
  });
});
