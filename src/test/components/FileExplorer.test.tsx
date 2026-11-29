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
  ],
  count: 3,
};

vi.mock('../../services/storageService', () => ({
  storageService: {
    browseFiles: vi.fn(),
    deleteFile: vi.fn(),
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
  });

  it('renders directory contents and items in manage mode with delete action', async () => {
    render(<FileExplorer mode="manage" title="Storage File Explorer" />);

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(screen.getByText('photo.png')).toBeInTheDocument();

    const deleteButtons = screen.getAllByTitle(/Delete /i);
    expect(deleteButtons.length).toBe(3);
  });

  it('renders in picker mode and selects a file on click', async () => {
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

    // In picker mode with allowDelete=false, delete buttons should not exist
    expect(screen.queryAllByTitle(/Delete /i).length).toBe(0);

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

  it('opens confirmation modal and executes deletion when confirmed', async () => {
    const onDeleteSuccess = vi.fn();

    render(
      <FileExplorer
        mode="manage"
        allowDelete={true}
        onDeleteSuccess={onDeleteSuccess}
      />
    );

    expect(await screen.findByText('notes.txt')).toBeInTheDocument();

    // Click delete on notes.txt
    const deleteBtn = screen.getByTitle('Delete notes.txt');
    fireEvent.click(deleteBtn);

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
});
