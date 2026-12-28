export type OfflineActionType =
  | 'service-chat-message'
  | 'profile-draft'
  | 'product-draft'
  | 'assignment-draft'
  | 'announcement-draft'
  | 'seller-prospect-draft'
  | 'user-preferences';

export interface OfflineAction<T = unknown> {
  id: string;
  type: OfflineActionType;
  userId: string;
  payload: T;
  status: 'pending' | 'processing' | 'failed';
  createdAt: number;
  updatedAt: number;
  error?: string;
}

interface CachedValue<T> {
  id: string;
  key: string;
  namespace: string;
  userId: string | null;
  value: T;
  createdAt: number;
  expiresAt: number;
}

interface OfflineFileEntry {
  id: string;
  userId: string;
  key: string;
  name: string;
  mimeType: string;
  blob: Blob;
  size: number;
  createdAt: number;
  expiresAt: number;
}

interface OfflineDatabase extends IDBDatabase {
  transaction(storeNames: string | string[], mode?: IDBTransactionMode, options?: IDBTransactionOptions): IDBTransaction;
}

const DATABASE_NAME = 'vindistream-offline';
const DATABASE_VERSION = 2;
const MAX_CACHE_ENTRY_BYTES = 2 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 200;
const MAX_ACTIONS_PER_USER = 100;
const MAX_OFFLINE_FILE_BYTES = 25 * 1024 * 1024;
const MAX_OFFLINE_FILES_BYTES_PER_USER = 100 * 1024 * 1024;
const READ_CACHE_NAMESPACES = new Set([
  'marketplace-collections',
  'marketplace-products',
  'service-chat',
  'education-enrolled-classes',
  'education-class-materials',
]);
const ALLOWED_ACTION_TYPES: OfflineActionType[] = [
  'service-chat-message',
  'profile-draft',
  'product-draft',
  'assignment-draft',
  'announcement-draft',
  'seller-prospect-draft',
  'user-preferences',
];
let databasePromise: Promise<OfflineDatabase> | null = null;

const openDatabase = (): Promise<OfflineDatabase> => {
  if (!('indexedDB' in window)) return Promise.reject(new Error('Offline storage is not available in this browser.'));
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<OfflineDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onerror = () => reject(request.error || new Error('Could not open offline storage.'));
    request.onblocked = () => reject(new Error('Offline storage upgrade is blocked by another open tab.'));
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('cache')) {
        const cache = database.createObjectStore('cache', { keyPath: 'id' });
        cache.createIndex('expiresAt', 'expiresAt');
        cache.createIndex('userId', 'userId');
      }
      if (!database.objectStoreNames.contains('actions')) {
        const actions = database.createObjectStore('actions', { keyPath: 'id' });
        actions.createIndex('userId', 'userId');
        actions.createIndex('status', 'status');
        actions.createIndex('createdAt', 'createdAt');
      }
      if (!database.objectStoreNames.contains('files')) {
        const files = database.createObjectStore('files', { keyPath: 'id' });
        files.createIndex('userId', 'userId');
        files.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });
  return databasePromise;
};

const requestResult = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Offline storage request failed.'));
});

export const getCachedValue = async <T>(
  namespace: string,
  key: string,
  userId: string | null = null,
): Promise<T | null> => {
  const database = await openDatabase();
  const id = `${userId || 'public'}:${namespace}:${key}`;
  const transaction = database.transaction('cache', 'readonly');
  const entry = await requestResult(transaction.objectStore('cache').get(id)) as CachedValue<T> | undefined;
  if (!entry || entry.expiresAt <= Date.now()) {
    if (entry) {
      const cleanup = database.transaction('cache', 'readwrite');
      cleanup.objectStore('cache').delete(id);
    }
    return null;
  }
  return entry.value;
};

