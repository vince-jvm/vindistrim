/**
 * Saves a recording to a real file on the user's computer.
 *
 * Chromium browsers (Chrome, Edge, Opera) can write straight to a file the user picks, and the
 * picker opens in the Videos folder. The recording is streamed to that file while it is being
 * made, so nothing is lost if the tab closes. Other browsers cannot choose a folder, so they
 * fall back to a normal download.
 */

export interface RecordingFileSink {
  /** Name of the file the user chose. */
  name: string;
  /** Queues a recorded chunk to be written; writes happen in order. */
  write: (chunk: Blob) => void;
  /** Waits for pending writes and finishes the file. Throws if any write failed. */
  close: () => Promise<void>;
  /** Stops writing without keeping the partial result in memory. */
  abort: () => Promise<void>;
}

type SaveFilePicker = (options: Record<string, unknown>) => Promise<{
  name: string;
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
    abort: () => Promise<void>;
  }>;
}>;

export function canChooseSaveLocation(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker === 'function';
}

export function makeRecordingFileName(title: string, extension = 'webm'): string {
  const safeTitle = title.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'recording';
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
  return `${safeTitle}_${stamp}.${extension}`;
}

/**
 * Asks the user where to save the recording (starting in their Videos folder).
 * Must be called straight from a click handler. Returns null when the browser cannot
 * choose a location or the user cancels the dialog.
 */
export async function openRecordingFile(suggestedName: string): Promise<RecordingFileSink | null> {
  if (!canChooseSaveLocation()) return null;

  const picker = (window as unknown as { showSaveFilePicker: SaveFilePicker }).showSaveFilePicker;
  let handle: Awaited<ReturnType<SaveFilePicker>>;
  try {
    handle = await picker({
      suggestedName,
      startIn: 'videos',
      types: [{ description: 'WebM video', accept: { 'video/webm': ['.webm'] } }],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }

  const writable = await handle.createWritable();
  let queue: Promise<void> = Promise.resolve();
  let failure: unknown = null;

  return {
    name: handle.name,
    write: (chunk) => {
      queue = queue.then(() => writable.write(chunk)).catch((error) => {
        failure = failure ?? error;
      });
    },
    close: async () => {
      await queue;
      if (failure) {
        await writable.abort().catch(() => {});
        throw failure;
      }
      await writable.close();
    },
    abort: async () => {
      await queue;
      await writable.abort().catch(() => {});
    },
  };
}

/** Regular browser download, used when the browser cannot save to a chosen folder. */
export function downloadRecording(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
