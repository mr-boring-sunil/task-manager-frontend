/**
 * Bluetooth Types
 * Raspberry Pi Task Manager — Dashboard
 */

export interface BluetoothAdapter {
  address: string;
  name: string;
  powered: boolean;
  discoverable: boolean;
  pairable: boolean;
}

export interface BluetoothDevice {
  mac: string;
  name: string;
  connected: boolean;
  paired: boolean;
  trusted: boolean;
  blocked?: boolean;
  rssi?: number;
  icon?: string;
  class?: string;
}

export interface BluetoothScanResult {
  devices: BluetoothDevice[];
  scanDurationSec: number;
}

export interface BluetoothActionResult {
  success: boolean;
  mac: string;
  message?: string;
  error?: string;
}

export interface BluetoothFileTransferResult {
  success: boolean;
  mac: string;
  fileName?: string;
  bytesTransferred?: number;
  error?: string;
}

export type TransferStatus = 'queued' | 'sending' | 'completed' | 'failed' | 'cancelled';

export interface QueuedTransfer {
  id: string;
  mac: string;
  deviceName: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  status: TransferStatus;
  progress: number;
  bytesTransferred?: number;
  error?: string;
  queuedAt: number;
  startedAt?: number;
  completedAt?: number;
}

export interface ReceivedBluetoothFile {
  name: string;
  path: string;
  size: number;
  modifiedAt: string;
  inConfiguredInbox?: boolean;
  isSupportedScript?: boolean;
  eligibleForRun?: boolean;
  transferId?: string | null;
  transferStatus?: string | null;
  deviceMac?: string | null;
  deviceName?: string | null;
}

export interface BluetoothTransferRecord {
  id: string;
  transferPath?: string | null;
  name: string;
  filePath: string;
  size: number;
  type?: string;
  deviceMac?: string | null;
  deviceName?: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'completed' | 'failed' | 'timed_out';
  error?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface IncomingBluetoothTransfer {
  id: string;
  transferPath: string;
  name: string;
  size: number;
  type?: string;
  deviceMac: string;
  deviceName: string;
  targetPath?: string;
  timeoutSec?: number;
}

export interface PiFileItem {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  extension?: string | null;
  modifiedAt: string;
}

export interface PiBrowseResult {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  items: PiFileItem[];
  count: number;
}

export type BluetoothAction =
  | 'connect'
  | 'disconnect'
  | 'pair'
  | 'unpair'
  | 'trust';
