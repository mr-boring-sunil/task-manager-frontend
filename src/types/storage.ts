/**
 * Storage & File System Types
 * Raspberry Pi Task Manager — Dashboard
 */

export interface FileItem {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  extension: string | null;
  modifiedAt: string;
}

export interface BrowseFilesResult {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  sharedPaths?: string[];
  items: FileItem[];
  count: number;
}

export interface DeleteFileResult {
  success: boolean;
  path: string;
  name?: string;
  isDirectory?: boolean;
}

export interface ZipFileResult {
  success: boolean;
  archivePath: string;
  archiveName: string;
  sourcePath: string;
  sourceName?: string;
  size: number;
  isDirectory?: boolean;
}

export interface UnzipFileResult {
  success: boolean;
  archivePath: string;
  archiveName: string;
  extractedTo: string;
  folderName: string;
  entryCount: number;
}
