import { ensureFreshSession, invokeSupabaseFunction, supabase } from '@/lib/supabase';

const audioExtensions = new Set(['aac', 'aif', 'aiff', 'alac', 'amr', 'ape', 'flac', 'm4a', 'm4b', 'm4p', 'mid', 'midi', 'mka', 'mp3', 'mpc', 'oga', 'ogg', 'opus', 'ra', 'ram', 'wav', 'weba', 'wma']);

export interface StudioProductImage { url?: string; src?: string }
export interface StudioGenerationResult {
  plan?: string;
  copy_unlimited?: boolean;
  image_unlimited?: boolean;
  video_unlimited?: boolean;
  available?: boolean;
  configured?: boolean;
  copy?: { headline?: string; slogan?: string; product_description?: string; caption?: string; whatsapp?: string };
  copy_credits?: number;
  image_credits?: number;
  video_credits?: number;
  remaining?: number;
  path?: string;
  signed_url?: string;
  render_id?: string;
  usage_id?: string;
  status?: string;
  url?: string;
  reason?: string;
  error?: string;
}

export interface StudioProject {
  id: string;
  user_id: string;
  title: string;
  project_type: 'ad' | 'video' | 'copy';
  status: 'draft' | 'generating' | 'completed' | 'failed';
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface StudioProduct {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  images: Array<string | StudioProductImage> | StudioProductImage | null;
}

export async function getStudioProjects(): Promise<StudioProject[]> {
  const { data, error } = await supabase.from('marketing_studio_projects').select('*').order('updated_at', { ascending: false });
  if (error) throw error;
  return (data || []) as StudioProject[];
}

export async function getStudioProducts(userId: string): Promise<StudioProduct[]> {
  const { data, error } = await supabase.from('ecom_products')
    .select('id, name, description, price, images').eq('owner_id', userId).eq('status', 'active').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as StudioProduct[];
}

export async function saveStudioProject(project: Partial<StudioProject> & { config: Record<string, unknown> }): Promise<StudioProject> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Sign in to save your designs.');
  const record = { ...project, user_id: session.user.id, updated_at: new Date().toISOString() };
  const query = project.id
    ? supabase.from('marketing_studio_projects').update(record).eq('id', project.id).select('*').single()
    : supabase.from('marketing_studio_projects').insert(record).select('*').single();
  const { data, error } = await query;
  if (error) throw error;
  return data as StudioProject;
}

export async function deleteStudioProject(id: string): Promise<void> {
  const { data: assets, error: assetsError } = await supabase.from('marketing_studio_assets').select('storage_path').eq('project_id', id);
  if (assetsError) throw assetsError;
  const { error } = await supabase.from('marketing_studio_projects').delete().eq('id', id);
  if (error) throw error;
  if (assets?.length) {
    const { error: storageError } = await supabase.storage.from('marketing-studio').remove(assets.map((asset) => asset.storage_path));
    if (storageError) throw storageError;
  }
}

