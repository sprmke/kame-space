import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PropertyMediaUpload } from '@/features/dashboard/org/components/property-settings/PropertyMediaUpload';
import type { PropertyMediaItem } from '@/features/dashboard/org/lib/propertySettingsConstants';

const removeMedia = vi.hoisted(() => vi.fn());

vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({
  usePropertyIdParam: () => 'property-1',
}));
const mediaHook = vi.hoisted(() => () => ({
  upload: { mutateAsync: vi.fn(), isPending: false },
  remove: { mutateAsync: removeMedia, isPending: false },
}));
vi.mock('@/features/dashboard/org/hooks/useUploadPropertyMedia', () => ({
  useUploadPropertyMedia: mediaHook,
}));
vi.mock('@/features/dashboard/super-admin/hooks/useUploadDevelopmentMedia', () => ({
  useUploadDevelopmentMedia: mediaHook,
}));

const photo = (id: string, isPrimary = false) =>
  ({ id, url: `/${id}.jpg`, type: 'image', isPrimary }) as PropertyMediaItem;

async function removeFirstPhoto() {
  const opener = screen.getAllByRole<HTMLButtonElement>('button', { name: 'Remove photo' })[0];
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
  return opener;
}

describe('focus after removing a photo', () => {
  beforeEach(() => {
    removeMedia.mockReset();
  });

  it('stays in the media group while the photo is being removed', async () => {
    removeMedia.mockReturnValue(new Promise(() => {}));
    render(<PropertyMediaUpload items={[photo('a', true), photo('b')]} onChange={vi.fn()} />);
    const opener = await removeFirstPhoto();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(opener.disabled).toBe(true);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Property media' }))
    );
  });

  it('returns to the remove button when removing fails', async () => {
    let fail: (error: Error) => void = () => {};
    removeMedia.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    render(<PropertyMediaUpload items={[photo('a', true), photo('b')]} onChange={vi.fn()} />);
    const opener = await removeFirstPhoto();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    opener.blur();
    fail(new Error('offline'));
    await waitFor(() => expect(document.activeElement).toBe(opener));
    expect(opener.disabled).toBe(false);
  });
});
