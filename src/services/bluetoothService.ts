/**
 * Bluetooth API Service
 * Communicates with CEE /api/v1/bluetooth/* routes.
 * Raspberry Pi Task Manager — Dashboard
 */

import { apiClient } from './apiClient';
import {
  BluetoothAdapter,
  BluetoothDevice,
  BluetoothScanResult,
  BluetoothActionResult,
  BluetoothFileTransferResult,
  ReceivedBluetoothFile,
  BluetoothTransferRecord,
  IncomingBluetoothTransfer,
  PiBrowseResult,
} from '../types/bluetooth';

export class BluetoothService {
  async getStatus(): Promise<BluetoothAdapter> {
    const res = await apiClient.get<BluetoothAdapter>('/api/v1/bluetooth/status');
    return res.data;
  }

  async listDevices(): Promise<BluetoothDevice[]> {
    const res = await apiClient.get<{ devices: BluetoothDevice[]; count: number }>(
      '/api/v1/bluetooth/devices'
    );
    return res.data?.devices ?? [];
  }

  async listPairedDevices(): Promise<BluetoothDevice[]> {
    const res = await apiClient.get<{ devices: BluetoothDevice[]; count: number }>(
      '/api/v1/bluetooth/devices/paired'
    );
    return res.data?.devices ?? [];
  }

  async scanDevices(): Promise<BluetoothScanResult> {
    const res = await apiClient.request<BluetoothScanResult>(
      '/api/v1/bluetooth/scan',
      { method: 'POST', body: JSON.stringify({}) },
      30000
    );
    return res.data;
  }

  async getDeviceInfo(mac: string): Promise<BluetoothDevice> {
    const res = await apiClient.get<BluetoothDevice>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}`
    );
    return res.data;
  }

  async connectDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.request<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/connect`,
      { method: 'POST' },
      20000
    );
    return res.data;
  }

  async disconnectDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/disconnect`
    );
    return res.data;
  }

  async pairDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.request<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/pair`,
      { method: 'POST' },
      30000
    );
    return res.data;
  }

  async unpairDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.delete<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/pair`
    );
    return res.data;
  }

  async trustDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/trust`
    );
    return res.data;
  }

  async setDiscoverable(discoverable: boolean): Promise<BluetoothAdapter> {
    const res = await apiClient.post<BluetoothAdapter>('/api/v1/bluetooth/discoverable', {
      discoverable,
    });
    return res.data;
  }

  async sendFile(mac: string, filePath: string): Promise<BluetoothFileTransferResult> {
    const res = await apiClient.request<BluetoothFileTransferResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/send-file`,
      {
        method: 'POST',
        body: JSON.stringify({ filePath }),
      },
      65000
    );
    return res.data;
  }

  async getReceivedFiles(): Promise<ReceivedBluetoothFile[]> {
    const res = await apiClient.get<{ files: ReceivedBluetoothFile[]; count: number }>(
      '/api/v1/bluetooth/transfers/inbox'
    );
    return res.data?.files ?? [];
  }

  async getTransferHistory(): Promise<BluetoothTransferRecord[]> {
    const res = await apiClient.get<{ transfers: BluetoothTransferRecord[]; count: number }>(
      '/api/v1/bluetooth/transfers/history'
    );
    return res.data?.transfers ?? [];
  }

  async browseFiles(dirPath?: string): Promise<PiBrowseResult> {
    const query = dirPath ? `?path=${encodeURIComponent(dirPath)}` : '';
    const res = await apiClient.get<PiBrowseResult>(`/api/v1/bluetooth/files/browse${query}`);
    return res.data;
  }

  async getPendingTransfers(): Promise<IncomingBluetoothTransfer[]> {
    const res = await apiClient.get<{ transfers: IncomingBluetoothTransfer[]; count: number }>(
      '/api/v1/bluetooth/transfers/pending'
    );
    return res.data?.transfers ?? [];
  }

  async acceptTransfer(id: string): Promise<{ success: boolean; id: string; name?: string }> {
    const res = await apiClient.post<{ success: boolean; id: string; name?: string }>(
      `/api/v1/bluetooth/transfers/pending/${encodeURIComponent(id)}/accept`
    );
    return res.data;
  }

  async rejectTransfer(id: string): Promise<{ success: boolean; id: string; name?: string }> {
    const res = await apiClient.post<{ success: boolean; id: string; name?: string }>(
      `/api/v1/bluetooth/transfers/pending/${encodeURIComponent(id)}/reject`
    );
    return res.data;
  }

  async getAutoAccept(): Promise<boolean> {
    const res = await apiClient.get<{ autoAccept: boolean }>(
      '/api/v1/bluetooth/transfers/auto-accept'
    );
    return res.data?.autoAccept ?? false;
  }

  async setAutoAccept(autoAccept: boolean): Promise<boolean> {
    const res = await apiClient.post<{ autoAccept: boolean }>(
      '/api/v1/bluetooth/transfers/auto-accept',
      { autoAccept }
    );
    return res.data?.autoAccept ?? false;
  }
}

export const bluetoothService = new BluetoothService();
