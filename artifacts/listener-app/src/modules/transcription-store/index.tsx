import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SpeakerChunk } from "../types";

export class TranscriptionStore {
  private chunks: SpeakerChunk[] = [];
  private nextChunkId = 0;
  private subscribers = new Set<() => void>();

  addChunk(
    chunk: Omit<SpeakerChunk, "id" | "committedAt"> & {
      id?: number;
      committedAt?: number;
    },
  ): void {
    if (chunk.id !== undefined && this.chunks.some((c) => c.id === chunk.id)) {
      return;
    }
    const id = chunk.id ?? this.nextChunkId++;
    if (id >= this.nextChunkId) this.nextChunkId = id + 1;
    const final: SpeakerChunk = {
      id,
      speaker: chunk.speaker,
      original: chunk.original,
      translation: chunk.translation,
      committedAt: chunk.committedAt ?? Date.now(),
    };
    this.chunks = [...this.chunks, final];
    this.notify();
  }

  setChunks(chunks: SpeakerChunk[]): void {
    this.chunks = [...chunks];
    this.nextChunkId = chunks.reduce((max, c) => Math.max(max, c.id + 1), 0);
    this.notify();
  }

  clear(): void {
    this.chunks = [];
    this.nextChunkId = 0;
    this.notify();
  }

  subscribe(cb: () => void): () => void {
    this.subscribers.add(cb);
    return () => this.subscribers.delete(cb);
  }

  getChunks(): SpeakerChunk[] {
    return this.chunks;
  }

  private notify() {
    for (const cb of this.subscribers) cb();
  }
}

const TranscriptionStoreContext = createContext<TranscriptionStore | null>(null);

export function TranscriptionStoreProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => new TranscriptionStore(), []);
  return (
    <TranscriptionStoreContext.Provider value={store}>
      {children}
    </TranscriptionStoreContext.Provider>
  );
}

export function useTranscriptionStore(): TranscriptionStore {
  const ctx = useContext(TranscriptionStoreContext);
  if (!ctx) {
    throw new Error("useTranscriptionStore must be used inside <TranscriptionStoreProvider>");
  }
  return ctx;
}

export function useChunks(): SpeakerChunk[] {
  const store = useTranscriptionStore();
  const [chunks, setChunks] = useState<SpeakerChunk[]>(() => store.getChunks());
  useEffect(() => {
    setChunks(store.getChunks());
    return store.subscribe(() => setChunks(store.getChunks()));
  }, [store]);
  return chunks;
}
