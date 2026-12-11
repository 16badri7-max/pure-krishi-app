import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
export const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
export const backendApiUrl = ((import.meta.env.VITE_API_URL as string | undefined)?.trim() || '').replace(/\/$/, '');
export const aiServiceUrl = ((import.meta.env.VITE_AI_URL as string | undefined)?.trim() || '').replace(/\/$/, '');

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project') &&
    !supabaseUrl.includes('placeholder'),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'pure_krishi_admin_sb_session',
      },
    })
  : null;

export async function uploadAdminStorageAsset(
  file: File,
  folder: 'products' | 'avatars' | 'documents' | 'inspections',
): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase storage is not configured.');
  }
  const safeExt = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const bucketsToTry = ['pure-krishi-assets', 'product-images', 'public'];
  for (const bucket of bucketsToTry) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: true,
    });
    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    }
  }
  throw new Error('No writable public Supabase Storage bucket found. Paste an image URL instead.');
}
