import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BluetoothTransferWidget } from '../../components/bluetooth/BluetoothTransferWidget';
import { BluetoothSendFileModal } from '../../components/bluetooth/BluetoothSendFileModal';
import { useBluetooth } from '../../context/BluetoothContext';
import { BluetoothDevice, QueuedTransfer } from '../../types/bluetooth';

vi.mock('../../context/BluetoothContext', () => ({
  useBluetooth: vi.fn(),
}));

// Mock FileExplorer inside SendFileModal so we test modal behavior cleanly
vi.mock('../../components/explorer/FileExplorer', () => ({
  FileExplorer: ({ onSelectFiles, selectedFiles }: any) => (
    <div data-testid="mock-file-explorer">
      <button
        type="button"
        data-testid="pick-mock-files"
        onClick={() =>
          onSelectFiles([
            {
              name: 'document1.pdf',
              path: '/home/pi/document1.pdf',
              type: 'file',
              size: 1024,
              extension: 'pdf',
              modifiedAt: '2026-11-20T10:00:00.000Z',
            },
            {
              name: 'document2.pdf',
              path: '/home/pi/document2.pdf',
              type: 'file',
              size: 2048,
              extension: 'pdf',
              modifiedAt: '2026-11-20T10:00:00.000Z',
            },
          ])
        }
      >
        Select 2 Files
      </button>
      <span>Selected count: {selectedFiles?.length || 0}</span>
    </div>
  ),
}));

const mockDevice: BluetoothDevice = {
  mac: 'AA:BB:CC:DD:EE:FF',
  name: "Sunil's Phone",
  connected: true,
  paired: true,
  trusted: true,
};

describe('Bluetooth Background Transfer Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('BluetoothTransferWidget', () => {
    it('renders nothing when transfers list is empty', () => {
      vi.mocked(useBluetooth).mockReturnValue({
        transfers: [],
        cancelQueuedTransfer: vi.fn(),
        clearCompletedTransfers: vi.fn(),
        retryTransfer: vi.fn(),
      } as any);

      const { container } = render(<BluetoothTransferWidget />);
      expect(container.firstChild).toBeNull();
    });

    it('renders active transfer and queued items with progress bar and cancellation', () => {
      const cancelQueuedTransfer = vi.fn();
      const clearCompletedTransfers = vi.fn();
      const retryTransfer = vi.fn();

      const mockTransfers: QueuedTransfer[] = [
        {
          id: 'tx-1',
          mac: mockDevice.mac,
          deviceName: mockDevice.name,
          filePath: '/home/pi/notes.txt',
          fileName: 'notes.txt',
          fileSize: 1024,
          status: 'sending',
          progress: 45,
          queuedAt: Date.now() - 10000,
          startedAt: Date.now() - 5000,
        },
        {
          id: 'tx-2',
          mac: mockDevice.mac,
          deviceName: mockDevice.name,
          filePath: '/home/pi/photo.png',
          fileName: 'photo.png',
          fileSize: 2048,
          status: 'queued',
          progress: 0,
          queuedAt: Date.now() - 5000,
        },
      ];

      vi.mocked(useBluetooth).mockReturnValue({
        transfers: mockTransfers,
        cancelQueuedTransfer,
        clearCompletedTransfers,
        retryTransfer,
      } as any);

      render(<BluetoothTransferWidget />);

      expect(screen.getByText('Bluetooth Transfers')).toBeInTheDocument();
      expect(screen.getByText('notes.txt')).toBeInTheDocument();
      expect(screen.getByText('45%')).toBeInTheDocument();
      expect(screen.getByText('photo.png')).toBeInTheDocument();
      expect(screen.getByText('Queue (1)')).toBeInTheDocument();

      // Click cancel on the queued item
      const cancelBtn = screen.getByTitle('Cancel from queue');
      fireEvent.click(cancelBtn);
      expect(cancelQueuedTransfer).toHaveBeenCalledWith('tx-2');
    });

    it('renders failed item with error message and allows retry', () => {
      const retryTransfer = vi.fn();
      const mockTransfers: QueuedTransfer[] = [
        {
          id: 'tx-failed',
          mac: mockDevice.mac,
          deviceName: mockDevice.name,
          filePath: '/home/pi/corrupt.bin',
          fileName: 'corrupt.bin',
          fileSize: 4096,
          status: 'failed',
          progress: 0,
          error: 'Connection timed out',
          queuedAt: Date.now() - 20000,
          completedAt: Date.now() - 1000,
        },
      ];

      vi.mocked(useBluetooth).mockReturnValue({
        transfers: mockTransfers,
        cancelQueuedTransfer: vi.fn(),
        clearCompletedTransfers: vi.fn(),
        retryTransfer,
      } as any);

      render(<BluetoothTransferWidget />);

      expect(screen.getByText('corrupt.bin')).toBeInTheDocument();
      expect(screen.getByText('Connection timed out')).toBeInTheDocument();

      const retryBtn = screen.getByTitle('Retry transfer');
      fireEvent.click(retryBtn);
      expect(retryTransfer).toHaveBeenCalledWith('tx-failed');
    });
  });

  describe('BluetoothSendFileModal', () => {
    it('enqueues multiple selected files and closes modal immediately without blocking', () => {
      const queueMultipleTransfers = vi.fn().mockReturnValue(['tx-1', 'tx-2']);
      const queueTransfer = vi.fn();
      const onClose = vi.fn();

      vi.mocked(useBluetooth).mockReturnValue({
        queueMultipleTransfers,
        queueTransfer,
      } as any);

      render(<BluetoothSendFileModal device={mockDevice} onClose={onClose} />);

      expect(screen.getByText('Send Files via Bluetooth')).toBeInTheDocument();
      expect(screen.getByText(mockDevice.name)).toBeInTheDocument();

      // Pick 2 files using the mock FileExplorer
      fireEvent.click(screen.getByTestId('pick-mock-files'));

      expect(screen.getByText(/2 files selected/i)).toBeInTheDocument();

      // Click Send 2 Files button
      const sendBtn = screen.getByText('Send 2 Files');
      fireEvent.click(sendBtn);

      // Verify files were queued and modal was immediately closed
      expect(queueMultipleTransfers).toHaveBeenCalledWith(
        mockDevice,
        expect.arrayContaining([
          expect.objectContaining({ name: 'document1.pdf' }),
          expect.objectContaining({ name: 'document2.pdf' }),
        ])
      );
      expect(onClose).toHaveBeenCalled();
    });

    it('enqueues direct manual path when specified and closes modal immediately', () => {
      const queueMultipleTransfers = vi.fn();
      const queueTransfer = vi.fn().mockReturnValue('tx-manual');
      const onClose = vi.fn();

      vi.mocked(useBluetooth).mockReturnValue({
        queueMultipleTransfers,
        queueTransfer,
      } as any);

      render(<BluetoothSendFileModal device={mockDevice} onClose={onClose} />);

      // Toggle direct path
      fireEvent.click(screen.getByText('Direct Path'));

      const input = screen.getByPlaceholderText('/home/task-manager/document.pdf');
      fireEvent.change(input, { target: { value: '/home/pi/custom_report.csv' } });

      const sendBtn = screen.getByText('Send File');
      fireEvent.click(sendBtn);

      expect(queueTransfer).toHaveBeenCalledWith(
        mockDevice,
        expect.objectContaining({
          path: '/home/pi/custom_report.csv',
          name: 'custom_report.csv',
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });
});