export const setCachedValue = async <T>(
  namespace: string,
  key: string,
  value: T,
  options: { ttlMs: number; userId?: string | null },
): Promise<void> => {
  const serialized = JSON.stringify(value);
  if (serialized.length * 2 > MAX_CACHE_ENTRY_BYTES) {
    throw new Error('This item is too large to save for offline use.');
  }
  const database = await openDatabase();
  const userId = options.userId || null;
  const entry: CachedValue<T> = {
    id: `${userId || 'public'}:${namespace}:${key}`,
    key,
    namespace,
    userId,
    value,
    createdAt: Date.now(),
    expiresAt: Date.now() + options.ttlMs,
  };
  const transaction = database.transaction('cache', 'readwrite');
  const store = transaction.objectStore('cache');
  const cachedEntries = await requestResult(store.getAll()) as CachedValue<unknown>[];
  const activeEntries = cachedEntries.filter((cached) => cached.expiresAt > Date.now() && cached.id !== entry.id);
  cachedEntries
    .filter((cached) => cached.expiresAt <= Date.now())
    .forEach((cached) => store.delete(cached.id));
  while (activeEntries.length >= MAX_CACHE_ENTRIES) {
    const oldest = activeEntries.shift();
    if (oldest) store.delete(oldest.id);
  }
  store.put(entry);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save offline data.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline data save was cancelled.'));
  });
};

export interface OfflineStorageSummary {
  cachedDataBytes: number;
  savedFileBytes: number;
  queuedActionCount: number;
}

export const getOfflineStorageSummary = async (userId: string): Promise<OfflineStorageSummary> => {
  const database = await openDatabase();
  const transaction = database.transaction(['cache', 'actions', 'files'], 'readonly');
  const [cacheEntries, actions, files] = await Promise.all([
    requestResult(transaction.objectStore('cache').getAll()) as Promise<CachedValue<unknown>[]>,
    requestResult(transaction.objectStore('actions').index('userId').getAll(userId)) as Promise<OfflineAction[]>,
    requestResult(transaction.objectStore('files').index('userId').getAll(userId)) as Promise<OfflineFileEntry[]>,
  ]);
  const cachedDataBytes = cacheEntries
    .filter((entry) => (
      (entry.userId === null || entry.userId === userId)
      && READ_CACHE_NAMESPACES.has(entry.namespace)
    ))
    .reduce((total, entry) => total + JSON.stringify(entry.value).length * 2, 0);

  return {
    cachedDataBytes,
    savedFileBytes: files.reduce((total, file) => total + file.size, 0),
    queuedActionCount: actions.length,
  };
};

export const clearOfflineReadCache = async (userId: string): Promise<void> => {
  const database = await openDatabase();
  const transaction = database.transaction('cache', 'readwrite');
  const store = transaction.objectStore('cache');
  const entries = await requestResult(store.getAll()) as CachedValue<unknown>[];
  entries
    .filter((entry) => (
      (entry.userId === null || entry.userId === userId)
      && READ_CACHE_NAMESPACES.has(entry.namespace)
    ))
    .forEach((entry) => store.delete(entry.id));
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear offline browsing cache.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline cache cleanup was cancelled.'));
  });
};

export const enqueueOfflineAction = async <T>(
  action: Omit<OfflineAction<T>, 'status' | 'createdAt' | 'updatedAt' | 'error'>,
): Promise<OfflineAction<T>> => {
  if (!action.userId) throw new Error('Sign in before saving an offline action.');
  if (!action.id || !ALLOWED_ACTION_TYPES.includes(action.type)) {
    throw new Error('This action is not eligible for offline queuing.');
  }
  const database = await openDatabase();
  const transaction = database.transaction('actions', 'readwrite');
  const store = transaction.objectStore('actions');
  const existing = await requestResult(store.index('userId').getAll(action.userId)) as OfflineAction<T>[];
  if (existing.length >= MAX_ACTIONS_PER_USER) {
    throw new Error('Your offline queue is full. Reconnect and sync before adding more.');
  }
  const queued: OfflineAction<T> = {
    ...action,
    status: 'pending',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  store.put(queued);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not queue this offline action.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline action queueing was cancelled.'));
  });
  return queued;
};

