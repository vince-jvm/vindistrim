/**
 * Local Video Storage Manager
 * Handles storing and retrieving video content locally on user's device
 * Reduces cloud storage costs and enables offline access
 */

export interface LocalVideoFile {
  id: string;
  filename: string;
  blob: Blob;
  size: number;
  mimeType: string;
  createdAt: Date;
  metadata: {
    title: string;
    description?: string;
    sportType?: string;
    duration?: number;
    resolution?: string;
    venue?: string;
    channelId?: string;
    userId?: string;
  };
}

export interface StoragePermission {
  granted: boolean;
  directoryHandle?: FileSystemDirectoryHandle;
}

class LocalVideoStorage {
  private dbName = 'MOCVideoStorage';
  private dbVersion = 1;
  private db: IDBDatabase | null = null;
  private storagePermission: StoragePermission = { granted: false };

  constructor() {
    this.initDB();
  }

  private async initDB(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => {
        console.error('Failed to open local video storage database');
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        console.log('Local video storage database opened successfully');
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('videos')) {
          const store = db.createObjectStore('videos', { keyPath: 'id' });
          store.createIndex('channelId', 'metadata.channelId', { unique: false });
          store.createIndex('userId', 'metadata.userId', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
    });
  }

  /**
   * Request permission to access local file system for storage
   */
  async requestStoragePermission(): Promise<StoragePermission> {
    try {
      // Check if File System Access API is supported
      if ('showDirectoryPicker' in window) {
        const dirHandle = await (window as any).showDirectoryPicker({
          mode: 'readwrite',
          startIn: 'documents'
        });

        this.storagePermission = {
          granted: true,
          directoryHandle: dirHandle
        };

        // Store permission in localStorage for future sessions
        localStorage.setItem('mocStoragePermission', 'granted');
        localStorage.setItem('mocStorageDirName', dirHandle.name);

        console.log('Storage permission granted for directory:', dirHandle.name);
        return this.storagePermission;
      } else {
        // Fallback to IndexedDB only
        console.warn('File System Access API not supported, using IndexedDB only');
        this.storagePermission = { granted: true };
        localStorage.setItem('mocStoragePermission', 'granted');
        return this.storagePermission;
      }
    } catch (error) {
      console.error('Storage permission denied:', error);
      this.storagePermission = { granted: false };
      return this.storagePermission;
    }
  }

  /**
   * Check if we have storage permission
   */
  async checkStoragePermission(): Promise<boolean> {
    const stored = localStorage.getItem('mocStoragePermission');
    if (stored === 'granted') {
      this.storagePermission.granted = true;
      return true;
    }
    return false;
  }

  /**
   * Save video file locally
   */
  async saveVideo(videoFile: LocalVideoFile): Promise<string> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    // Save to IndexedDB
    const transaction = this.db.transaction(['videos'], 'readwrite');
    const store = transaction.objectStore('videos');

    const videoData = {
      ...videoFile,
      createdAt: videoFile.createdAt.toISOString()
    };

