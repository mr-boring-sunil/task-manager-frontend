import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CreateProcessDialog } from '../../components/processes/CreateProcessDialog';
import { ActivityPanel } from '../../components/runs/ActivityPanel';
import { RunDetailsDrawer } from '../../components/runs/RunDetailsDrawer';
import { ProcessesPage } from '../../pages/ProcessesPage';
import { BluetoothPage } from '../../pages/BluetoothPage';
import { ApiClientError } from '../../services/apiClient';
import { runService } from '../../services/runService';
import { bluetoothService } from '../../services/bluetoothService';
import { processService } from '../../services/processService';
import { useRuns, useOptionalRuns } from '../../context/RunsContext';
import { useBluetooth } from '../../context/BluetoothContext';
import { useAuth } from '../../context/AuthContext';

vi.mock('../../services/runService', () => ({
  runService: {
    getSchedulerStatus: vi.fn(),
    createRun: vi.fn(),
    getRunDetails: vi.fn(),
    sendArtifactViaBluetooth: vi.fn(),
    deleteArtifact: vi.fn(),
  },
}));

vi.mock('../../services/bluetoothService', () => ({
  bluetoothService: {
    getReceivedFiles: vi.fn(),
    getTransferHistory: vi.fn(),
  },
}));

vi.mock('../../services/processService', () => ({
  processService: {
    listProcesses: vi.fn(),
    getProcess: vi.fn(),
  },
}));

vi.mock('../../hooks/useProcessesStream', () => ({
  useProcessesStream: () => ({ processes: [], pagination: null }),
}));

vi.mock('../../hooks/useProcessDetails', () => ({
  useProcessDetails: () => ({
    process: null,
    isLoading: false,
    error: null,
    refresh: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    actionLoading: null,
  }),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/RunsContext', () => ({
  useRuns: vi.fn(),
  useOptionalRuns: vi.fn(),
}));

vi.mock('../../context/BluetoothContext', () => ({
  useBluetooth: vi.fn(),
}));

vi.mock('../../context/MetricsContext', () => ({
  useMetrics: () => ({ alerts: [], dismissAlert: vi.fn() }),
}));

const READY_STATUS = {
  schedExtAvailable: true,
  schedExtAttached: true,
  tracepointsAvailable: true,
  btfAvailable: true,
  cgroupV2Available: true,
  kernelVersion: '6.12.10-rpi',
  arch: 'arm64',
  reason: null,
  defaultPolicy: 'linux-default' as const,
  executables: [
    { id: 'python3', label: 'python3', path: '/usr/bin/python3', supportsWorkingDirectory: true, supportsEnv: true },
    { id: 'node', label: 'node', path: '/usr/bin/node', supportsWorkingDirectory: true, supportsEnv: true },
  ],
  policies: [
    { id: 'linux-default' as const, label: 'Linux Default', origin: 'kernel' as const, originLabel: 'Kernel (SCHED_OTHER)', description: 'Normal Linux fair scheduler', available: true, unavailableReason: null },
    { id: 'fifo' as const, label: 'FIFO', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'Arrival-order FIFO', available: true, unavailableReason: null },
    { id: 'sjf' as const, label: 'SJF', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'Shortest job first', available: true, unavailableReason: null },
    { id: 'rr' as const, label: 'Round Robin', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: '5 ms time slice rotation', available: true, unavailableReason: null },
    { id: 'idle' as const, label: 'Idle', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'Dispatches when CPU is idle', available: true, unavailableReason: null },
  ],
};

