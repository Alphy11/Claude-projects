export type TtsItemState = "pending" | "fetching" | "ready" | "error" | "cancelled";

interface TtsItem {
  tag: string;
  text: string;
  voice: string;
  lang: string;
  state: TtsItemState;
  url?: string;
}

export interface TtsCursorState {
  playedTags: ReadonlySet<string>;
  queuedTags: ReadonlySet<string>;
  playingTag: string | null;
}

export interface TtsQueueDeps {
  fetchAudio: (text: string, voice: string, lang: string) => Promise<string>;
  createAudio: (url: string) => HTMLAudioElement;
  onPlayingChange: (playing: boolean) => void;
  getVoice: () => string;
  getSpeed: () => number;
  getLang: () => string;
  getAudioContext?: () => AudioContext | null;
}

const DEFAULT_PREFETCH_DEPTH = 3;

export class TtsQueue {
  private items: TtsItem[] = [];
  private played = new Set<string>();
  private playingTag: string | null = null;
  private cursorListeners = new Set<(state: TtsCursorState) => void>();
  private inFlightCount = 0;
  private prefetchDepth = DEFAULT_PREFETCH_DEPTH;
  private cache = new Map<string, string>();
  private epoch = 0;
  private currentAudio: HTMLAudioElement | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private runLoopRunning = false;

  constructor(private readonly deps: TtsQueueDeps) {}

  enqueue(text: string, voice?: string, lang?: string, tag?: string): void {
    const item: TtsItem = {
      tag: tag ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text,
      voice: voice ?? this.deps.getVoice(),
      lang: lang ?? this.deps.getLang(),
      state: "pending",
    };
    this.items.push(item);
    this.notifyCursor();
    this.tryStartNextPending();
    void this.runLoop();
  }

