import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockResolvedValue({ error: null }),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'https://cdn.example/products/img.png' } })),
      })),
    },
  })),
}));

describe('Supabase Admin Storage Upload Validation', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key');
  });

  it('rejects unsupported MIME types before uploading', async () => {
    const { uploadAdminStorageAsset } = await import('../lib/supabase');
    const badFile = new File(['hello'], 'script.svg', { type: 'image/svg+xml' });

    await expect(uploadAdminStorageAsset(badFile, 'products')).rejects.toThrow(
      'Invalid file type. Only JPEG, PNG, WEBP, and GIF images are permitted.',
    );
  });

  it('rejects files larger than 5 MB', async () => {
    const { uploadAdminStorageAsset } = await import('../lib/supabase');
    const bigFile = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.png', { type: 'image/png' });

    await expect(uploadAdminStorageAsset(bigFile, 'products')).rejects.toThrow(
      'File size must be between 1 byte and 5 MB.',
    );
  });

  it('accepts valid image uploads within size limits', async () => {
    const { uploadAdminStorageAsset } = await import('../lib/supabase');
    const validFile = new File([new Uint8Array(1024)], 'tomatoes.png', { type: 'image/png' });

    const url = await uploadAdminStorageAsset(validFile, 'products');
    expect(url).toBe('https://cdn.example/products/img.png');
  });
});
