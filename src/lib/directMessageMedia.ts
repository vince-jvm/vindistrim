export const DIRECT_MESSAGE_MEDIA_BUCKET = 'direct-message-media';
export const DIRECT_MESSAGE_MEDIA_MAX_BYTES = 50 * 1024 * 1024;
export const DIRECT_MESSAGE_VIDEO_MAX_SECONDS = 30;
export const DIRECT_MESSAGE_MEDIA_TTL_MS = 24 * 60 * 60 * 1000;

export interface SavedDirectMessageMedia {
  id: string;
  userId: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  savedAt: string;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Local attachment storage is not available in this browser.'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('VindiStreamDirectMessages', 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('attachments')) {
        database.createObjectStore('attachments', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local attachment storage.'));
    request.onblocked = () => reject(new Error('Local attachment storage is blocked by another browser tab.'));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

export async function saveDirectMessageMedia(
  userId: string,
  messageId: string,
  blob: Blob,
  filename: string,
): Promise<void> {
  const database = await openDatabase();
  const record: SavedDirectMessageMedia = {
    id: messageId,
    userId,
    blob,
    filename,
    mimeType: blob.type,
    savedAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('attachments', 'readwrite');
    transaction.objectStore('attachments').put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save this attachment on the device.'));
    transaction.onabort = () => reject(transaction.error || new Error('Local attachment save was cancelled.'));
  });
}

export async function getDirectMessageMedia(
  userId: string,
  messageId: string,
): Promise<SavedDirectMessageMedia | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('attachments', 'readonly');
    const request = transaction.objectStore('attachments').get(messageId);
    request.onsuccess = () => {
      const record = request.result as SavedDirectMessageMedia | undefined;
      resolve(record?.userId === userId ? record : null);
    };
    request.onerror = () => reject(request.error || new Error('Could not read the local attachment.'));
  });
}
