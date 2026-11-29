/**
 * Bluetooth Context & Hook
 * Global state management for Bluetooth adapter, device list, pairing, and file transfers.
 * Raspberry Pi Task Manager — Dashboard
 */

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  BluetoothAdapter,
  BluetoothDevice,
  BluetoothActionResult,
  BluetoothFileTransferResult,
  ReceivedBluetoothFile,
  IncomingBluetoothTransfer,
} from '../types/bluetooth';
import { bluetoothService } from '../services/bluetoothService';
import { useAuth } from './AuthContext';
import { BluetoothIncomingTransferModal } from '../components/bluetooth/BluetoothIncomingTransferModal';

type ScanStatus = 'idle' | 'scanning' | 'done' | 'error';

interface ActionState {
  mac: string;
  action: string;
  loading: boolean;
}

interface BluetoothContextType {
  adapter: BluetoothAdapter | null;
  devices: BluetoothDevice[];
  pairedDevices: BluetoothDevice[];
  receivedFiles: ReceivedBluetoothFile[];
  pendingTransfers: IncomingBluetoothTransfer[];
  autoAccept: boolean;
  scanStatus: ScanStatus;
  scanError: string | null;
  actionState: ActionState | null;
  adapterLoading: boolean;
  adapterError: string | null;
  isScanActive: boolean;
  fetchAdapterState: () => Promise<void>;
  fetchDevices: () => Promise<void>;
  fetchPairedDevices: () => Promise<void>;
  fetchReceivedFiles: () => Promise<void>;
  fetchPendingTransfers: () => Promise<void>;
  startScan: () => Promise<void>;
  setDiscoverable: (enabled: boolean) => Promise<void>;
  connectDevice: (mac: string) => Promise<BluetoothActionResult>;
  disconnectDevice: (mac: string) => Promise<BluetoothActionResult>;
  pairDevice: (mac: string) => Promise<BluetoothActionResult>;
  unpairDevice: (mac: string) => Promise<BluetoothActionResult>;
  trustDevice: (mac: string) => Promise<BluetoothActionResult>;
  sendFile: (mac: string, filePath: string) => Promise<BluetoothFileTransferResult>;
  acceptTransfer: (id: string) => Promise<{ success: boolean; id: string }>;
  rejectTransfer: (id: string) => Promise<{ success: boolean; id: string }>;
  setAutoAccept: (enabled: boolean) => Promise<void>;
}

const BluetoothContext = createContext<BluetoothContextType | undefined>(undefined);