  stop(): void {
    this.epoch += 1;
    for (const item of this.items) {
      if (item.state === "pending" || item.state === "fetching") {
        item.state = "cancelled";
      }
    }
    this.items = this.items.filter((i) => i.state !== "cancelled");
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        // Ignore.
      }
      this.currentSource = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
      } catch {
        // Ignore.
      }
      this.currentAudio = null;
    }
    if (this.currentFallbackTimer) {
      clearTimeout(this.currentFallbackTimer);
      this.currentFallbackTimer = null;
    }
    this.playingTag = null;
    this.deps.onPlayingChange(false);
    this.notifyCursor();
  }

  invalidateCache(): void {
    this.cache.clear();
  }

  drain(): void {
    void this.runLoop();
    this.tryStartNextPending();
  }

  subscribeToCursor(cb: (state: TtsCursorState) => void): () => void {
    this.cursorListeners.add(cb);
    cb(this.cursorState());
    return () => this.cursorListeners.delete(cb);
  }

  private cursorState(): TtsCursorState {
    const queuedTags = new Set<string>();
    for (const i of this.items) {
      if (i.state === "pending" || i.state === "fetching") queuedTags.add(i.tag);
    }
    return {
      playedTags: this.played,
      queuedTags,
      playingTag: this.playingTag,
    };
  }

  private notifyCursor() {
    const state = this.cursorState();
    for (const cb of this.cursorListeners) cb(state);
  }

  private cacheKey(item: TtsItem): string {
    return `${item.lang}:${item.voice}:${item.text}`;
  }

  private tryStartNextPending(): void {
    while (this.inFlightCount < this.prefetchDepth) {
      const next = this.items.find((i) => i.state === "pending");
      if (!next) break;
      const key = this.cacheKey(next);
      const cached = this.cache.get(key);
      if (cached) {
        next.url = cached;
        next.state = "ready";
        this.notifyCursor();
        continue;
      }
      const capturedEpoch = this.epoch;
      next.state = "fetching";
      this.inFlightCount += 1;
      this.notifyCursor();
      this.deps
        .fetchAudio(next.text, next.voice, next.lang)
        .then((url) => {
          this.inFlightCount -= 1;
          if (this.epoch !== capturedEpoch) return;
          if (next.state === "cancelled") return;
          this.cache.set(key, url);
          next.url = url;
          next.state = "ready";
          this.notifyCursor();
          this.tryStartNextPending();
        })
        .catch(() => {
          this.inFlightCount -= 1;
          if (this.epoch !== capturedEpoch) return;
          next.state = "error";
          this.notifyCursor();
          this.tryStartNextPending();
        });
    }
  }

  private async runLoop(): Promise<void> {
    if (this.runLoopRunning) return;
    this.runLoopRunning = true;
    const loopEpoch = this.epoch;

    try {
      while (true) {
        if (this.epoch !== loopEpoch) return;
        if (this.deps.getVoice() === "") {
          // LOOP:PAUSED — wait for drain() to wake us up via a fresh runLoop.
          return;
        }
        const next = this.items.find((i) => i.state === "ready");
        if (!next || !next.url) {
          this.tryStartNextPending();
          const pendingExists = this.items.some(
            (i) => i.state === "pending" || i.state === "fetching",
          );
          if (!pendingExists) return;
          await wait(50);
          continue;
        }
        this.playingTag = next.tag;
        this.deps.onPlayingChange(true);
        this.notifyCursor();

        await this.playOne(next.url, loopEpoch);
        if (this.epoch !== loopEpoch) return;

        this.played.add(next.tag);
        this.items = this.items.filter((i) => i !== next);
        this.playingTag = null;
        this.deps.onPlayingChange(false);
        this.notifyCursor();
        this.tryStartNextPending();
      }
    } finally {
      this.runLoopRunning = false;
    }
  }

  private async playOne(url: string, loopEpoch: number): Promise<void> {
    const ctx = this.deps.getAudioContext?.() ?? null;
    if (ctx && ctx.state === "running") {
      await this.playViaWebAudio(url, ctx, loopEpoch);
    } else {
      await this.playViaHtmlAudio(url, loopEpoch);
    }
  }

  private async playViaWebAudio(
    url: string,
    ctx: AudioContext,
    loopEpoch: number,
  ): Promise<void> {
    const res = await fetch(url);
    const arrayBuf = await res.arrayBuffer();
    if (this.epoch !== loopEpoch) return;

    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    if (this.epoch !== loopEpoch) return;

    return new Promise<void>((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = audioBuf;
      source.playbackRate.value = this.deps.getSpeed();
      source.connect(ctx.destination);
      this.currentSource = source;

      let done = false;
      const onDone = () => {
        if (done) return;
        done = true;
        if (this.currentFallbackTimer) {
          clearTimeout(this.currentFallbackTimer);
          this.currentFallbackTimer = null;
        }
        this.currentSource = null;
        resolve();
      };
      source.onended = onDone;
      const durationMs = (audioBuf.duration * 1000) / Math.max(this.deps.getSpeed(), 0.01);
      this.currentFallbackTimer = setTimeout(onDone, durationMs + 1500);
      source.start();
    });
  }

  private async playViaHtmlAudio(url: string, loopEpoch: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const audio = this.deps.createAudio(url);
      this.currentAudio = audio;

      let done = false;
      const onDone = () => {
        if (done) return;
        done = true;
        if (this.currentFallbackTimer) {
          clearTimeout(this.currentFallbackTimer);
          this.currentFallbackTimer = null;
        }
        this.currentAudio = null;
        resolve();
      };

      audio.onended = onDone;
      audio.onerror = onDone;

      const arm = () => {
        if (this.currentFallbackTimer || done) return;
        const duration = Number.isFinite(audio.duration) ? audio.duration : 8;
        const speed = Math.max(this.deps.getSpeed(), 0.01);
        const durationMs = (duration * 1000) / speed;
        this.currentFallbackTimer = setTimeout(onDone, durationMs + 1500);
      };
      audio.addEventListener("loadedmetadata", arm);
      audio.addEventListener("canplaythrough", arm);

      audio.load();
      audio.playbackRate = this.deps.getSpeed();
      audio.play().then(() => {
        if (this.epoch !== loopEpoch) {
          audio.pause();
          onDone();
          return;
        }
        arm();
      }).catch(onDone);
    });
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
