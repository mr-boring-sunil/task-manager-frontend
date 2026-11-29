/**
 * Bluetooth Send File Modal
 * Modern visual file browser for selecting and sending files stored on the Raspberry Pi
 * to a paired Bluetooth device via OBEX Object Push.
 *
 * Distinguishes files from folders (folders cannot be sent and are opened on click).
 * Rendered via React Portal to document.body at z-[9999].
 * Raspberry Pi Task Manager — Dashboard
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Folder,
  File,
  FileText,
  FileImage,
  FileArchive,
  FileCode,
  CornerLeftUp,
  Home,
  Download,
  Inbox,
  Search,
  RefreshCw,
  Check,
  CheckCircle2,
  XCircle,
  Send,
  Loader2,
  HardDrive,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { BluetoothDevice, BluetoothFileTransferResult, PiFileItem } from '../../types/bluetooth';
import { useBluetooth } from '../../context/BluetoothContext';
import { bluetoothService } from '../../services/bluetoothService';
import { formatBytes } from '../../utils/formatBytes';

interface BluetoothSendFileModalProps {
  device: BluetoothDevice;
  onClose: () => void;
}

export const BluetoothSendFileModal: React.FC<BluetoothSendFileModalProps> = ({
  device,
  onClose,
}) => {
  const { sendFile } = useBluetooth();

  // File browser state
  const [currentPath, setCurrentPath] = useState<string>('');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [homePath, setHomePath] = useState<string>('');
  const [items, setItems] = useState<PiFileItem[]>([]);
  const [loadingDir, setLoadingDir] = useState<boolean>(true);
  const [dirError, setDirError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected file state
  const [selectedFile, setSelectedFile] = useState<PiFileItem | null>(null);

  // Manual path input mode (fallback toggle)
  const [showManual, setShowManual] = useState<boolean>(false);
  const [manualPath, setManualPath] = useState<string>('');

  // Transfer execution state
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BluetoothFileTransferResult | null>(null);

  // Escape key closes modal if not currently sending
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sending, onClose]);

  // Load directory items from Raspberry Pi backend
  const loadDirectory = useCallback(async (dirPath?: string) => {
    setLoadingDir(true);
    setDirError(null);
    try {
      const data = await bluetoothService.browseFiles(dirPath);
      setCurrentPath(data.currentPath);
      setParentPath(data.parentPath);
      setHomePath(data.homePath);
      setItems(data.items);
      setSearchQuery('');
    } catch (err: any) {
      setDirError(err.message || 'Failed to list directory contents on Raspberry Pi');
    } finally {
      setLoadingDir(false);
    }
  }, []);

  // Initial load on mount
  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  // Handle clicking an item: folders navigate inside, files toggle selection
  const handleItemClick = (item: PiFileItem) => {
    if (sending) return;

    if (item.type === 'directory') {
      // Folders navigate deeper into the directory tree
      loadDirectory(item.path);
    } else {
      // Files toggle or update selection
      if (selectedFile?.path === item.path) {
        setSelectedFile(null);
      } else {
        setSelectedFile(item);
        setManualPath(item.path);
        setResult(null);
      }
    }
  };

  // Filter items in current view by search query
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase().trim();
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, searchQuery]);

  // Split breadcrumbs for easy folder jumping
  const breadcrumbs = useMemo(() => {
    if (!currentPath) return [];
    const parts = currentPath.split('/').filter(Boolean);
    const crumbs: { name: string; fullPath: string }[] = [];
    let acc = '';
    for (const p of parts) {
      acc += `/${p}`;
      crumbs.push({ name: p, fullPath: acc });
    }
    return crumbs;
  }, [currentPath]);

  // Quick navigation shortcuts
  const shortcuts = useMemo(() => {
    if (!homePath) return [];
    return [
      { label: 'Home', icon: Home, path: homePath },
      { label: 'Inbox', icon: Inbox, path: `${homePath}/bluetooth-inbox` },
      { label: 'Downloads', icon: Download, path: `${homePath}/Downloads` },
      { label: 'Documents', icon: FileText, path: `${homePath}/Documents` },
    ];
  }, [homePath]);

  // Form submit handler
  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetFilePath = showManual ? manualPath.trim() : selectedFile?.path;
    if (!targetFilePath || sending) return;

    setSending(true);
    setResult(null);

    try {
      const res = await sendFile(device.mac, targetFilePath);
      setResult(res);
    } catch (err: any) {
      setResult({
        success: false,
        mac: device.mac,
        error: err.message || 'Bluetooth file transfer failed',
      });
    } finally {
      setSending(false);
    }
  };

  const effectivePath = showManual ? manualPath.trim() : selectedFile?.path;
  const canSend = !sending && Boolean(effectivePath);

  // Render appropriate icon based on file type / extension
  const renderItemIcon = (item: PiFileItem) => {
    if (item.type === 'directory') {
      return (
        <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 shrink-0">
          <Folder className="w-4 h-4" />
        </div>
      );
    }

    const ext = (item.extension || '').toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
          <FileImage className="w-4 h-4" />
        </div>
      );
    }
    if (['zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 shrink-0">
          <FileArchive className="w-4 h-4" />
        </div>
      );
    }
    if (['js', 'ts', 'jsx', 'tsx', 'py', 'sh', 'json', 'html', 'css', 'yml', 'yaml', 'c', 'cpp'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
          <FileCode className="w-4 h-4" />
        </div>
      );
    }
    if (['pdf', 'txt', 'md', 'doc', 'docx', 'csv', 'log'].includes(ext)) {
      return (
        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
          <FileText className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 shrink-0">
        <File className="w-4 h-4" />
      </div>
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={() => {
        if (!sending) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl shadow-black/80 overflow-hidden flex flex-col max-h-[90vh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Modal Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <div className="min-w-0 pr-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Select File to Send</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Raspberry Pi Storage
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
              Target: <strong className="text-slate-200">{device.name}</strong>{' '}
              <span className="text-slate-500">({device.mac})</span>
            </p>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Quick Location Shortcuts & Search ───────────────────────── */}
        <div className="p-4 border-b border-slate-800/80 bg-slate-950/40 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
                    disabled={loadingDir || sending}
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

            {/* Manual Path Switcher */}
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-slate-200 transition px-2 py-0.5 rounded hover:bg-slate-800"
            >
              <SlidersHorizontal className="w-3 h-3 text-slate-500" />
              <span>{showManual ? 'Hide Manual Path' : 'Manual Path'}</span>
            </button>
          </div>

          {/* Breadcrumb Path Bar & Up Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!parentPath || loadingDir || sending}
              onClick={() => parentPath && loadDirectory(parentPath)}
              title={parentPath ? `Up to ${parentPath}` : 'At root directory'}
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
            >
              <CornerLeftUp className="w-4 h-4" />
            </button>

            {/* Clickable breadcrumbs */}
            <div className="flex-1 flex items-center gap-1 px-3 py-1.5 bg-slate-800/80 border border-slate-700/70 rounded-xl overflow-x-auto text-xs font-mono scrollbar-none">
              <HardDrive className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <button
                type="button"
                onClick={() => loadDirectory('/')}
                className="text-slate-400 hover:text-slate-200 transition shrink-0"
              >
                /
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
              disabled={loadingDir || sending}
              onClick={() => loadDirectory(currentPath)}
              title="Refresh directory"
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 disabled:opacity-40 transition shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDir ? 'animate-spin text-indigo-400' : ''}`} />
            </button>
          </div>

          {/* Search / Filter within directory */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files or folders in current directory..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* ── Optional Manual Path Input ──────────────────────────────── */}
        {showManual && (
          <div className="px-5 py-3 bg-slate-950/60 border-b border-slate-800/80 space-y-1 animate-in fade-in duration-150">
            <label className="block text-[11px] font-medium text-slate-300">
              Direct File Path (Optional Manual Override)
            </label>
            <input
              type="text"
              value={manualPath}
              onChange={(e) => {
                setManualPath(e.target.value);
                setResult(null);
              }}
              placeholder="/home/task-manager/document.pdf"
              className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* ── File / Folder Listing Area ──────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 min-h-[220px] max-h-[380px] space-y-1.5">
          {loadingDir ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
              <p className="text-xs font-mono">Reading files on Raspberry Pi...</p>
            </div>
          ) : dirError ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2.5">
              <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to browse directory</p>
                <p className="text-[11px] text-rose-400 mt-0.5">{dirError}</p>
                <button
                  type="button"
                  onClick={() => loadDirectory(homePath)}
                  className="mt-2 text-xs font-mono text-rose-200 underline hover:text-white"
                >
                  Return to Home directory
                </button>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-2 text-slate-500 text-center">
              <Folder className="w-8 h-8 text-slate-600 stroke-1" />
              <p className="text-xs font-semibold text-slate-400">
                {searchQuery ? `No matches for "${searchQuery}"` : 'This directory is empty'}
              </p>
              <p className="text-[10px] text-slate-500">
                {searchQuery
                  ? 'Try a different search keyword.'
                  : 'Navigate to another folder or place files here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredItems.map((item) => {
                const isDir = item.type === 'directory';
                const isSelected = selectedFile?.path === item.path;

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
                    <div className="flex items-center gap-3 min-w-0">
                      {renderItemIcon(item)}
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
                        <p className="text-[10px] font-mono text-slate-500 truncate">
                          {isDir ? (
                            <span className="text-slate-500 italic">Click to open folder</span>
                          ) : (
                            <span>{formatBytes(item.size)}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Right side indicator: folder open cue or file select checkmark */}
                    <div className="shrink-0 flex items-center">
                      {isDir ? (
                        <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500 group-hover:text-sky-400">
                          <span className="hidden sm:inline">Open</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </div>
                      ) : (
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                            isSelected
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'border-slate-700 text-transparent hover:border-slate-600'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Status Feedback Banner ─────────────────────────────────── */}
        {result && (
          <div
            className={`px-5 py-2.5 border-t text-xs flex items-start gap-2 shrink-0 ${
              result.success
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="break-words">
              {result.success
                ? `Successfully sent ${result.fileName || 'file'} (${formatBytes(result.bytesTransferred || 0)})!`
                : result.error}
            </span>
          </div>
        )}

        {/* ── Footer / Selected File Action Bar ──────────────────────── */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          {/* Selected file preview */}
          <div className="min-w-0">
            {selectedFile ? (
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    Ready to send: <span className="text-indigo-300 font-mono">{selectedFile.name}</span>
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    {formatBytes(selectedFile.size)} · {selectedFile.path}
                  </p>
                </div>
              </div>
            ) : showManual && manualPath.trim() ? (
              <div className="text-xs font-mono text-slate-300 truncate">
                Manual path: <span className="text-indigo-300">{manualPath.trim()}</span>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">
                Select a file above to send. (Folders cannot be sent over Bluetooth)
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={handleSend}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition shadow-lg shadow-indigo-950/40 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending to {device.name}...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send File</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