export async function uploadStudioAsset(projectId: string, file: File, kind: 'product_image' | 'business_logo' | 'music_track' | 'video'): Promise<{ path: string; signedUrl: string }> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Authentication required.');
  const candidateExtension = file.name.split('.').pop()?.toLowerCase() || '';
  const fileExtension = /^[a-z0-9]{1,10}$/.test(candidateExtension) ? candidateExtension : '';
  const audioType = file.type.startsWith('audio/') ? file.type : audioExtensions.has(fileExtension) ? `audio/${fileExtension}` : '';
  const allowed = kind === 'music_track'
    ? !!audioType
    : kind === 'video'
      ? file.type === 'video/mp4'
      : ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  const maxSize = kind === 'music_track' ? 15 * 1024 * 1024 : kind === 'video' ? 24 * 1024 * 1024 : 10 * 1024 * 1024;
  if (!allowed || file.size > maxSize) {
    if (kind === 'music_track') throw new Error('Choose an audio file up to 15 MB.');
    if (kind === 'video') throw new Error('Choose an MP4 video up to 24 MB.');
    throw new Error('Choose a JPG, PNG, or WebP image up to 10 MB.');
  }
  const extension = kind === 'music_track'
    ? fileExtension || audioType.split('/')[1].replace(/^x-/, '').replace(/[^a-z0-9]/g, '') || 'audio'
    : file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${session.user.id}/${projectId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('marketing-studio').upload(path, file, { contentType: kind === 'music_track' ? audioType : file.type, cacheControl: '3600' });
  if (uploadError) throw uploadError;
  const { error: rowError } = await supabase.from('marketing_studio_assets').insert({ project_id: projectId, user_id: session.user.id, asset_kind: kind, storage_path: path, metadata: { size: file.size, type: kind === 'music_track' ? audioType : file.type } });
  if (rowError) {
    await supabase.storage.from('marketing-studio').remove([path]);
    throw rowError;
  }
  const { data, error } = await supabase.storage.from('marketing-studio').createSignedUrl(path, 3600);
  if (error) throw error;
  return { path, signedUrl: data.signedUrl };
}

export async function getStudioAssetUrl(path: string, download = false): Promise<string> {
  if (!path.trim()) throw new Error('The saved asset path is missing. Replace the asset and try again.');
  const { data, error } = await supabase.storage.from('marketing-studio').createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export async function saveGeneratedStudioAsset(
  projectId: string,
  file: Blob,
  metadata: Record<string, unknown> = {},
): Promise<{ path: string; signedUrl: string }> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Authentication required.');
  if (file.type !== 'image/png' || file.size > 10 * 1024 * 1024) {
    throw new Error('Finished artwork must be a PNG no larger than 10 MB.');
  }

  const path = `${session.user.id}/${projectId}/${crypto.randomUUID()}.png`;
  const { error: uploadError } = await supabase.storage.from('marketing-studio').upload(path, file, {
    contentType: 'image/png',
    cacheControl: '3600',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const { error: rowError } = await supabase.from('marketing_studio_assets').insert({
    project_id: projectId,
    user_id: session.user.id,
    asset_kind: 'generated_image',
    storage_path: path,
    metadata,
  });
  if (rowError) {
    const { error: cleanupError } = await supabase.storage.from('marketing-studio').remove([path]);
    if (cleanupError) {
      throw new Error(`Could not save artwork: ${rowError.message}. Uploaded-file cleanup also failed: ${cleanupError.message}`);
    }
    throw rowError;
  }

  const { data, error } = await supabase.storage.from('marketing-studio').createSignedUrl(path, 3600);
  if (error) throw error;
  return { path, signedUrl: data.signedUrl };
}

export async function deleteStudioAsset(path: string): Promise<void> {
  if (!path.trim()) throw new Error('The saved asset path is missing.');
  const { data: assets, error: lookupError } = await supabase
    .from('marketing_studio_assets')
    .select('id, storage_path')
    .eq('storage_path', path)
    .limit(1);
  if (lookupError) throw lookupError;
  if (!assets?.length) return;

  const { error: rowError } = await supabase.from('marketing_studio_assets').delete().eq('id', assets[0].id);
  if (rowError) throw rowError;
  const { error: storageError } = await supabase.storage.from('marketing-studio').remove([assets[0].storage_path]);
  if (storageError) throw storageError;
}

export async function generateStudioAsset(input: Record<string, unknown>): Promise<StudioGenerationResult> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Authentication required.');
  return invokeSupabaseFunction('marketing-studio-generate', input, session.access_token);
}

export interface StudioBusiness {
  name: string;
  email: string | null;
  phone: string | null;
  logo_url: string | null;
  currency: string;
}

export async function getStudioBusiness(userId: string): Promise<StudioBusiness | null> {
  const { data, error } = await supabase.from('stores').select('name, email, phone, logo_url, currency').eq('user_id', userId).limit(1).maybeSingle();
  if (error) throw error;
  return data as StudioBusiness | null;
}