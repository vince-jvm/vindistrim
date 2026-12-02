import { supabase } from '@/lib/supabase';

export const STORAGE_BUCKETS = {
  adImage: 'ad-image',
  storeProducts: 'store-products',
  storeLogo: 'store-logo',
  profilePicture: 'profile-picture',
  assignmentDocuments: 'assignment-documents',
} as const;

export interface UploadToBucketOptions {
  bucketName: string;
  userId?: string;
  folder?: string;
  fileName?: string;
  upsert?: boolean;
  contentType?: string;
}

export interface UploadToBucketResult {
  path: string;
  publicUrl: string;
}

export async function uploadLocalFileToBucket(file: File, options: UploadToBucketOptions): Promise<UploadToBucketResult> {
  const bucketName = options.bucketName;
  const safeName = (options.fileName || file.name).replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '-');
  const timestamp = Date.now();
  const folder = options.folder || 'uploads';
  const userId = options.userId || 'anonymous';
  const path = `${folder}/${userId}/${timestamp}-${safeName}`;

  const { error } = await supabase.storage.from(bucketName).upload(path, file, {
    cacheControl: '3600',
    upsert: options.upsert ?? true,
    contentType: options.contentType || file.type || 'application/octet-stream',
  });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from(bucketName).getPublicUrl(path);

  return {
    path,
    publicUrl: data.publicUrl,
  };
}

export const BUCKET_CREATION_SNIPPET = `
# Supabase CLI example for creating the buckets used by the app
supabase storage create-bucket ad-image --public
supabase storage create-bucket store-products --public
supabase storage create-bucket store-logo --public
supabase storage create-bucket profile-picture --public
supabase storage create-bucket assignment-documents --public
`;
