import type {
  PartialBlock,
  RealtimeToken,
  SpeakerChunk,
  TranscriberStatus,
  TranscriptionMode,
} from "../types";

export interface TranscriberConfig {
  mode: TranscriptionMode;
  deviceId: string;
  names?: string;
  keywords?: string;
  notes?: string;
  boost_phrases?: string[];
  recordConversations: boolean;
  audioMimeType: string;
  conversationId: string;
  url?: string;
}

export interface TranscriberCallbacks {
  onPartial: (blocks: PartialBlock[]) => void;
  onCommitted: (chunks: SpeakerChunk[]) => void;
  onError: (err: Error) => void;
}

interface BuiltBlock {
  speaker: string;
  language: string;
  original: string;
  translation: string;
}

function buildBlocks(tokens: RealtimeToken[]): BuiltBlock[] {
  const blocks: BuiltBlock[] = [];
  let current: BuiltBlock | null = null;
  for (const t of tokens) {
    if (!current || current.speaker !== t.speaker) {
      current = { speaker: t.speaker, language: t.language, original: "", translation: "" };
      blocks.push(current);
    }
    if (t.translation_status === "translation") {
      current.translation += t.text;
    } else {
      current.original += t.text;
    }
  }
  return blocks;
}

export class TranscriberCore {
  private committedTokens: RealtimeToken[] = [];
  private currentWindowFinal: RealtimeToken[] = [];
  private currentWindowPartial: RealtimeToken[] = [];
  private lastFinalCount = 0;
  private nextChunkId = 0;

  constructor(
    private readonly config: TranscriberConfig,
    private readonly callbacks: TranscriberCallbacks,
  ) {}

  handleTokens(rawTokens: RealtimeToken[]): void {
    const final = rawTokens.filter((t) => t.is_final);
    const partial = rawTokens.filter((t) => !t.is_final);

    if (final.length < this.lastFinalCount) {
      // Soniox flushed the previous window — archive it and commit.
      const chunks = this.commitCurrentWindow(false);
      if (chunks.length) this.callbacks.onCommitted(chunks);
    }

    this.currentWindowFinal = final;
    this.currentWindowPartial = partial;
    this.lastFinalCount = final.length;

    const partialBlocks = buildBlocks([...final, ...partial]).map<PartialBlock>((b) => ({
      speaker: b.speaker,
      language: b.language,
      text: b.translation || b.original,
    }));
    this.callbacks.onPartial(partialBlocks);
  }

  commitCurrentWindow(includePartials = false): SpeakerChunk[] {
    const source = includePartials
      ? [...this.currentWindowFinal, ...this.currentWindowPartial]
      : this.currentWindowFinal;
    if (source.length === 0) return [];

    const blocks = buildBlocks(source);
    const now = Date.now();
    const chunks: SpeakerChunk[] = blocks
      .filter((b) => (b.original || b.translation).trim())
      .map((b) => ({
        id: this.nextChunkId++,
        speaker: b.speaker,
        original: b.original.trim(),
        translation: b.translation.trim(),
        committedAt: now,
      }));

    this.committedTokens.push(...source);
    this.currentWindowFinal = [];
    this.currentWindowPartial = [];
    return chunks;
  }

  getConfig(): TranscriberConfig {
    return this.config;
  }
}

const MAX_RECONNECT_ATTEMPTS = 5;
const INITIAL_BACKOFF_MS = 1500;

export type StatusListener = (status: TranscriberStatus) => void;

export class TranscriberDriver {
  private ws: WebSocket | null = null;
  private core: TranscriberCore | null = null;
  private statusListeners = new Set<StatusListener>();
  private _status: TranscriberStatus = "idle";
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private intentionallyClosed = false;
  private currentConfig: TranscriberConfig | null = null;
  private currentCallbacks: TranscriberCallbacks | null = null;

  get status(): TranscriberStatus {
    return this._status;
  }

  connect(cfg: TranscriberConfig, callbacks: TranscriberCallbacks, preserveHistory = false): void {
    this.currentConfig = cfg;
    this.currentCallbacks = callbacks;
    this.intentionallyClosed = false;

    if (!preserveHistory) {
      this.core = new TranscriberCore(cfg, callbacks);
    } else if (!this.core) {
      this.core = new TranscriberCore(cfg, callbacks);
    }

    this.openSocket();
  }

  disconnect(): void {
    this.intentionallyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    try {
      this.ws?.close(1000, "Client disconnect");
    } catch {
      // Ignore.
    }
    this.ws = null;
    this.setStatus("idle");
  }

  sendAudio(data: Blob): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(data);
    return true;
  }

  sendFinish(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send("finish");
    }
  }

  subscribeStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this._status);
    return () => this.statusListeners.delete(cb);
  }

  private setStatus(s: TranscriberStatus) {
    this._status = s;
    for (const cb of this.statusListeners) cb(s);
  }

  private openSocket(): void {
    if (!this.currentConfig || !this.currentCallbacks) return;
    const url = this.currentConfig.url ?? wsUrlFor("/api/transcribe");
    this.setStatus(this.attempt === 0 ? "connecting" : "reconnecting");

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      ws.send(JSON.stringify({
        mode: this.currentConfig!.mode,
        deviceId: this.currentConfig!.deviceId,
        names: this.currentConfig!.names,
        keywords: this.currentConfig!.keywords,
        notes: this.currentConfig!.notes,
        boost_phrases: this.currentConfig!.boost_phrases,
        recordConversations: this.currentConfig!.recordConversations,
        audioMimeType: this.currentConfig!.audioMimeType,
        conversationId: this.currentConfig!.conversationId,
      }));
      this.setStatus("connected");
      this.heartbeatTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 30_000);
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      let parsed: { type: string; result?: { tokens?: RealtimeToken[] }; message?: string };
      try {
        parsed = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (parsed.type === "result" && parsed.result?.tokens) {
        this.core?.handleTokens(parsed.result.tokens);
      } else if (parsed.type === "error") {
        this.currentCallbacks?.onError(new Error(parsed.message ?? "Server error"));
      }
    };

    ws.onerror = () => {
      this.currentCallbacks?.onError(new Error("WebSocket error"));
    };

    ws.onclose = () => {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      this.ws = null;
      if (this.intentionallyClosed) {
        this.setStatus("idle");
        return;
      }
      if (this.attempt >= MAX_RECONNECT_ATTEMPTS) {
        this.setStatus("disconnected");
        return;
      }
      this.attempt += 1;
      const backoff = INITIAL_BACKOFF_MS * Math.pow(2, this.attempt - 1);
      this.setStatus("reconnecting");
      this.reconnectTimer = setTimeout(() => this.openSocket(), backoff);
    };
  }
}

function wsUrlFor(path: string): string {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${location.host}${path}`;
}
