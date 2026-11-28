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
} from '../types/bluetooth';

export class BluetoothService {
  /**
   * GET /api/v1/bluetooth/status
   */
  async getStatus(): Promise<BluetoothAdapter> {
    const res = await apiClient.get<BluetoothAdapter>('/api/v1/bluetooth/status');
    return res.data;
  }

  /**
   * GET /api/v1/bluetooth/devices
   */
  async listDevices(): Promise<BluetoothDevice[]> {
    const res = await apiClient.get<{ devices: BluetoothDevice[]; count: number }>(
      '/api/v1/bluetooth/devices'
    );
    return res.data?.devices ?? [];
  }

  /**
   * GET /api/v1/bluetooth/devices/paired
   */
  async listPairedDevices(): Promise<BluetoothDevice[]> {
    const res = await apiClient.get<{ devices: BluetoothDevice[]; count: number }>(
      '/api/v1/bluetooth/devices/paired'
    );
    return res.data?.devices ?? [];
  }

  /**
   * POST /api/v1/bluetooth/scan
   */
  async scanDevices(duration = 10): Promise<BluetoothScanResult> {
    const res = await apiClient.post<BluetoothScanResult>('/api/v1/bluetooth/scan', {
      duration,
    });
    return res.data;
  }

  /**
   * GET /api/v1/bluetooth/devices/:mac
   */
  async getDeviceInfo(mac: string): Promise<BluetoothDevice> {
    const res = await apiClient.get<BluetoothDevice>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}`
    );
    return res.data;
  }

  /**
   * POST /api/v1/bluetooth/devices/:mac/connect
   */
  async connectDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/connect`
    );
    return res.data;
  }

  /**
   * POST /api/v1/bluetooth/devices/:mac/disconnect
   */
  async disconnectDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/disconnect`
    );
    return res.data;
  }

  /**
   * POST /api/v1/bluetooth/devices/:mac/pair
   */
  async pairDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/pair`
    );
    return res.data;
  }

  /**
   * DELETE /api/v1/bluetooth/devices/:mac/pair
   */
  async unpairDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.delete<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/pair`
    );
    return res.data;
  }

  /**
   * POST /api/v1/bluetooth/devices/:mac/trust
   */
  async trustDevice(mac: string): Promise<BluetoothActionResult> {
    const res = await apiClient.post<BluetoothActionResult>(
      `/api/v1/bluetooth/devices/${encodeURIComponent(mac)}/trust`
    );
    return res.data;
  }
}

export const bluetoothService = new BluetoothService();