export const BluetoothProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adapter, setAdapter] = useState<BluetoothAdapter | null>(null);
  const [devices, setDevices] = useState<BluetoothDevice[]>([]);
  const [pairedDevices, setPairedDevices] = useState<BluetoothDevice[]>([]);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedBluetoothFile[]>([]);
  const [pendingTransfers, setPendingTransfers] = useState<IncomingBluetoothTransfer[]>([]);
  const [autoAccept, setAutoAcceptState] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>('idle');
  const [scanError, setScanError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<ActionState | null>(null);
  const [adapterLoading, setAdapterLoading] = useState(false);
  const [adapterError, setAdapterError] = useState<string | null>(null);
  const { isAuthenticated } = useAuth();
  const scanActiveRef = useRef(false);

  const fetchAdapterState = useCallback(async () => {
    setAdapterLoading(true);
    setAdapterError(null);
    try {
      const state = await bluetoothService.getStatus();
      setAdapter(state);
    } catch (err: any) {
      setAdapterError(err.message || 'Failed to query Bluetooth adapter state');
    } finally {
      setAdapterLoading(false);
    }
  }, []);

  const fetchDevices = useCallback(async () => {
    try {
      const list = await bluetoothService.listDevices();
      setDevices(list);
    } catch (_) {}
  }, []);

  const fetchPairedDevices = useCallback(async () => {
    try {
      const list = await bluetoothService.listPairedDevices();
      setPairedDevices(list);
    } catch (_) {}
  }, []);

  const fetchReceivedFiles = useCallback(async () => {
    try {
      const files = await bluetoothService.getReceivedFiles();
      setReceivedFiles(files);
    } catch (_) {}
  }, []);

  const fetchPendingTransfers = useCallback(async () => {
    try {
      const list = await bluetoothService.getPendingTransfers();
      setPendingTransfers(list);
    } catch (_) {}
  }, []);

  const fetchAutoAccept = useCallback(async () => {
    try {
      const val = await bluetoothService.getAutoAccept();
      setAutoAcceptState(val);
    } catch (_) {}
  }, []);

  // Poll for incoming transfer authorization requests only when authenticated
  React.useEffect(() => {
    if (!isAuthenticated) {
      setPendingTransfers([]);
      return;
    }
    fetchPendingTransfers();
    fetchAutoAccept();
    const interval = setInterval(fetchPendingTransfers, 2500);
    return () => clearInterval(interval);
  }, [isAuthenticated, fetchPendingTransfers, fetchAutoAccept]);

  const startScan = useCallback(async () => {
    if (scanActiveRef.current) return;
    scanActiveRef.current = true;
    setScanStatus('scanning');
    setScanError(null);

    try {
      const result = await bluetoothService.scanDevices();
      setDevices((prev) => {
        const map = new Map(prev.map((d) => [d.mac, d]));
        result.devices.forEach((d) => map.set(d.mac, d));
        return Array.from(map.values());
      });
      await fetchPairedDevices();
      setScanStatus('done');
    } catch (err: any) {
      setScanError(err.message || 'Bluetooth scan failed');
      setScanStatus('error');
    } finally {
      scanActiveRef.current = false;
    }
  }, [fetchPairedDevices]);

  const setDiscoverable = useCallback(async (enabled: boolean) => {
    const state = await bluetoothService.setDiscoverable(enabled);
    setAdapter(state);
  }, []);

  const withActionState = async (
    mac: string,
    action: string,
    fn: () => Promise<BluetoothActionResult>
  ): Promise<BluetoothActionResult> => {
    setActionState({ mac, action, loading: true });
    try {
      const result = await fn();
      await Promise.all([fetchAdapterState(), fetchDevices(), fetchPairedDevices()]);
      return result;
    } finally {
      setActionState(null);
    }
  };

  const connectDevice = useCallback(
    (mac: string) => withActionState(mac, 'connect', () => bluetoothService.connectDevice(mac)),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const disconnectDevice = useCallback(
    (mac: string) => withActionState(mac, 'disconnect', () => bluetoothService.disconnectDevice(mac)),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pairDevice = useCallback(
    (mac: string) => withActionState(mac, 'pair', () => bluetoothService.pairDevice(mac)),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const unpairDevice = useCallback(
    (mac: string) => withActionState(mac, 'unpair', () => bluetoothService.unpairDevice(mac)),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const trustDevice = useCallback(
    (mac: string) => withActionState(mac, 'trust', () => bluetoothService.trustDevice(mac)),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const sendFile = useCallback(
    (mac: string, filePath: string) => bluetoothService.sendFile(mac, filePath),
    []
  );

  const acceptTransfer = useCallback(
    async (id: string) => {
      const res = await bluetoothService.acceptTransfer(id);
      setPendingTransfers((prev) => prev.filter((t) => t.id !== id));
      setTimeout(fetchReceivedFiles, 2000);
      return res;
    },
    [fetchReceivedFiles]
  );

  const rejectTransfer = useCallback(async (id: string) => {
    const res = await bluetoothService.rejectTransfer(id);
    setPendingTransfers((prev) => prev.filter((t) => t.id !== id));
    return res;
  }, []);

  const setAutoAccept = useCallback(async (enabled: boolean) => {
    const val = await bluetoothService.setAutoAccept(enabled);
    setAutoAcceptState(val);
  }, []);

  return (
    <BluetoothContext.Provider
      value={{
        adapter,
        devices,
        pairedDevices,
        receivedFiles,
        pendingTransfers,
        autoAccept,
        scanStatus,
        scanError,
        actionState,
        adapterLoading,
        adapterError,
        isScanActive: scanStatus === 'scanning',
        fetchAdapterState,
        fetchDevices,
        fetchPairedDevices,
        fetchReceivedFiles,
        fetchPendingTransfers,
        startScan,
        setDiscoverable,
        connectDevice,
        disconnectDevice,
        pairDevice,
        unpairDevice,
        trustDevice,
        sendFile,
        acceptTransfer,
        rejectTransfer,
        setAutoAccept,
      }}
    >
      {children}
      {isAuthenticated && <BluetoothIncomingTransferModal />}
    </BluetoothContext.Provider>
  );
};

export const useBluetooth = (): BluetoothContextType => {
  const ctx = useContext(BluetoothContext);
  if (!ctx) {
    throw new Error('useBluetooth must be used within BluetoothProvider');
  }
  return ctx;
};
