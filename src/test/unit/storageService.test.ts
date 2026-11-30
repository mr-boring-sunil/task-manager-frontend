import { describe, it, expect, vi, beforeEach } from 'vitest';
import { storageService } from '../../services/storageService';
import { apiClient } from '../../services/apiClient';

describe('StorageService Unit Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('browseFiles queries /api/v1/storage/files/browse with encoded path parameter', async () => {
    const mockResult = {
      currentPath: '/home/pi/Downloads',
      parentPath: '/home/pi',
      homePath: '/home/pi',
      items: [
        {
          name: 'report.pdf',
          path: '/home/pi/Downloads/report.pdf',
          type: 'file',
          size: 1024,
          extension: 'pdf',
          modifiedAt: new Date().toISOString(),
        },
      ],
      count: 1,
    };

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      data: mockResult,
    } as any);

    const data = await storageService.browseFiles('/home/pi/Downloads');

    expect(getSpy).toHaveBeenCalledWith('/api/v1/storage/files/browse?path=%2Fhome%2Fpi%2FDownloads');
    expect(data.currentPath).toBe('/home/pi/Downloads');
    expect(data.items.length).toBe(1);
    expect(data.items[0].name).toBe('report.pdf');
  });

  it('deleteFile issues DELETE /api/v1/storage/files with target path in body', async () => {
    const mockDeleteResult = {
      success: true,
      path: '/home/pi/temp.txt',
      name: 'temp.txt',
      isDirectory: false,
    };

    const requestSpy = vi.spyOn(apiClient, 'request').mockResolvedValueOnce({
      success: true,
      data: mockDeleteResult,
    } as any);

    const res = await storageService.deleteFile('/home/pi/temp.txt');

    expect(requestSpy).toHaveBeenCalledWith(
      '/api/v1/storage/files?path=%2Fhome%2Fpi%2Ftemp.txt',
      {
        method: 'DELETE',
        body: JSON.stringify({ path: '/home/pi/temp.txt' }),
      }
    );
    expect(res.success).toBe(true);
    expect(res.name).toBe('temp.txt');
  });

  it('zipFile issues POST /api/v1/storage/files/zip with target path and customName', async () => {
    const mockZipResult = {
      success: true,
      archivePath: '/home/pi/Downloads/report.zip',
      archiveName: 'report.zip',
      sourcePath: '/home/pi/Downloads/report.pdf',
      size: 512,
      isDirectory: false,
    };

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      data: mockZipResult,
    } as any);

    const res = await storageService.zipFile('/home/pi/Downloads/report.pdf', 'report');

    expect(postSpy).toHaveBeenCalledWith('/api/v1/storage/files/zip', {
      path: '/home/pi/Downloads/report.pdf',
      customName: 'report',
    });
    expect(res.success).toBe(true);
    expect(res.archiveName).toBe('report.zip');
    expect(res.size).toBe(512);
  });

  it('unzipFile issues POST /api/v1/storage/files/unzip with target path and destination', async () => {
    const mockUnzipResult = {
      success: true,
      archivePath: '/home/pi/Downloads/game.zip',
      archiveName: 'game.zip',
      extractedTo: '/home/pi/Downloads/game',
      folderName: 'game',
      entryCount: 12,
    };

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      data: mockUnzipResult,
    } as any);

    const res = await storageService.unzipFile('/home/pi/Downloads/game.zip', '/home/pi/Downloads/game');

    expect(postSpy).toHaveBeenCalledWith('/api/v1/storage/files/unzip', {
      path: '/home/pi/Downloads/game.zip',
      destination: '/home/pi/Downloads/game',
    });
    expect(res.success).toBe(true);
    expect(res.folderName).toBe('game');
    expect(res.entryCount).toBe(12);
  });
});
