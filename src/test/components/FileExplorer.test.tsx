import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FileExplorer } from '../../components/explorer/FileExplorer';
import { storageService } from '../../services/storageService';
import { BrowseFilesResult } from '../../types/storage';

const mockBrowseResult: BrowseFilesResult = {
  currentPath: '/home/pi',
  parentPath: '/',
  homePath: '/home/pi',
  items: [
    {
      name: 'Documents',
      path: '/home/pi/Documents',
      type: 'directory',
      size: 0,
      extension: null,
      modifiedAt: '2026-11-20T10:00:00.000Z',
    },
    {
      name: 'notes.txt',
      path: '/home/pi/notes.txt',
      type: 'file',
      size: 2048,
      extension: 'txt',
      modifiedAt: '2026-11-21T12:00:00.000Z',
    },
    {
      name: 'photo.png',
      path: '/home/pi/photo.png',
      type: 'file',
      size: 1048576,
      extension: 'png',
      modifiedAt: '2026-11-22T14:00:00.000Z',
    },
    {
      name: 'archive.zip',
      path: '/home/pi/archive.zip',
      type: 'file',
      size: 4096,
      extension: 'zip',
      modifiedAt: '2026-11-23T16:00:00.000Z',
    },
  ],
  count: 4,
};

vi.mock('../../services/storageService', () => ({
  storageService: {
    browseFiles: vi.fn(),
    deleteFile: vi.fn(),
    zipFile: vi.fn(),
    unzipFile: vi.fn(),
  },
}));

