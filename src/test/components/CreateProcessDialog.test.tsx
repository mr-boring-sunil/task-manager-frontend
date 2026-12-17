/**
 * CreateProcessDialog — Unified Launch Panel Unit Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { CreateProcessDialog } from '../../components/processes/CreateProcessDialog';
import { runService } from '../../services/runService';
import { bluetoothService } from '../../services/bluetoothService';

vi.mock('../../services/runService', () => ({
  runService: {
    getSchedulerStatus: vi.fn(),
    createRun: vi.fn(),
  },
}));

vi.mock('../../services/bluetoothService', () => ({
  bluetoothService: {
    getReceivedFiles: vi.fn(),
  },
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
    { id: 'bash', label: 'bash', path: '/bin/bash', supportsWorkingDirectory: true, supportsEnv: true },
    { id: 'sleep', label: 'sleep', path: '/usr/bin/sleep', supportsWorkingDirectory: true, supportsEnv: true },
  ],
  policies: [
    { id: 'linux-default' as const, label: 'Linux Default', origin: 'kernel' as const, originLabel: 'Kernel', description: 'Normal fair scheduler', available: true, unavailableReason: null },
    { id: 'fifo' as const, label: 'FIFO', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'FIFO', available: true, unavailableReason: null },
    { id: 'sjf' as const, label: 'SJF', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'SJF', available: true, unavailableReason: null },
    { id: 'rr' as const, label: 'Round Robin', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'RR', available: true, unavailableReason: null },
    { id: 'idle' as const, label: 'Idle', origin: 'project-built' as const, originLabel: 'Project-built Policy', description: 'Idle', available: true, unavailableReason: null },
  ],
};

const mockRunResult = {
  id: 'run_abc',
  ownerUsername: 'pi',
  targetType: 'executable' as const,
  executableId: 'python3',
  sourceFilename: 'python3',
  sourcePath: '/usr/bin/python3',
  stagedPath: '/usr/bin/python3',
  outputDir: '/tmp/out',
  interpreter: '/usr/bin/python3',
  arguments: [],
  policy: 'linux-default' as const,
  policyOrigin: 'kernel' as const,
  pid: 5678,
  state: 'Running' as const,
  exitCode: null,
  exitSignal: null,
  failureReason: null,
  kernelVersion: '6.12.10-rpi',
  summary: null,
  createdAt: '2026-11-22T14:00:00.000Z',
  startedAt: '2026-11-22T14:00:00.000Z',
  endedAt: null,
  updatedAt: '2026-11-22T14:00:00.000Z',
};

function renderDialog(props: Partial<React.ComponentProps<typeof CreateProcessDialog>> = {}) {
  const defaults = {
    isOpen: true,
    onSuccess: vi.fn(),
    onClose: vi.fn(),
    onRunCreated: vi.fn(),
    onInspectRun: vi.fn(),
  };
  return render(<CreateProcessDialog {...defaults} {...props} />);
}

describe('CreateProcessDialog (Unified Panel)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(runService.getSchedulerStatus).mockResolvedValue(READY_STATUS);
    vi.mocked(bluetoothService.getReceivedFiles).mockResolvedValue([]);
  });

  it('renders single Run picker with Executables & Received scripts groups and defaults to Linux Default', async () => {
    renderDialog();
    const picker = screen.getByLabelText('Run') as HTMLSelectElement;
    expect(picker.value).toBe('exec:python3');
    expect((screen.getByDisplayValue('linux-default') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByPlaceholderText('/home/pi or /tmp')).toBeInTheDocument();
  });

  it('hides workingDirectory and env fields when a received script is selected', async () => {
    vi.mocked(bluetoothService.getReceivedFiles).mockResolvedValue([
      {
        name: 'netmon.py',
        path: '/home/pi/bluetooth-inbox/netmon.py',
        size: 120,
        modifiedAt: '2026-12-13T12:00:00.000Z',
        eligibleForRun: true,
        transferId: 'tx-1',
        transferStatus: 'completed',
      },
    ]);

    renderDialog();
    await screen.findByText(/netmon\.py/);

    fireEvent.change(screen.getByLabelText('Run'), {
      target: { value: 'script:/home/pi/bluetooth-inbox/netmon.py' },
    });

    expect(screen.queryByPlaceholderText('/home/pi or /tmp')).not.toBeInTheDocument();
    expect(screen.getByText('/home/pi/bluetooth-inbox/netmon.py')).toBeInTheDocument();
    expect(screen.getByText('tx-1')).toBeInTheDocument();
  });

  it('submits executable selection with arguments, workingDirectory, env, and policy to POST /api/v1/runs', async () => {
    vi.mocked(runService.createRun).mockResolvedValue(mockRunResult);
    const onRunCreated = vi.fn();
    renderDialog({ onRunCreated });

    fireEvent.change(screen.getByPlaceholderText('/home/pi or /tmp'), { target: { value: '/tmp' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. -m or --interval'), { target: { value: '-V' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^add$/i })[0]);

    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));

    await waitFor(() => {
      expect(runService.createRun).toHaveBeenCalledWith({
        executableId: 'python3',
        arguments: ['-V'],
        policy: 'linux-default',
        workingDirectory: '/tmp',
        env: undefined,
      });
      expect(onRunCreated).toHaveBeenCalledWith(mockRunResult);
    });
  });

  it('keeps form open and displays error message when launch fails', async () => {
    vi.mocked(runService.createRun).mockRejectedValue(new Error('Supervisor unavailable'));
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));
    await screen.findByText('Supervisor unavailable');
    expect(screen.queryByText('Run Launched')).not.toBeInTheDocument();
  });

  it('passes a typed duration to FIFO without requiring Add', async () => {
    vi.mocked(runService.createRun).mockResolvedValue(mockRunResult);
    renderDialog();
    await screen.findByRole('option', { name: /sleep/i });
    fireEvent.change(screen.getByLabelText('Run'), { target: { value: 'exec:sleep' } });
    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));
    await screen.findByText(/sleep requires a duration/i);
    expect(runService.createRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByDisplayValue('fifo'));
    fireEvent.change(screen.getByPlaceholderText('Duration, e.g. 5 or 0.5s'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));
    await waitFor(() => expect(runService.createRun).toHaveBeenCalledWith(
      expect.objectContaining({ executableId: 'sleep', policy: 'fifo', arguments: ['5'] })
    ));
  });

  it('resets state cleanly on re-open', async () => {
    vi.mocked(runService.createRun).mockResolvedValue(mockRunResult);
    const { rerender } = renderDialog({ isOpen: true });

    fireEvent.click(screen.getByRole('button', { name: /^launch$/i }));
    await screen.findByText('Run Launched');

    rerender(<CreateProcessDialog isOpen={false} onClose={vi.fn()} />);
    rerender(<CreateProcessDialog isOpen={true} onClose={vi.fn()} />);

    expect(screen.queryByText('Run Launched')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^launch$/i })).toBeInTheDocument();
  });

  it('displays readiness unavailable reason once cleanly and allows Retry when readiness request fails', async () => {
    vi.mocked(runService.getSchedulerStatus)
      .mockRejectedValueOnce(new Error('Daemon offline'))
      .mockResolvedValueOnce({
        ...READY_STATUS,
        schedExtAvailable: false,
        reason: 'Kernel 6.6.51 does not support sched_ext',
        policies: READY_STATUS.policies.map((p) =>
          p.id === 'linux-default' ? p : { ...p, available: false }
        ),
      });

    renderDialog();
    await screen.findByText(/Daemon offline/i);

    fireEvent.click(screen.getByRole('button', { name: /^retry$/i }));
    const notes = await screen.findAllByText(/Kernel 6\.6\.51 does not support sched_ext/i);
    expect(notes).toHaveLength(1);
    expect((screen.getByDisplayValue('linux-default') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByDisplayValue('fifo') as HTMLInputElement).disabled).toBe(true);
  });
});
