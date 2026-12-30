import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/common/Toast';
import type { Vision } from '../../utils/companyProfile';

// Settings → Company → Edit vision with its Banner photo (ADR 0077; UI-CONVENTIONS §5 "Settings → Company"): the words are
// saved first, then the photo. A photo that fails leaves the words saved and the pop-up open, saying so; Save again sends
// both. The settings and banner calls are faked; the pop-up, the photo field and the banner run for real.

const api = vi.hoisted(() => ({
  patchSetting: vi.fn(async (key: string, value: unknown) => ({ key, value })),
  uploadVisionBanner: vi.fn(async (_photo: Blob) => ({ imageId: 'img-new' })),
  removeVisionBanner: vi.fn(async () => ({})),
  fetchVisionBanner: vi.fn(async (_id: string) => new Blob(['png'], { type: 'image/png' })),
  shrinkPhoto: vi.fn(async (file: Blob) => new Blob([file], { type: 'image/jpeg' })),
}));
vi.mock('../../api/settings.js', () => ({ patchSetting: api.patchSetting }));
vi.mock('../../api/visionBanner.js', async orig => ({
  ...(await orig<typeof import('../../api/visionBanner.js')>()),
  uploadVisionBanner: api.uploadVisionBanner, removeVisionBanner: api.removeVisionBanner, fetchVisionBanner: api.fetchVisionBanner,
}));
vi.mock('../../utils/shrinkPhoto.js', () => ({ shrinkPhoto: api.shrinkPhoto }));
vi.mock('../../hooks/useBlobUrl.js', () => ({ useBlobUrl: (b: Blob | null | undefined) => (b ? 'blob:photo' : null) }));
vi.mock('../../hooks/useIsMobile.js', () => ({ useIsMobile: () => ({ isMobile: false }) }));

const { default: VisionBanner } = await import('../../pages/company/VisionBanner.js');

const VISION: Vision = { text: 'Every child loved, every day.', zh: null };
const onSaved = vi.fn();
const onPhoto = vi.fn();

function show(imageId: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}><ToastProvider>
      <VisionBanner vision={VISION} imageId={imageId} canEdit onSaved={onSaved} onPhoto={onPhoto} />
    </ToastProvider></QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Edit vision' }));
  return within(screen.getByRole('dialog'));
}
const pickPhoto = (dialog: ReturnType<typeof within>) => {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['big photo'], 'garden.jpg', { type: 'image/jpeg' })] } });
  return waitFor(() => expect(dialog.getByRole('button', { name: 'Replace photo' })).toBeTruthy());
};

beforeEach(() => {
  vi.clearAllMocks();
  api.uploadVisionBanner.mockImplementation(async () => ({ imageId: 'img-new' }));
  api.removeVisionBanner.mockImplementation(async () => ({}));
  api.patchSetting.mockImplementation(async (key: string, value: unknown) => ({ key, value }));
  // A wide photo (not "small"); jsdom has no image decoding.
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 2000, height: 1000, close: () => {} })));
});

describe('Settings → Company — the vision banner photo (ADR 0077)', () => {
  it('saves the words first, then the new photo — and closes once both are saved', async () => {
    const dialog = show(null);
    fireEvent.change(dialog.getByLabelText('Vision'), { target: { value: 'Every child known by name.' } });
    await pickPhoto(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.patchSetting).toHaveBeenCalledWith('company_vision', { text: 'Every child known by name.', zh: '' });
    expect(api.uploadVisionBanner).toHaveBeenCalledTimes(1);
    expect(api.patchSetting.mock.invocationCallOrder[0]).toBeLessThan(api.uploadVisionBanner.mock.invocationCallOrder[0]);
    expect(onPhoto).toHaveBeenCalledWith('img-new');
  });

  it('keeps the pop-up open when the photo fails — the words already saved, saying the photo wasn’t — and Save again sends both', async () => {
    api.uploadVisionBanner.mockRejectedValueOnce(new Error('Server down'));
    const dialog = show(null);
    fireEvent.change(dialog.getByLabelText('Vision'), { target: { value: 'Every child known by name.' } });
    await pickPhoto(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(dialog.getByText('Couldn’t save the photo. Try again.')).toBeTruthy());
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(onSaved).toHaveBeenCalledWith({ text: 'Every child known by name.', zh: null });
    expect(onPhoto).not.toHaveBeenCalled();
    // The photo is still chosen; Save sends the words and the photo again.
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.patchSetting).toHaveBeenCalledTimes(2);
    expect(api.uploadVisionBanner).toHaveBeenCalledTimes(2);
    expect(onPhoto).toHaveBeenCalledWith('img-new');
  });

  it('removes the photo only on Save — after the words — and keeps the pop-up open if removing it fails', async () => {
    api.removeVisionBanner.mockRejectedValueOnce(new Error('Server down'));
    const dialog = show('img-old');
    fireEvent.click(await dialog.findByRole('button', { name: 'Remove photo' }));
    expect(api.removeVisionBanner).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(dialog.getByText('Couldn’t save the photo. Try again.')).toBeTruthy());
    expect(api.patchSetting).toHaveBeenCalledTimes(1);
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.removeVisionBanner).toHaveBeenCalledTimes(2);
    expect(onPhoto).toHaveBeenCalledWith(null);
  });

  it('touches no photo when only the words change, and sends no photo when the words fail', async () => {
    const dialog = show('img-old');
    fireEvent.change(dialog.getByLabelText('Vision'), { target: { value: 'Kind hearts, bright minds.' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.uploadVisionBanner).not.toHaveBeenCalled();
    expect(api.removeVisionBanner).not.toHaveBeenCalled();

    cleanup();
    api.patchSetting.mockRejectedValueOnce(new Error('Keep it to 1,000 characters.'));
    const again = show('img-old');
    fireEvent.click(again.getByRole('button', { name: 'Remove photo' }));
    fireEvent.click(again.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(again.getByText('Keep it to 1,000 characters.')).toBeTruthy());
    expect(api.removeVisionBanner).not.toHaveBeenCalled();
  });
});