export const listOfflineActions = async (
  userId: string,
  type?: OfflineActionType,
): Promise<OfflineAction[]> => {
  if (!userId) return [];
  const database = await openDatabase();
  const transaction = database.transaction('actions', 'readonly');
  const actions = await requestResult(transaction.objectStore('actions').index('userId').getAll(userId)) as OfflineAction[];
  return actions
    .filter((action) => !type || action.type === type)
    .sort((left, right) => left.createdAt - right.createdAt);
};

export const updateOfflineAction = async (
  id: string,
  update: Partial<Pick<OfflineAction, 'status' | 'error'>>,
): Promise<void> => {
  const database = await openDatabase();
  const transaction = database.transaction('actions', 'readwrite');
  const store = transaction.objectStore('actions');
  const action = await requestResult(store.get(id)) as OfflineAction | undefined;
  if (!action) return;
  store.put({ ...action, ...update, updatedAt: Date.now() });
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not update offline action.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline action update was cancelled.'));
  });
};

export const deleteOfflineAction = async (id: string): Promise<void> => {
  const database = await openDatabase();
  const transaction = database.transaction('actions', 'readwrite');
  transaction.objectStore('actions').delete(id);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not remove offline action.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline action removal was cancelled.'));
  });
};

export const getOfflineFile = async (userId: string, key: string): Promise<OfflineFileEntry | null> => {
  if (!userId) return null;
  const database = await openDatabase();
  const id = `${userId}:${key}`;
  const transaction = database.transaction('files', 'readonly');
  const entry = await requestResult(transaction.objectStore('files').get(id)) as OfflineFileEntry | undefined;
  if (!entry || entry.expiresAt <= Date.now()) {
    if (entry) {
      const cleanup = database.transaction('files', 'readwrite');
      cleanup.objectStore('files').delete(id);
    }
    return null;
  }
  return entry;
};

export const saveOfflineFile = async (
  userId: string,
  key: string,
  name: string,
  blob: Blob,
  ttlMs = 30 * 24 * 60 * 60 * 1000,
): Promise<void> => {
  if (!userId) throw new Error('Sign in before saving a file for offline use.');
  if (blob.size > MAX_OFFLINE_FILE_BYTES) {
    throw new Error('This file exceeds the 25 MB offline storage limit.');
  }

  const database = await openDatabase();
  const transaction = database.transaction('files', 'readwrite');
  const store = transaction.objectStore('files');
  const existing = await requestResult(store.index('userId').getAll(userId)) as OfflineFileEntry[];
  const id = `${userId}:${key}`;
  const active = existing
    .filter((entry) => entry.id !== id && entry.expiresAt > Date.now())
    .sort((left, right) => left.createdAt - right.createdAt);
  existing.filter((entry) => entry.expiresAt <= Date.now()).forEach((entry) => store.delete(entry.id));

  let totalSize = active.reduce((total, entry) => total + entry.size, 0);
  while (totalSize + blob.size > MAX_OFFLINE_FILES_BYTES_PER_USER && active.length > 0) {
    const oldest = active.shift();
    if (oldest) {
      totalSize -= oldest.size;
      store.delete(oldest.id);
    }
  }
  if (totalSize + blob.size > MAX_OFFLINE_FILES_BYTES_PER_USER) {
    throw new Error('Not enough offline storage is available for this file.');
  }

  store.put({
    id,
    userId,
    key,
    name,
    mimeType: blob.type || 'application/octet-stream',
    blob,
    size: blob.size,
    createdAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
  } satisfies OfflineFileEntry);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save this offline file.'));
    transaction.onabort = () => reject(transaction.error || new Error('Offline file save was cancelled.'));
  });
};

export const clearUserOfflineData = async (userId: string): Promise<void> => {
  if (!userId) return;
  const database = await openDatabase();
  for (const storeName of ['cache', 'actions', 'files']) {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.index('userId').openCursor(userId);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not clear offline user data.'));
      transaction.onabort = () => reject(transaction.error || new Error('Offline data cleanup was cancelled.'));
    });
  }
};
