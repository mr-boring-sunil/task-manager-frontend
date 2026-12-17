/**
 * Storage & File System API Service
 * Centralized service for browsing and deleting files and directories on Raspberry Pi.
 * Raspberry Pi Task Manager — Dashboard
 */

import { apiClient } from './apiClient';
import { BrowseFilesResult, DeleteFileResult, ZipFileResult, UnzipFileResult } from '../types/storage';

export class StorageService {
  async downloadFile(path: string, filename: string): Promise<void> {
    const blob = await apiClient.download(`/api/v1/storage/files/download?path=${encodeURIComponent(path)}`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  /**
   * Browse files and directories on Raspberry Pi
   * @param dirPath Optional directory path to inspect (defaults to homedir)
   */
  async browseFiles(dirPath?: string): Promise<BrowseFilesResult> {
    const query = dirPath ? `?path=${encodeURIComponent(dirPath)}` : '';
    const res = await apiClient.get<BrowseFilesResult>(`/api/v1/storage/files/browse${query}`);
    return res.data;
  }

  /**
   * Delete a file or directory on Raspberry Pi safely
   * @param filePath Absolute path of the file or folder to delete
   */
  async deleteFile(filePath: string): Promise<DeleteFileResult> {
    const res = await apiClient.request<DeleteFileResult>(
      `/api/v1/storage/files?path=${encodeURIComponent(filePath)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ path: filePath }),
      }
    );
    return res.data;
  }

  /**
   * Compress (zip) a file or directory on Raspberry Pi
   * @param filePath Absolute path of the file or folder to zip
   * @param customName Optional archive name
   */
  async zipFile(filePath: string, customName?: string): Promise<ZipFileResult> {
    const res = await apiClient.post<ZipFileResult>('/api/v1/storage/files/zip', {
      path: filePath,
      customName,
    });
    return res.data;
  }

  /**
   * Extract (unzip) a .zip archive on Raspberry Pi
   * @param filePath Absolute path of the zip archive
   * @param destination Optional destination directory
   */
  async unzipFile(filePath: string, destination?: string): Promise<UnzipFileResult> {
    const res = await apiClient.post<UnzipFileResult>('/api/v1/storage/files/unzip', {
      path: filePath,
      destination,
    });
    return res.data;
  }
}

export const storageService = new StorageService();
