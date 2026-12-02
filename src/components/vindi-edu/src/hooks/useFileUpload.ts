/**
 * File Upload Hook
 * Handles file uploads to Supabase edge function
 */

import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

interface UploadProgress {
  isLoading: boolean;
  progress: number;
  error: string | null;
  success: boolean;
  fileId: string | null;
}

export function useFileUpload() {
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    isLoading: false,
    progress: 0,
    error: null,
    success: false,
    fileId: null,
  });

  const uploadFile = useCallback(
    async (
      file: File,
      fileType: 'syllabus' | 'curriculum' | 'textbook' | 'notes' | 'lesson_plan' | 'assignment' | 'resource' | 'other',
      schoolId: string,
      options?: {
        description?: string;
        subject?: string;
        gradeLevel?: string;
      }
    ) => {
      setUploadProgress({
        isLoading: true,
        progress: 0,
        error: null,
        success: false,
        fileId: null,
      });

      try {
        // Get current user
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          throw new Error('You must be logged in to upload files');
        }

        // Convert file to base64
        const reader = new FileReader();
        const base64Promise = new Promise<string>((resolve, reject) => {
          reader.onload = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]); // Remove data:application/octet-stream; part
          };
          reader.onerror = reject;
        });

        reader.readAsDataURL(file);
        const base64Content = await base64Promise;

        setUploadProgress((prev) => ({ ...prev, progress: 30 }));

        // Call edge function
        const response = await supabase.functions.invoke('upload-file', {
          body: {
            fileName: file.name,
            fileType,
            fileSize: file.size,
            schoolId,
            base64Content,
            description: options?.description || '',
            subject: options?.subject || '',
            gradeLevel: options?.gradeLevel || '',
          },
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        if (response.error) {
          throw new Error(response.error.message || 'Upload failed');
        }

        setUploadProgress((prev) => ({ ...prev, progress: 100 }));

        // Wait a moment before showing success
        await new Promise((resolve) => setTimeout(resolve, 500));

        setUploadProgress({
          isLoading: false,
          progress: 100,
          error: null,
          success: true,
          fileId: response.data.fileId,
        });

        return response.data;
      } catch (error: any) {
        const errorMessage =
          error.message || 'An error occurred during upload';

        setUploadProgress({
          isLoading: false,
          progress: 0,
          error: errorMessage,
          success: false,
          fileId: null,
        });

        throw error;
      }
    },
    []
  );

  const resetProgress = useCallback(() => {
    setUploadProgress({
      isLoading: false,
      progress: 0,
      error: null,
      success: false,
      fileId: null,
    });
  }, []);

  return {
    uploadFile,
    uploadProgress,
    resetProgress,
  };
}

/**
 * Get file with generated content
 */
export async function getFile(fileId: string) {
  try {
    const { data, error } = await supabase
      .from('files')
      .select('*')
      .eq('id', fileId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching file:', error);
    throw error;
  }
}

/**
 * Get all files for a school
 */
export async function getSchoolFiles(schoolId: string, limit = 50) {
  try {
    const { data, error } = await supabase
      .from('files')
      .select('*')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching files:', error);
    throw error;
  }
}

/**
 * Get file download URL
 */
export function getFileDownloadUrl(storagePath: string) {
  const { data } = supabase.storage.from('files').getPublicUrl(storagePath);
  return data.publicUrl;
}

/**
 * Delete a file
 */
export async function deleteFile(fileId: string, storagePath: string) {
  try {
    // Delete from storage
    const { error: deleteStorageError } = await supabase.storage
      .from('files')
      .remove([storagePath]);

    if (deleteStorageError) throw deleteStorageError;

    // Delete from database
    const { error: deleteDbError } = await supabase
      .from('files')
      .delete()
      .eq('id', fileId);

    if (deleteDbError) throw deleteDbError;
  } catch (error) {
    console.error('Error deleting file:', error);
    throw error;
  }
}

/**
 * Get file processing status
 */
export async function getFileStatus(fileId: string) {
  try {
    const { data, error } = await supabase
      .from('files')
      .select('status, generated_content, generated_summary, key_topics, processing_error')
      .eq('id', fileId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching file status:', error);
    throw error;
  }
}

/**
 * Watch file processing status with polling
 */
export async function watchFileStatus(
  fileId: string,
  onUpdate: (status: string, content?: any) => void,
  interval = 2000
) {
  return setInterval(async () => {
    const status = await getFileStatus(fileId);
    onUpdate(status.status, status);
  }, interval);
}