describe('FileExplorer Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(storageService.browseFiles).mockResolvedValue(mockBrowseResult);
    vi.mocked(storageService.deleteFile).mockResolvedValue({
      success: true,
      path: '/home/pi/notes.txt',
      name: 'notes.txt',
      isDirectory: false,
    });
    vi.mocked(storageService.zipFile).mockResolvedValue({
      success: true,
      archivePath: '/home/pi/notes.zip',
      archiveName: 'notes.zip',
      sourcePath: '/home/pi/notes.txt',
      size: 512,
      isDirectory: false,
    });
    vi.mocked(storageService.unzipFile).mockResolvedValue({
      success: true,
      archivePath: '/home/pi/archive.zip',
      archiveName: 'archive.zip',
      extractedTo: '/home/pi/archive',
      folderName: 'archive',
      entryCount: 5,
    });
  });

  it('renders directory contents and items in manage mode with 3-dot options menu', async () => {
    render(<FileExplorer mode="manage" title="Storage File Explorer" />);

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(screen.getByText('photo.png')).toBeInTheDocument();

    const optionsButtons = screen.getAllByTitle(/Options for /i);
    expect(optionsButtons.length).toBe(4);
  });

  it('renders in picker mode and selects a file on click without 3-dot menu', async () => {
    const onSelectFile = vi.fn();
    render(
      <FileExplorer
        mode="picker"
        onSelectFile={onSelectFile}
        selectedFile={null}
        allowDelete={false}
      />
    );

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();

    // In picker mode with allowDelete=false, options 3-dot menus should not exist
    expect(screen.queryAllByTitle(/Options for /i).length).toBe(0);

    // Clicking file triggers onSelectFile with item
    fireEvent.click(screen.getByText('notes.txt'));
    expect(onSelectFile).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'notes.txt',
        path: '/home/pi/notes.txt',
      })
    );
  });

  it('filters items when typing into the search field', async () => {
    render(<FileExplorer mode="manage" />);

    expect(await screen.findByText('photo.png')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/search files or folders/i);
    fireEvent.change(searchInput, { target: { value: 'photo' } });

    expect(screen.getByText('photo.png')).toBeInTheDocument();
    expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
  });

  it('opens 3-dot menu and executes deletion when confirmed', async () => {
    const onDeleteSuccess = vi.fn();

    render(
      <FileExplorer
        mode="manage"
        allowDelete={true}
        onDeleteSuccess={onDeleteSuccess}
      />
    );

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();

    // Click 3-dot options menu for notes.txt
    const optionsBtn = screen.getByTitle('Options for notes.txt');
    fireEvent.click(optionsBtn);

    // Menu should show "Delete File"
    const deleteOption = screen.getByText('Delete File');
    fireEvent.click(deleteOption);

    // Confirm dialog should appear
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Are you sure you want to permanently delete/i)).toBeInTheDocument();

    // Confirm deletion
    const confirmBtn = screen.getByRole('button', { name: /Delete Permanently/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(storageService.deleteFile).toHaveBeenCalledWith('/home/pi/notes.txt');
      expect(onDeleteSuccess).toHaveBeenCalledWith('/home/pi/notes.txt');
    });
  });

  it('does not render "Open >" button or font for directories', async () => {
    render(<FileExplorer mode="manage" />);

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(screen.queryByText(/^Open$/i)).not.toBeInTheDocument();
  });

  it('allows zipping uncompressed files via 3-dot menu', async () => {
    const onZipSuccess = vi.fn();

    render(
      <FileExplorer
        mode="manage"
        allowZip={true}
        onZipSuccess={onZipSuccess}
      />
    );

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();

    // Click 3-dot menu on uncompressed file
    const optionsBtn = screen.getByTitle('Options for notes.txt');
    fireEvent.click(optionsBtn);

    // "Compress to ZIP" should be present
    const zipOption = screen.getByText('Compress to ZIP');
    expect(zipOption).toBeInTheDocument();

    fireEvent.click(zipOption);

    await waitFor(() => {
      expect(storageService.zipFile).toHaveBeenCalledWith('/home/pi/notes.txt');
      expect(onZipSuccess).toHaveBeenCalledWith('/home/pi/notes.zip');
    });
  });

  it('for already zipped files, 3-dot menu shows "Extract (Unzip)" and hides "Compress to ZIP"', async () => {
    const onUnzipSuccess = vi.fn();

    render(
      <FileExplorer
        mode="manage"
        allowZip={true}
        onUnzipSuccess={onUnzipSuccess}
      />
    );

    expect(await screen.findByText('archive.zip')).toBeInTheDocument();

    // Click 3-dot menu on already zipped file
    const optionsBtn = screen.getByTitle('Options for archive.zip');
    fireEvent.click(optionsBtn);

    // Extract should be present, Compress should NOT be present
    expect(screen.getByText('Extract (Unzip)')).toBeInTheDocument();
    expect(screen.queryByText('Compress to ZIP')).not.toBeInTheDocument();

    // Click Extract (Unzip)
    fireEvent.click(screen.getByText('Extract (Unzip)'));

    await waitFor(() => {
      expect(storageService.unzipFile).toHaveBeenCalledWith('/home/pi/archive.zip');
      expect(onUnzipSuccess).toHaveBeenCalledWith('/home/pi/archive');
    });
  });

  it('supports multiSelect picker mode with selection toggle and clear', async () => {
    const onSelectFiles = vi.fn();
    const selectedFiles = [mockBrowseResult.items[1]]; // notes.txt selected

    const { rerender } = render(
      <FileExplorer
        mode="picker"
        multiSelect={true}
        selectedFiles={selectedFiles}
        onSelectFiles={onSelectFiles}
      />
    );

    expect(await screen.findByText('1 file selected')).toBeInTheDocument();

    // Click on photo.png to select it
    const photoRow = screen.getByText('photo.png');
    fireEvent.click(photoRow);

    expect(onSelectFiles).toHaveBeenCalledWith([
      mockBrowseResult.items[1],
      mockBrowseResult.items[2],
    ]);

    // Rerender with 2 files selected
    rerender(
      <FileExplorer
        mode="picker"
        multiSelect={true}
        selectedFiles={[mockBrowseResult.items[1], mockBrowseResult.items[2]]}
        onSelectFiles={onSelectFiles}
      />
    );

    expect(screen.getByText('2 files selected')).toBeInTheDocument();

    // Click "Clear selection"
    const clearBtn = screen.getByText('Clear selection');
    fireEvent.click(clearBtn);

    expect(onSelectFiles).toHaveBeenCalledWith([]);
  });

  it('does not render default Downloads, Documents, or Inbox shortcut buttons in the toolbar', async () => {
    render(<FileExplorer mode="manage" />);

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Downloads' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Documents' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Inbox' })).not.toBeInTheDocument();
  });
});
