const DB_NAME = "vlf_recording_buffer";
const STORE_NAME = "packets";
const DB_VERSION = 1;

function openBufferDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function persistPacket(blob: Blob): Promise<void> {
  const db = await openBufferDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).add({ blob, at: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function drainPackets(emit: (blob: Blob) => void): Promise<number> {
  const db = await openBufferDb();
  const blobs: Blob[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () =>
      resolve((req.result as Array<{ blob: Blob }>).map((r) => r.blob));
    req.onerror = () => reject(req.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  for (const blob of blobs) emit(blob);
  return blobs.length;
}

async function clearPackets(): Promise<void> {
  const db = await openBufferDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function countPackets(): Promise<number> {
  const db = await openBufferDb();
  const count = await new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return count;
}

export type EngineState = "online" | "offline";

export class RecordingSpaceEngine {
  private listeners = new Set<(blob: Blob) => void>();
  private bufferCountListeners = new Set<(count: number) => void>();
  private state: EngineState = "online";
  private bufferCount = 0;
  private draining = false;

  constructor() {
    void countPackets().then((c) => {
      this.bufferCount = c;
      this.notifyBufferCount();
    });
  }

  emitPacket(data: Blob): void {
    if (this.state === "online" && !this.draining) {
      for (const cb of this.listeners) cb(data);
      return;
    }
    void persistPacket(data).then(() => {
      this.bufferCount += 1;
      this.notifyBufferCount();
    });
  }

  setOnline(online: boolean): void {
    const next: EngineState = online ? "online" : "offline";
    if (this.state === next) return;
    this.state = next;
    if (online) void this.drain();
  }

  async clearBuffer(): Promise<void> {
    await clearPackets();
    this.bufferCount = 0;
    this.notifyBufferCount();
  }

  addListener(fn: (data: Blob) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribeBufferCount(fn: (count: number) => void): () => void {
    this.bufferCountListeners.add(fn);
    fn(this.bufferCount);
    return () => this.bufferCountListeners.delete(fn);
  }

  getBufferCount(): number {
    return this.bufferCount;
  }

  getState(): EngineState {
    return this.state;
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      const emitted = await drainPackets((blob) => {
        for (const cb of this.listeners) cb(blob);
      });
      this.bufferCount = Math.max(0, this.bufferCount - emitted);
      this.notifyBufferCount();
    } finally {
      this.draining = false;
    }
  }

  private notifyBufferCount() {
    for (const cb of this.bufferCountListeners) cb(this.bufferCount);
  }
}
