/**
 * Centralized Modern File Explorer
 * Reusable file browser and management component for Raspberry Pi Task Manager.
 *
 * Supported Modes:
 * - 'manage': Full explorer mode for Storage section with file details, search, sort, view toggles, and deletion.
 * - 'picker': Selection mode for Bluetooth file sending, allowing visual file picking while preserving folder navigation.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Folder,
  File,
  FileText,
  FileImage,
  FileArchive,
  FileCode,
  Film,
  Music,
  CornerLeftUp,
  Home,
  Search,
  RefreshCw,
  Check,
  Trash2,
  Loader2,
  HardDrive,
  ChevronRight,
  SlidersHorizontal,
  LayoutGrid,
  List as ListIcon,
  ArrowUpDown,
  AlertCircle,
  X,
  CheckCircle2,
  MoreVertical,
  FolderArchive,
} from 'lucide-react';
import { FileItem } from '../../types/storage';
import { storageService } from '../../services/storageService';
import { formatBytes } from '../../utils/formatBytes';
import { formatDate } from '../../utils/formatDate';
import { ConfirmDialog } from '../common/ConfirmDialog';

export type FileExplorerMode = 'manage' | 'picker';
export type ViewMode = 'list' | 'grid';
export type SortField = 'name' | 'size' | 'modifiedAt' | 'type';
export type SortDirection = 'asc' | 'desc';

export interface FileExplorerProps {
  /** Mode: 'manage' enables deletion; 'picker' enables file selection */
  mode?: FileExplorerMode;
  /** Whether multiple files can be selected in picker mode */
  multiSelect?: boolean;
  /** Currently selected file (in single-select picker mode) */
  selectedFile?: FileItem | null;
  /** Callback when user selects or deselects a file (single-select) */
  onSelectFile?: (file: FileItem | null) => void;
  /** Currently selected files (in multi-select picker mode) */
  selectedFiles?: FileItem[];
  /** Callback when user changes selection of multiple files */
  onSelectFiles?: (files: FileItem[]) => void;
  /** Initial directory path to load (defaults to home directory) */
  initialPath?: string;
  /** Callback when current directory path changes */
  onPathChange?: (newPath: string) => void;
  /** Whether deleting files/folders is allowed (defaults to true in 'manage', false in 'picker') */
  allowDelete?: boolean;
  /** Callback fired after successfully deleting a file */
  onDeleteSuccess?: (deletedPath: string) => void;
  /** Whether zipping files/folders is allowed (defaults to true in 'manage', false in 'picker') */
  allowZip?: boolean;
  /** Callback fired after successfully compressing a file */
  onZipSuccess?: (archivePath: string) => void;
  /** Callback fired after successfully unzipping an archive */
  onUnzipSuccess?: (extractedTo: string) => void;
  /** Compact styling for modals and narrow containers */
  compact?: boolean;
  /** Header title override */
  title?: string;
  /** Subtitle / description */
  description?: string;
  /** Custom extra CSS classes */
  className?: string;
  /** Disabled state (e.g. while sending over Bluetooth) */
  disabled?: boolean;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  mode = 'manage',
  multiSelect = false,
  selectedFile = null,
  onSelectFile,
  selectedFiles = [],
  onSelectFiles,
  initialPath,
  onPathChange,
  allowDelete: explicitAllowDelete,
  onDeleteSuccess,
  allowZip: explicitAllowZip,
  onZipSuccess,
  onUnzipSuccess,
  compact = false,
  title,
  description,
  className = '',
  disabled = false,
}) => {
  // Navigation & Directory state
  const [currentPath, setCurrentPath] = useState<string>('');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [homePath, setHomePath] = useState<string>('');
  const [sharedPaths, setSharedPaths] = useState<string[]>([]);
  const sharedRoot = sharedPaths.find((root) => currentPath === root || currentPath.startsWith(`${root}/`));
  const allowDelete = !sharedRoot && (explicitAllowDelete ?? mode === 'manage');
  const allowZip = !sharedRoot && (explicitAllowZip ?? mode === 'manage');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [dirError, setDirError] = useState<string | null>(null);

  // Zipping / Unzipping state
  const [zippingPath, setZippingPath] = useState<string | null>(null);
  const [unzippingPath, setUnzippingPath] = useState<string | null>(null);
  // Active 3-dot dropdown menu path
  const [activeMenuPath, setActiveMenuPath] = useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');

  // View & Sort state
  const [viewMode, setViewMode] = useState<ViewMode>(compact ? 'list' : 'list');
  const [sortField, setSortField] = useState<SortField>('type');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  // Manual direct path bar
  const [showManual, setShowManual] = useState<boolean>(false);
  const [manualPathInput, setManualPathInput] = useState<string>('');

  // Delete modal state
  const [itemToDelete, setItemToDelete] = useState<FileItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Fetch directory contents
  const loadDirectory = useCallback(
    async (dirPath?: string) => {
      setLoading(true);
      setDirError(null);
      try {
        const data = await storageService.browseFiles(dirPath);
        setCurrentPath(data.currentPath);
        setParentPath(data.parentPath);
        setHomePath(data.homePath);
        setSharedPaths(data.sharedPaths ?? []);
        setItems(data.items);
        setSearchQuery('');
        setManualPathInput(data.currentPath);
        if (onPathChange) {
          onPathChange(data.currentPath);
        }
      } catch (err: any) {
        setDirError(err.message || 'Failed to list directory contents on Raspberry Pi');
      } finally {
        setLoading(false);
      }
    },
    [onPathChange]
  );

  // Initial load
  useEffect(() => {
    loadDirectory(initialPath);
  }, [loadDirectory, initialPath]);

  // Check if item is selected
  const isItemSelected = useCallback(
    (item: FileItem) => {
      if (multiSelect) {
        return selectedFiles.some((f) => f.path === item.path);
      }
      return selectedFile?.path === item.path;
    },
    [multiSelect, selectedFiles, selectedFile]
  );

  // Handle clicking an item:
  // - If folder: navigate into it
  // - If file: select or trigger onSelectFile / onSelectFiles
  const handleItemClick = (item: FileItem) => {
    if (disabled || isDeleting) return;

    if (item.type === 'directory') {
      loadDirectory(item.path);
    } else if (mode === 'picker' || onSelectFile || onSelectFiles) {
      if (multiSelect) {
        const exists = selectedFiles.some((f) => f.path === item.path);
        const updated = exists
          ? selectedFiles.filter((f) => f.path !== item.path)
          : [...selectedFiles, item];
        onSelectFiles?.(updated);
      } else {
        if (selectedFile?.path === item.path) {
          onSelectFile?.(null);
        } else {
          onSelectFile?.(item);
        }
      }
      setActionFeedback(null);
    }
  };

  // Execute deletion
  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    setActionFeedback(null);

    try {
      await storageService.deleteFile(itemToDelete.path);
      const isDir = itemToDelete.type === 'directory';
      setActionFeedback({
        type: 'success',
        message: `Successfully deleted ${isDir ? 'folder' : 'file'} "${itemToDelete.name}".`,
      });

      // Clear selection if deleted file was selected
      if (selectedFile?.path === itemToDelete.path) {
        onSelectFile?.(null);
      }
      if (multiSelect && selectedFiles.some((f) => f.path === itemToDelete.path)) {
        onSelectFiles?.(selectedFiles.filter((f) => f.path !== itemToDelete.path));
      }

      onDeleteSuccess?.(itemToDelete.path);
      setItemToDelete(null);

      // Refresh current directory
      await loadDirectory(currentPath);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err.message || `Failed to delete "${itemToDelete.name}".`,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Helper: check if a file item is a zip archive
  const isZip = (item: FileItem) => {
    return (
      item.type === 'file' &&
      ((item.extension || '').toLowerCase() === 'zip' || item.name.toLowerCase().endsWith('.zip'))
    );
  };

  // Close 3-dot menu when clicking outside
  useEffect(() => {
    const handleDocumentClick = () => {
      setActiveMenuPath(null);
    };
    if (activeMenuPath) {
      document.addEventListener('click', handleDocumentClick);
      return () => document.removeEventListener('click', handleDocumentClick);
    }
  }, [activeMenuPath]);

  // Execute zip compression
  const handleZipItem = async (item: FileItem) => {
    if (disabled || isDeleting || Boolean(zippingPath) || Boolean(unzippingPath)) return;
    setZippingPath(item.path);
    setActiveMenuPath(null);
    setActionFeedback(null);

    try {
      const res = await storageService.zipFile(item.path);
      setActionFeedback({
        type: 'success',
        message: `Successfully created "${res.archiveName}" (${formatBytes(res.size)}).`,
      });
      onZipSuccess?.(res.archivePath);

      // Refresh directory so new zip file appears
      await loadDirectory(currentPath);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err.message || `Failed to zip "${item.name}".`,
      });
    } finally {
      setZippingPath(null);
    }
  };

  // Execute unzip extraction
  const handleUnzipItem = async (item: FileItem) => {
    if (disabled || isDeleting || Boolean(zippingPath) || Boolean(unzippingPath)) return;
    setUnzippingPath(item.path);
    setActiveMenuPath(null);
    setActionFeedback(null);

    try {
      const res = await storageService.unzipFile(item.path);
      setActionFeedback({
        type: 'success',
        message: `Successfully extracted "${res.archiveName}" into folder "${res.folderName}".`,
      });
      onUnzipSuccess?.(res.extractedTo);

      // Refresh directory so extracted folder appears
      await loadDirectory(currentPath);
    } catch (err: any) {
      setActionFeedback({
        type: 'error',
        message: err.message || `Failed to extract "${item.name}".`,
      });
    } finally {
      setUnzippingPath(null);
    }
  };

  // Filtered & sorted items
  const processedItems = useMemo(() => {
    let result = [...items];

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.extension && item.extension.toLowerCase().includes(q))
      );
    }

    // Sort items
    result.sort((a, b) => {
      if (sortField === 'type') {
        if (a.type !== b.type) {
          return a.type === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      }

      let comparison = 0;
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      } else if (sortField === 'size') {
        comparison = a.size - b.size;
      } else if (sortField === 'modifiedAt') {
        comparison = new Date(a.modifiedAt).getTime() - new Date(b.modifiedAt).getTime();
      }

      return sortDir === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [items, searchQuery, sortField, sortDir]);

  // Clickable breadcrumb segments
  const breadcrumbs = useMemo(() => {
    if (!currentPath) return [];
    const parts = currentPath.split(/[\/\\]/).filter(Boolean);
    const crumbs: { name: string; fullPath: string }[] = [];
    const isWindows = currentPath.includes(':');

    let acc = isWindows ? '' : '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (isWindows && i === 0) {
        acc = `${p}\\`;
      } else if (isWindows) {
        acc = `${acc}${acc.endsWith('\\') ? '' : '\\'}${p}`;
      } else {
        acc = `${acc}/${p}`;
      }
      crumbs.push({ name: p, fullPath: acc });
    }
    const scopedRoot = sharedRoot || homePath;
    return crumbs.filter(({ fullPath }) => fullPath !== scopedRoot && !scopedRoot.startsWith(`${fullPath}/`));
  }, [currentPath, sharedRoot, homePath]);

  // Quick shortcuts
  const shortcuts = useMemo(() => {
    if (!homePath) return [];
    return [
      { label: 'Home', icon: Home, path: homePath },
      ...sharedPaths.map((path) => ({ label: path, icon: HardDrive, path })),
    ];
  }, [homePath, sharedPaths]);

  // Render appropriate file type icon
  const renderFileIcon = (item: FileItem, sizeClass = 'w-4 h-4') => {
    if (item.type === 'directory') {
      return (
        <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 shrink-0">
          <Folder className={sizeClass} />
        </div>
      );
    }

    const ext = (item.extension || '').toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
          <FileImage className={sizeClass} />
        </div>
      );
    }
    if (['zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 shrink-0">
          <FileArchive className={sizeClass} />
        </div>
      );
    }
    if (
      [
        'js',
        'ts',
        'jsx',
        'tsx',
        'py',
        'sh',
        'json',
        'html',
        'css',
        'yml',
        'yaml',
        'c',
        'cpp',
        'rs',
        'go',
      ].includes(ext)
    ) {
      return (
        <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
          <FileCode className={sizeClass} />
        </div>
      );
    }
    if (['mp4', 'mkv', 'avi', 'mov', 'webm'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 shrink-0">
          <Film className={sizeClass} />
        </div>
      );
    }
    if (['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shrink-0">
          <Music className={sizeClass} />
        </div>
      );
    }
    if (['pdf', 'txt', 'md', 'doc', 'docx', 'csv', 'log', 'xlsx'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
          <FileText className={sizeClass} />
        </div>
      );
    }
    return (
      <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 shrink-0">
        <File className={sizeClass} />
      </div>
    );
  };

  // Render 3-dotted actions menu for file management
  const renderItemMenu = (item: FileItem) => {
    if (mode !== 'manage' && !allowZip && !allowDelete) return null;
    const isItemZip = isZip(item);
    const isBusy = zippingPath === item.path || unzippingPath === item.path;
    const isMenuOpen = activeMenuPath === item.path;

    return (
      <div className="relative" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          title={`Options for ${item.name}`}
          aria-label={`Options for ${item.name}`}
          disabled={disabled || isDeleting || Boolean(zippingPath) || Boolean(unzippingPath)}
          onClick={(e) => {
            e.stopPropagation();
            setActiveMenuPath((prev) => (prev === item.path ? null : item.path));
          }}
          className={`p-1.5 rounded-lg transition ${
            isMenuOpen
              ? 'bg-slate-700 text-slate-100 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          } disabled:opacity-50`}
        >
          {isBusy ? (
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          ) : (
            <MoreVertical className="w-4 h-4" />
          )}
        </button>

        {/* Dropdown Menu */}
        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-slate-900 border border-slate-700 shadow-xl shadow-black/80 py-1.5 z-40 font-mono text-xs animate-in fade-in zoom-in-95 duration-100"
          >
            {mode === 'manage' && item.type === 'file' && (
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-slate-200 hover:bg-slate-800"
                onClick={() => {
                  setActiveMenuPath(null);
                  storageService.downloadFile(item.path, item.name).catch((error: Error) => setDirError(error.message));
                }}
              >
                Download
              </button>
            )}
            {/* Extract / Unzip: ONLY for already zipped files */}
            {allowZip && isItemZip && (
              <button
                type="button"
                disabled={isBusy || disabled}
                onClick={() => {
                  setActiveMenuPath(null);
                  handleUnzipItem(item);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-emerald-300 hover:bg-emerald-500/10 transition"
              >
                <FolderArchive className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Extract (Unzip)</span>
              </button>
            )}

            {/* Compress / Zip: ONLY if NOT already zipped */}
            {allowZip && !isItemZip && (
              <button
                type="button"
                disabled={isBusy || disabled}
                onClick={() => {
                  setActiveMenuPath(null);
                  handleZipItem(item);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-indigo-300 hover:bg-indigo-500/10 transition"
              >
                <FileArchive className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span>Compress to ZIP</span>
              </button>
            )}

            {/* Delete: Files or Folders */}
            {allowDelete && (
              <button
                type="button"
                disabled={isBusy || disabled}
                onClick={() => {
                  setActiveMenuPath(null);
                  setItemToDelete(item);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-rose-400 hover:bg-rose-500/10 border-t border-slate-800/80 transition"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{item.type === 'directory' ? 'Delete Folder' : 'Delete File'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`rounded-2xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden flex flex-col ${
        compact ? 'max-h-[600px]' : 'min-h-[520px]'
      } ${className}`}
    >
      {/* ── Explorer Header & Overview ──────────────────────────────── */}
      {(title || description) && (
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div>
            {title && <h3 className="text-base font-semibold text-slate-100">{title}</h3>}
            {description && <p className="text-xs text-slate-400 mt-0.5">{description}</p>}
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {mode === 'picker' ? 'Picker Mode' : 'Explorer Mode'}
            </span>
          </div>
        </div>
      )}

      {/* ── Control Bar: Shortcuts, Manual Toggle & View Switcher ─────── */}
      <div className="p-4 border-b border-slate-800/80 bg-slate-950/40 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Quick Location Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">Locations:</span>
            {shortcuts.map((sc) => {
              const Icon = sc.icon;
              const isCurrent = currentPath === sc.path;
              return (
                <button
                  key={sc.label}
                  type="button"
                  disabled={loading || disabled}
                  onClick={() => loadDirectory(sc.path)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition border ${
                    isCurrent
                      ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40 font-medium'
                      : 'bg-slate-800 hover:bg-slate-700/80 text-slate-300 border-slate-700/70 hover:border-slate-600'
                  } disabled:opacity-50`}
                >
                  <Icon className="w-3 h-3 text-slate-400" />
                  <span>{sc.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Controls: View Toggle & Manual Path Toggle */}
          <div className="flex items-center gap-2">
            {!compact && (
              <div className="flex items-center bg-slate-800/80 p-0.5 rounded-lg border border-slate-700">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  className={`p-1.5 rounded-md text-xs transition ${
                    viewMode === 'list'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ListIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid view"
                  className={`p-1.5 rounded-md text-xs transition ${
                    viewMode === 'grid'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-slate-200 transition px-2 py-1 rounded-lg bg-slate-800/80 border border-slate-700 hover:bg-slate-750"
            >
              <SlidersHorizontal className="w-3 h-3 text-slate-400" />
              <span>{showManual ? 'Hide Path' : 'Direct Path'}</span>
            </button>
          </div>
        </div>

        {/* Breadcrumb Path Bar & Up / Refresh Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!parentPath || loading || disabled}
            onClick={() => parentPath && loadDirectory(parentPath)}
            title={parentPath ? `Up to ${parentPath}` : 'At root directory'}
            className="p-1.5 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
          >
            <CornerLeftUp className="w-4 h-4" />
          </button>

          {/* Clickable breadcrumbs */}
          <div className="flex-1 flex items-center gap-1 px-3 py-1.5 bg-slate-800/90 border border-slate-700/80 rounded-xl overflow-x-auto text-xs font-mono scrollbar-none">
            <HardDrive className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <button
              type="button"
              onClick={() => loadDirectory(sharedRoot || homePath || undefined)}
              className="text-slate-400 hover:text-slate-200 transition shrink-0"
            >
              {sharedRoot || homePath || '/'}
            </button>
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.fullPath}>
                <ChevronRight className="w-3 h-3 text-slate-600 shrink-0" />
                <button
                  type="button"
                  onClick={() => loadDirectory(crumb.fullPath)}
                  className={`truncate shrink-0 transition ${
                    idx === breadcrumbs.length - 1
                      ? 'text-indigo-400 font-semibold'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <button
            type="button"
            disabled={loading || disabled}
            onClick={() => loadDirectory(currentPath)}
            title="Refresh directory"
            className="p-1.5 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 disabled:opacity-40 transition shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
        </div>

        {/* Optional Manual Path Input Field */}
        {showManual && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualPathInput.trim()) {
                loadDirectory(manualPathInput.trim());
              }
            }}
            className="flex items-center gap-2 pt-1 animate-in fade-in duration-150"
          >
            <input
              type="text"
              value={manualPathInput}
              onChange={(e) => setManualPathInput(e.target.value)}
              placeholder="/home/task-manager/Documents"
              className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading || !manualPathInput.trim()}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-mono transition disabled:opacity-50"
            >
              Go
            </button>
          </form>
        )}

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Live Search */}
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files or folders in current directory..."
              className="w-full pl-8 pr-8 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort dropdown */}
          <div className="flex items-center gap-1.5 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={`${sortField}-${sortDir}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split('-') as [SortField, SortDirection];
                setSortField(f);
                setSortDir(d);
              }}
              className="px-2.5 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs font-mono text-slate-300 focus:outline-none focus:border-indigo-500"
            >
              <option value="type-asc">Folders First</option>
              <option value="name-asc">Name (A → Z)</option>
              <option value="name-desc">Name (Z → A)</option>
              <option value="size-desc">Size (Largest)</option>
              <option value="size-asc">Size (Smallest)</option>
              <option value="modifiedAt-desc">Modified (Newest)</option>
              <option value="modifiedAt-asc">Modified (Oldest)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Status Feedback Notification ────────────────────────────── */}
      {actionFeedback && (
        <div
          className={`px-4 py-2.5 text-xs flex items-center justify-between border-b shrink-0 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-slate-200 ml-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Multi-Select Count & Clear Banner ────────────────────────── */}
      {multiSelect && selectedFiles.length > 0 && (
        <div className="px-4 py-2 bg-indigo-500/15 border-b border-indigo-500/30 flex items-center justify-between text-xs font-mono text-indigo-300 shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            <span className="font-semibold text-indigo-200">
              {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectFiles?.([])}
            className="text-xs text-indigo-400 hover:text-indigo-200 underline transition"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* ── File Listing Body ────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4 min-h-[220px]">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 space-y-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
            <p className="text-xs font-mono">Reading files on Raspberry Pi...</p>
          </div>
        ) : dirError ? (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to browse directory</p>
              <p className="text-[11px] text-rose-400 mt-0.5">{dirError}</p>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => loadDirectory(currentPath || homePath || undefined)}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 text-xs font-mono transition"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => loadDirectory(homePath || undefined)}
                  className="text-xs font-mono text-rose-200 underline hover:text-white"
                >
                  Return to Home directory
                </button>
              </div>
            </div>
          </div>
        ) : processedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 space-y-2 text-slate-500 text-center">
            <Folder className="w-8 h-8 text-slate-600 stroke-1" />
            <p className="text-xs font-semibold text-slate-400">
              {searchQuery ? `No matches for "${searchQuery}"` : 'This directory is empty'}
            </p>
            <p className="text-[10px] text-slate-500">
              {searchQuery
                ? 'Try a different search keyword.'
                : 'Navigate to another directory or add files to this location.'}
            </p>
          </div>
        ) : viewMode === 'grid' && !compact ? (
          /* ── Grid View ────────────────────────────────────────────── */
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {processedItems.map((item) => {
              const isDir = item.type === 'directory';
              const isSelected = isItemSelected(item);

              return (
                <div
                  key={item.path}
                  onClick={() => handleItemClick(item)}
                  className={`group relative p-3 rounded-xl border flex flex-col items-center text-center transition cursor-pointer select-none ${
                    isDir
                      ? 'bg-slate-800/40 hover:bg-slate-800/80 border-slate-800 hover:border-sky-500/40'
                      : isSelected
                      ? 'bg-indigo-600/15 border-indigo-500 ring-2 ring-indigo-500/40 shadow-lg'
                      : 'bg-slate-900/50 hover:bg-slate-800/60 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  {/* Selection Badge for Grid View */}
                  {!isDir && isSelected && (
                    <div className="absolute top-2 left-2 z-20 w-4 h-4 rounded bg-indigo-600 text-white flex items-center justify-center shadow">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}

                  {/* 3-dotted Action Menu (Storage / Manage mode) */}
                  {(allowZip || allowDelete) && (
                    <div className="absolute top-2 right-2 z-20">
                      {renderItemMenu(item)}
                    </div>
                  )}

                  {/* Icon */}
                  <div className="my-2">{renderFileIcon(item, 'w-6 h-6')}</div>

                  {/* Name */}
                  <span
                    className={`text-xs font-mono font-medium truncate w-full px-1 ${
                      isSelected
                        ? 'text-indigo-200 font-semibold'
                        : isDir
                        ? 'text-slate-200 group-hover:text-sky-300'
                        : 'text-slate-300'
                    }`}
                    title={item.name}
                  >
                    {item.name}
                  </span>

                  {/* Size or directory badge */}
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                    {isDir ? (
                      <span className="text-sky-400">Folder</span>
                    ) : (
                      <span>{formatBytes(item.size)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ── List View ────────────────────────────────────────────── */
          <div className="space-y-1">
            {processedItems.map((item) => {
              const isDir = item.type === 'directory';
              const isSelected = isItemSelected(item);

              return (
                <div
                  key={item.path}
                  onClick={() => handleItemClick(item)}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition cursor-pointer select-none ${
                    isDir
                      ? 'bg-slate-800/40 hover:bg-slate-800/80 border-slate-800 hover:border-sky-500/40'
                      : isSelected
                      ? 'bg-indigo-600/15 border-indigo-500 ring-1 ring-indigo-500/50 shadow-sm'
                      : 'bg-slate-900/50 hover:bg-slate-800/60 border-slate-800/70 hover:border-slate-700'
                  }`}
                >
                  {/* Left: Icon & File info */}
                  <div className="flex items-center gap-3 min-w-0">
                    {renderFileIcon(item)}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-mono font-medium truncate ${
                            isSelected
                              ? 'text-indigo-200 font-semibold'
                              : isDir
                              ? 'text-slate-200 hover:text-sky-300'
                              : 'text-slate-300'
                          }`}
                          title={item.name}
                        >
                          {item.name}
                        </span>
                        {isDir && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                            Folder
                          </span>
                        )}
                        {!isDir && item.extension && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono uppercase bg-slate-800 text-slate-400 border border-slate-700 shrink-0">
                            .{item.extension}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono text-slate-500 truncate flex items-center gap-2 mt-0.5">
                        {!isDir && (
                          <>
                            <span>{formatBytes(item.size)}</span>
                            <span>·</span>
                          </>
                        )}
                        <span>{formatDate(item.modifiedAt)}</span>
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions (3-dot Menu or Picker Selection) */}
                  <div className="shrink-0 flex items-center gap-1.5">
                    {(allowZip || allowDelete) && renderItemMenu(item)}

                    {!isDir && (mode === 'picker' || onSelectFile || onSelectFiles) ? (
                      <div
                        className={`w-5 h-5 ${
                          multiSelect ? 'rounded-md' : 'rounded-full'
                        } flex items-center justify-center border transition ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'border-slate-700 text-transparent hover:border-slate-600'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Explorer Footer Bar ──────────────────────────────────────── */}
      <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs font-mono text-slate-400 shrink-0">
        <div>
          <span>{processedItems.length} items</span>
          {searchQuery && (
            <span className="text-indigo-400 ml-1.5">(filtered by &quot;{searchQuery}&quot;)</span>
          )}
        </div>
        <div className="text-[11px] text-slate-500 truncate max-w-[280px] sm:max-w-md">
          {currentPath}
        </div>
      </div>

      {/* ── Delete Confirmation Dialog ──────────────────────────────── */}
      <ConfirmDialog
        isOpen={Boolean(itemToDelete)}
        title={`Delete ${itemToDelete?.type === 'directory' ? 'Folder' : 'File'}?`}
        description={
          itemToDelete ? (
            <div className="space-y-2">
              <p>
                Are you sure you want to permanently delete{' '}
                <strong className="text-slate-100 font-mono">{itemToDelete.name}</strong>?
              </p>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 space-y-1">
                <div>
                  <span className="text-slate-500">Path: </span>
                  <span className="break-all">{itemToDelete.path}</span>
                </div>
                {itemToDelete.type === 'file' && (
                  <div>
                    <span className="text-slate-500">Size: </span>
                    <span>{formatBytes(itemToDelete.size)}</span>
                  </div>
                )}
              </div>
              <p className="text-rose-400 text-[11px]">
                This action is irreversible and will delete the item from the Raspberry Pi storage.
              </p>
            </div>
          ) : null
        }
        confirmLabel="Delete Permanently"
        cancelLabel="Cancel"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
};