describe('Unified Launch Panel & Runs Workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      hasPermission: () => true,
      isAuthenticated: true,
      user: { username: 'pi', role: 'admin' },
    } as any);
    vi.mocked(processService.listProcesses).mockResolvedValue({
      processes: [],
      pagination: { total: 0, page: 1, limit: 50, totalPages: 1, hasNextPage: false, hasPrevPage: false },
      users: ['pi'],
    });
    vi.mocked(bluetoothService.getReceivedFiles).mockResolvedValue([
      {
        name: 'netmon.py',
        path: '/home/pi/bluetooth-inbox/netmon.py',
        size: 512,
        modifiedAt: '2026-12-13T12:00:00.000Z',
        inConfiguredInbox: true,
        isSupportedScript: true,
        eligibleForRun: true,
        transferId: 'tx-bt-99',
        transferStatus: 'completed',
        deviceName: 'Pixel Phone',
      },
    ]);
    vi.mocked(bluetoothService.getTransferHistory).mockResolvedValue([]);
  });

  it('ProcessesPage -> Create Process launches executable with Round Robin, then reopens to launch received script with SJF', async () => {
    const fetchRuns = vi.fn();
    const openRunDetails = vi.fn();
    vi.mocked(useOptionalRuns).mockReturnValue({
      fetchRuns,
      openRunDetails,
    } as any);
    vi.mocked(runService.getSchedulerStatus).mockResolvedValue(READY_STATUS);
    vi.mocked(runService.createRun)
      .mockResolvedValueOnce({
        id: 'run_exec_rr',
        ownerUsername: 'pi',
        targetType: 'executable',
        executableId: 'node',
        sourceFilename: 'node',
        sourcePath: '/usr/bin/node',
        stagedPath: '/usr/bin/node',
        outputDir: '/var/lib/task-manager/runs/run_exec_rr/output',
        interpreter: '/usr/bin/node',
        arguments: ['-v'],
        policy: 'rr',
        policyOrigin: 'project-built',
        pid: 7001,
        state: 'Completed',
        exitCode: 0,
        exitSignal: null,
        failureReason: null,
        kernelVersion: '6.12.10-rpi',
        summary: null,
        createdAt: '2026-12-13T12:01:00.000Z',
        startedAt: '2026-12-13T12:01:00.000Z',
        endedAt: '2026-12-13T12:01:00.000Z',
        updatedAt: '2026-12-13T12:01:00.000Z',
      })
      .mockResolvedValueOnce({
        id: 'run_script_sjf',
        ownerUsername: 'pi',
        targetType: 'script',
        transferId: 'tx-bt-99',
        sourceFilename: 'netmon.py',
        sourcePath: '/home/pi/bluetooth-inbox/netmon.py',
        stagedPath: '/var/lib/task-manager/runs/run_script_sjf/input/netmon.py',
        outputDir: '/var/lib/task-manager/runs/run_script_sjf/output',
        interpreter: '/usr/bin/python3',
        arguments: ['--fast'],
        policy: 'sjf',
        policyOrigin: 'project-built',
        pid: 7002,
        state: 'Running',
        exitCode: null,
        exitSignal: null,
        failureReason: null,
        kernelVersion: '6.12.10-rpi',
        summary: null,
        createdAt: '2026-12-13T12:02:00.000Z',
        startedAt: '2026-12-13T12:02:00.000Z',
        endedAt: null,
        updatedAt: '2026-12-13T12:02:00.000Z',
      });

    render(
      <MemoryRouter>
        <ProcessesPage />
      </MemoryRouter>
    );

    // 1. Open Create Process -> select executable 'node' + Round Robin
    fireEvent.click(screen.getByRole('button', { name: /create process/i }));
    await screen.findByText(/netmon\.py/);
    expect(bluetoothService.getTransferHistory).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Run'), { target: { value: 'exec:node' } });
    fireEvent.click(screen.getByDisplayValue('rr'));
    fireEvent.change(screen.getByPlaceholderText('e.g. -m or --interval'), { target: { value: '-v' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^add$/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));

    await waitFor(() => {
      expect(runService.createRun).toHaveBeenNthCalledWith(1, {
        executableId: 'node',
        arguments: ['-v'],
        policy: 'rr',
        workingDirectory: undefined,
        env: undefined,
      });
      expect(fetchRuns).toHaveBeenCalledTimes(1);
    });

    // Close and reopen Create Process -> select received script + SJF
    fireEvent.click(screen.getByRole('button', { name: /^close$/i }));
    fireEvent.click(screen.getByRole('button', { name: /create process/i }));
    await screen.findByText(/netmon\.py/);

    fireEvent.change(screen.getByLabelText('Run'), {
      target: { value: 'script:/home/pi/bluetooth-inbox/netmon.py' },
    });
    expect(screen.getByText('/home/pi/bluetooth-inbox/netmon.py')).toBeInTheDocument();
    expect(screen.getByText('tx-bt-99')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('/home/pi or /tmp')).not.toBeInTheDocument();

    fireEvent.click(screen.getByDisplayValue('sjf'));
    fireEvent.change(screen.getByPlaceholderText('e.g. -m or --interval'), { target: { value: '--fast' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^add$/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));

    await waitFor(() => {
      expect(runService.createRun).toHaveBeenNthCalledWith(2, {
        filePath: '/home/pi/bluetooth-inbox/netmon.py',
        transferId: 'tx-bt-99',
        arguments: ['--fast'],
        policy: 'sjf',
      });
      expect(fetchRuns).toHaveBeenCalledTimes(2);
    });
  });

  it('stops after initial inbox request on empty inbox, 429, or network error, does not refetch on target/policy switch, and refreshes once on click', async () => {
    vi.mocked(runService.getSchedulerStatus).mockResolvedValue(READY_STATUS);

    // 1. Empty inbox: fetches once and stops
    vi.mocked(bluetoothService.getReceivedFiles).mockResolvedValueOnce([]);
    const { rerender } = render(<CreateProcessDialog isOpen={true} onClose={vi.fn()} />);

    await screen.findByText(/No eligible completed \.py or \.sh scripts/i);
    expect(bluetoothService.getReceivedFiles).toHaveBeenCalledTimes(1);
    expect(bluetoothService.getTransferHistory).not.toHaveBeenCalled();

    // Switching target or policy must NOT trigger inbox refetch
    fireEvent.change(screen.getByLabelText('Run'), { target: { value: 'exec:node' } });
    fireEvent.click(screen.getByDisplayValue('rr'));
    expect(bluetoothService.getReceivedFiles).toHaveBeenCalledTimes(1);

    // 2. Explicit refresh sends one request (simulate 429 with retryAfterSeconds)
    vi.mocked(bluetoothService.getReceivedFiles).mockRejectedValueOnce(
      new ApiClientError('Too many requests', 429, 'RATE_LIMIT_EXCEEDED', { retryAfterSeconds: 42 })
    );
    fireEvent.click(screen.getByRole('button', { name: /^refresh$/i }));
    await screen.findByText(/Retry in 42s/i);
    expect(bluetoothService.getReceivedFiles).toHaveBeenCalledTimes(2);
    // Executables remain usable despite 429 on inbox
    expect((screen.getByLabelText('Run') as HTMLSelectElement).value).toBe('exec:node');

    // 3. Reopen with ordinary network failure -> stops after 1 request
    vi.mocked(bluetoothService.getReceivedFiles).mockRejectedValueOnce(
      new ApiClientError('Network down', 0, 'NETWORK_ERROR')
    );
    rerender(<CreateProcessDialog isOpen={false} onClose={vi.fn()} />);
    rerender(<CreateProcessDialog isOpen={true} onClose={vi.fn()} />);
    await screen.findByText(/Network down/i);
    expect(bluetoothService.getReceivedFiles).toHaveBeenCalledTimes(3);
  });

  it('BluetoothPage Run this file opens the unified panel with script selected and all 5 policies visible', async () => {
    vi.mocked(useRuns).mockReturnValue({
      fetchRuns: vi.fn(),
      openRunDetails: vi.fn(),
    } as any);
    vi.mocked(useBluetooth).mockReturnValue({
      adapter: { address: '11:22:33:44:55:66', name: 'Pi', powered: true, discoverable: false, pairable: true },
      devices: [],
      pairedDevices: [],
      receivedFiles: [
        {
          name: 'netmon.py',
          path: '/home/pi/bluetooth-inbox/netmon.py',
          size: 512,
          modifiedAt: '2026-12-13T12:00:00.000Z',
          eligibleForRun: true,
          transferId: 'tx-bt-99',
          transferStatus: 'completed',
        },
      ],
      autoAccept: false,
      scanStatus: 'idle',
      scanError: null,
      adapterLoading: false,
      adapterError: null,
      fetchAdapterState: vi.fn(),
      fetchDevices: vi.fn(),
      fetchPairedDevices: vi.fn(),
      fetchReceivedFiles: vi.fn(),
      startScan: vi.fn(),
      setDiscoverable: vi.fn(),
      setAutoAccept: vi.fn(),
    } as any);
    vi.mocked(runService.getSchedulerStatus).mockResolvedValue({
      ...READY_STATUS,
      schedExtAvailable: false,
      reason: 'Kernel 6.6.51-rpi does not support sched_ext (Linux 6.12+ required)',
      policies: READY_STATUS.policies.map((p) =>
        p.id === 'linux-default'
          ? p
          : {
              ...p,
              available: false,
              unavailableReason: 'Kernel 6.6.51-rpi does not support sched_ext (Linux 6.12+ required)',
            }
      ),
    });

    render(
      <MemoryRouter>
        <BluetoothPage />
      </MemoryRouter>
    );

    const runButtons = await screen.findAllByRole('button', { name: /run this file/i });
    fireEvent.click(runButtons[0]);

    await screen.findByRole('dialog', { name: 'Create Process' });
    expect((screen.getByLabelText('Run') as HTMLSelectElement).value).toBe(
      'script:/home/pi/bluetooth-inbox/netmon.py'
    );
    expect((screen.getByDisplayValue('linux-default') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByDisplayValue('fifo') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByDisplayValue('sjf') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByDisplayValue('rr') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByDisplayValue('idle') as HTMLInputElement).disabled).toBe(true);
  });

  it('ActivityPanel displays Runs and Bluetooth tabs, Waiting for idle CPU, and opens Run Details on click', () => {
    const openRunDetails = vi.fn();
    vi.mocked(useRuns).mockReturnValue({
      runs: [
        {
          id: 'run_idle_1',
          ownerUsername: 'pi',
          sourceFilename: 'worker.sh',
          sourcePath: '/home/pi/bluetooth-inbox/worker.sh',
          stagedPath: '/tmp/worker.sh',
          outputDir: '/tmp/out',
          interpreter: '/bin/bash',
          arguments: [],
          policy: 'idle',
          policyOrigin: 'project-built',
          pid: 555,
          state: 'Running',
          activityStatus: 'Waiting for idle CPU',
          exitCode: null,
          exitSignal: null,
          failureReason: null,
          kernelVersion: '6.12.10',
          summary: null,
          createdAt: '2026-12-13T12:00:00.000Z',
          startedAt: '2026-12-13T12:00:00.000Z',
          endedAt: null,
          updatedAt: '2026-12-13T12:00:00.000Z',
        },
      ],
      notifications: [],
      openRunDetails,
      dismissNotification: vi.fn(),
    } as any);

    vi.mocked(useBluetooth).mockReturnValue({
      transfers: [],
      cancelQueuedTransfer: vi.fn(),
      clearCompletedTransfers: vi.fn(),
      retryTransfer: vi.fn(),
    } as any);

    render(<MemoryRouter><ActivityPanel /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'View history' })).toHaveAttribute('href', '/history');
    expect(screen.getByText('Runs')).toBeInTheDocument();
    expect(screen.getByText('Bluetooth')).toBeInTheDocument();
    expect(screen.getByText('worker.sh')).toBeInTheDocument();
    expect(screen.getByText('Project-built')).toBeInTheDocument();
    expect(screen.getByText('Waiting for idle CPU')).toBeInTheDocument();

    fireEvent.click(screen.getByText('worker.sh'));
    expect(openRunDetails).toHaveBeenCalledWith('run_idle_1');
  });

  it.each(['/tmp/out', '/home/pi/Task Manager/Runs/run_done_1'])('renders Run Details for output folder %s', async (outputDir) => {
    vi.mocked(useRuns).mockReturnValue({
      stopRun: vi.fn(),
      fetchRuns: vi.fn(),
    } as any);
    vi.mocked(useBluetooth).mockReturnValue({
      pairedDevices: [{ mac: 'AA:BB:CC:DD:EE:FF', name: 'MyPhone', paired: true, connected: true, trusted: true }],
      devices: [],
      fetchPairedDevices: vi.fn(),
      fetchDevices: vi.fn(),
    } as any);

    vi.mocked(runService.getRunDetails).mockResolvedValue({
      id: 'run_done_1',
      ownerUsername: 'pi',
      sourceFilename: 'netmon.py',
      sourcePath: '/home/pi/bluetooth-inbox/netmon.py',
      stagedPath: '/tmp/netmon.py',
      outputDir,
      interpreter: '/usr/bin/python3',
      arguments: [],
      policy: 'linux-default',
      policyOrigin: 'kernel',
      pid: 888,
      state: 'Completed',
      exitCode: 0,
      exitSignal: null,
      failureReason: null,
      kernelVersion: '6.6.51-rpi',
      summary: {
        policy: 'linux-default',
        policyOrigin: 'kernel',
        kernelVersion: '6.6.51-rpi',
        elapsedMs: 1200,
        cpuTimeMs: 45,
        runnableWaitMs: 0,
        dispatches: 0,
        migrations: 0,
        wakeups: 0,
        droppedEvents: 2,
        telemetryAvailable: false,
        telemetryMode: 'counters_only',
        telemetryUnavailableReason: 'Tracepoints unavailable on host',
      },
      timeline: [],
      artifacts: [
        {
          id: 'art-1',
          runId: 'run_done_1',
          filename: 'result.json',
          filePath: '/tmp/out/result.json',
          sizeBytes: 128,
          btSent: false,
          sentToMac: null,
          sentToName: null,
          sentAt: null,
          deletedAt: null,
          createdAt: '2026-12-13T12:00:00.000Z',
          deletable: false,
        },
      ],
      createdAt: '2026-12-13T12:00:00.000Z',
      startedAt: '2026-12-13T12:00:00.000Z',
      endedAt: '2026-12-13T12:00:01.000Z',
      updatedAt: '2026-12-13T12:00:01.000Z',
    });

    const onClose = vi.fn();
    render(<MemoryRouter><RunDetailsDrawer runId="run_done_1" onClose={onClose} /></MemoryRouter>);

    await screen.findByText('Scheduling timeline unavailable');
    expect(screen.getByText('2 dropped events')).toBeInTheDocument();
    expect(screen.getByText('result.json')).toBeInTheDocument();

    const deleteBtn = screen.getByRole('button', { name: /delete/i }) as HTMLButtonElement;
    expect(deleteBtn.disabled).toBe(true);
    const resultsLink = screen.queryByRole('link', { name: 'Open results folder' });
    if (outputDir.startsWith('/home/')) {
      expect(resultsLink).toHaveAttribute('href', `/storage?path=${encodeURIComponent(outputDir)}`);
      fireEvent.click(screen.getByRole('link', { name: 'Open results folder' }));
      expect(onClose).toHaveBeenCalledOnce();
    } else {
      expect(resultsLink).not.toBeInTheDocument();
    }
  });
});