    return new Promise((resolve, reject) => {
      const request = store.add(videoData);

      request.onsuccess = async () => {
        const videoId = videoFile.id;

        // Also save to file system if permission granted
        if (this.storagePermission.granted && this.storagePermission.directoryHandle) {
          try {
            await this.saveToFileSystem(videoFile);
          } catch (fsError) {
            console.warn('Failed to save to file system, continuing with IndexedDB only:', fsError);
          }
        }

        console.log('Video saved locally:', videoId);
        resolve(videoId);
      };

      request.onerror = () => {
        console.error('Failed to save video to local storage');
        reject(request.error);
      };
    });
  }

  /**
   * Save video to file system (if permission granted)
   */
  private async saveToFileSystem(videoFile: LocalVideoFile): Promise<void> {
    if (!this.storagePermission.directoryHandle) {
      throw new Error('No file system permission');
    }

    // Create channel directory if it doesn't exist
    let channelDir: FileSystemDirectoryHandle;
    try {
      channelDir = await this.storagePermission.directoryHandle.getDirectoryHandle(
        videoFile.metadata.channelId || 'uncategorized',
        { create: true }
      );
    } catch (error) {
      // Fallback to root directory
      channelDir = this.storagePermission.directoryHandle;
    }

    // Create the file
    const fileHandle = await channelDir.getFileHandle(videoFile.filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(videoFile.blob);
    await writable.close();

    console.log('Video saved to file system:', videoFile.filename);
  }

  /**
   * Get video file from local storage
   */
  async getVideo(videoId: string): Promise<LocalVideoFile | null> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const transaction = this.db.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');

    return new Promise((resolve, reject) => {
      const request = store.get(videoId);

      request.onsuccess = () => {
        if (request.result) {
          const videoData = request.result;
          // Convert back to LocalVideoFile format
          const videoFile: LocalVideoFile = {
            ...videoData,
            createdAt: new Date(videoData.createdAt),
            blob: videoData.blob
          };
          resolve(videoFile);
        } else {
          resolve(null);
        }
      };

      request.onerror = () => {
        console.error('Failed to get video from local storage');
        reject(request.error);
      };
    });
  }

  /**
   * Get all videos for a channel
   */
  async getChannelVideos(channelId: string): Promise<LocalVideoFile[]> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const transaction = this.db.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');
    const index = store.index('channelId');

    return new Promise((resolve, reject) => {
      const request = index.getAll(channelId);

      request.onsuccess = () => {
        const videos = request.result.map((videoData: any) => ({
          ...videoData,
          createdAt: new Date(videoData.createdAt),
          blob: videoData.blob
        }));
        resolve(videos);
      };

      request.onerror = () => {
        console.error('Failed to get channel videos from local storage');
        reject(request.error);
      };
    });
  }

  /**
   * Get all videos for a user
   */
  async getUserVideos(userId: string): Promise<LocalVideoFile[]> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const transaction = this.db.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');
    const index = store.index('userId');

    return new Promise((resolve, reject) => {
      const request = index.getAll(userId);

      request.onsuccess = () => {
        const videos = request.result.map((videoData: any) => ({
          ...videoData,
          createdAt: new Date(videoData.createdAt),
          blob: videoData.blob
        }));
        resolve(videos);
      };

      request.onerror = () => {
        console.error('Failed to get user videos from local storage');
        reject(request.error);
      };
    });
  }

  /**
   * Delete video from local storage
   */
  async deleteVideo(videoId: string): Promise<void> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const transaction = this.db.transaction(['videos'], 'readwrite');
    const store = transaction.objectStore('videos');

    return new Promise((resolve, reject) => {
      const request = store.delete(videoId);

      request.onsuccess = () => {
        console.log('Video deleted from local storage:', videoId);
        resolve();
      };

      request.onerror = () => {
        console.error('Failed to delete video from local storage');
        reject(request.error);
      };
    });
  }

  /**
   * Get storage usage statistics
   */
  async getStorageStats(): Promise<{ totalVideos: number; totalSize: number; channels: string[] }> {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    const transaction = this.db.transaction(['videos'], 'readonly');
    const store = transaction.objectStore('videos');

    return new Promise((resolve, reject) => {
      const request = store.getAll();

      request.onsuccess = () => {
        const videos = request.result;
        const totalVideos = videos.length;
        const totalSize = videos.reduce((sum: number, video: any) => sum + video.size, 0);
        const channels = [...new Set(videos.map((video: any) => video.metadata.channelId).filter(Boolean))];

        resolve({
          totalVideos,
          totalSize,
          channels
        });
      };

      request.onerror = () => {
        console.error('Failed to get storage stats');
        reject(request.error);
      };
    });
  }

  /**
   * Create object URL for video blob (for video element src)
   */
  createVideoUrl(videoFile: LocalVideoFile): string {
    return URL.createObjectURL(videoFile.blob);
  }

  /**
   * Revoke object URL to free memory
   */
  revokeVideoUrl(url: string): void {
    URL.revokeObjectURL(url);
  }
}

// Export singleton instance
export const localVideoStorage = new LocalVideoStorage();