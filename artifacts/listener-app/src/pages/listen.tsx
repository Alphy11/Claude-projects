import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSettings } from "../modules/settings";
import {
  TranscriptionStoreProvider,
  useChunks,
  useTranscriptionStore,
} from "../modules/transcription-store";
import { useRecordingSpace } from "../hooks/use-recording-space";
import { useTranscriber } from "../hooks/use-transcriber";
import { useMicLevel } from "../hooks/use-mic-level";
import { useAudioDevices, trySetSinkId } from "../hooks/use-audio-devices";
import { TtsQueue } from "../lib/tts-queue";
import { TranscriptionDisplay } from "../components/TranscriptionDisplay";
import { MicStatusBar } from "../components/MicStatusBar";
import { PushToTalkButton } from "../components/PushToTalkButton";
import { SpeakerPickerModal } from "../components/SpeakerPickerModal";
import type {
  PartialBlock,
  SavedConversation,
  SpeakerChunk,
} from "../modules/types";
import { langsForMode, MAX_SAVED } from "../modules/types";

const REQUIRED_CODE = (import.meta.env.VITE_ACCESS_CODE as string | undefined)?.toLowerCase();

function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem("vlf_device_id");
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem("vlf_device_id", id);
  return id;
}

function AccessGate({ onUnlock }: { onUnlock: () => void }) {
  const [input, setInput] = useState("");
  const [shake, setShake] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim().toLowerCase() === REQUIRED_CODE) {
      localStorage.setItem("vlf_access_granted", "1");
      onUnlock();
      return;
    }
    setInput("");
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  return (
    <div className="flex items-center justify-center min-h-screen p-4">
      <form
        onSubmit={submit}
        className={`bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-sm ${
          shake ? "animate-shake" : ""
        }`}
      >
        <h1 className="text-lg font-semibold mb-1">WilliamsPhamily</h1>
        <p className="text-sm text-slate-400 mb-4">Enter access code to continue.</p>
        <input
          autoFocus
          type="password"
          className="w-full bg-slate-800 rounded px-3 py-2 mb-3"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="submit"
          className="w-full bg-emerald-500 hover:bg-emerald-400 rounded px-3 py-2 font-semibold"
        >
          Enter
        </button>
      </form>
    </div>
  );
}

function saveConversation(chunks: SpeakerChunk[]): void {
  if (chunks.length === 0) return;
  const raw = localStorage.getItem("vlf_saved_conversations");
  const existing: SavedConversation[] = raw ? JSON.parse(raw) : [];
  const entry: SavedConversation = {
    id: Date.now().toString(),
    savedAt: Date.now(),
    chunks,
  };
  const next = [entry, ...existing].slice(0, MAX_SAVED);
  localStorage.setItem("vlf_saved_conversations", JSON.stringify(next));
}

function ListenMain() {
  const settings = useSettings();
  const store = useTranscriptionStore();
  const chunks = useChunks();
  const recording = useRecordingSpace();
  const devices = useAudioDevices();
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const conversationIdRef = useRef<string>(crypto.randomUUID());

  const [partialBlocks, setPartialBlocks] = useState<PartialBlock[]>([]);
  const [speakerAssignments, setSpeakerAssignments] = useState<Map<string, string>>(
    new Map(),
  );
  const [speakerPickerTarget, setSpeakerPickerTarget] = useState<string | null>(null);
  const [viModal, setViModal] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [wakeLock, setWakeLock] = useState<WakeLockSentinel | null>(null);
  const [ttsVoices, setTtsVoices] = useState<string[]>([]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ttsQueueRef = useRef<TtsQueue | null>(null);

  const transcriber = useTranscriber({
    onPartial: (b) => setPartialBlocks(b),
    onCommitted: (newChunks) => {
      for (const c of newChunks) store.addChunk(c);
      if (settings.readOutLoud && ttsQueueRef.current) {
        const { tgt } = langsForMode(settings.mode);
        for (const c of newChunks) {
          if (c.translation) {
            ttsQueueRef.current.enqueue(
              c.translation,
              settings.ttsVoices[tgt],
              tgt,
              `chunk-${c.id}`,
            );
          }
        }
      }
    },
    onError: (err) => console.error("Transcriber error", err),
  });

  const fetchTtsAudio = useCallback(
    async (text: string, voice: string, lang: string) => {
      const res = await fetch("/api/tts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice, lang, format: "mp3" }),
      });
      if (!res.ok) throw new Error(`TTS failed: ${res.status}`);
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
    [],
  );

  useEffect(() => {
    fetch("/api/tts/voices")
      .then((r) => r.json())
      .then((vs: Array<{ id: string }>) => setTtsVoices(vs.map((v) => v.id)))
      .catch(() => setTtsVoices([]));
  }, []);

  useEffect(() => {
    if (ttsQueueRef.current) return;
    ttsQueueRef.current = new TtsQueue({
      fetchAudio: fetchTtsAudio,
      createAudio: (url) => new Audio(url),
      onPlayingChange: () => {},
      getVoice: () => {
        const { tgt } = langsForMode(settings.mode);
        return settings.ttsVoices[tgt];
      },
      getSpeed: () => settings.playbackSpeed,
      getLang: () => langsForMode(settings.mode).tgt,
      getAudioContext: () => audioCtxRef.current,
    });
  }, [fetchTtsAudio, settings.mode, settings.playbackSpeed, settings.ttsVoices]);

  useEffect(() => {
    ttsQueueRef.current?.drain();
  }, [settings.ttsVoices, settings.mode]);

  useEffect(() => {
    const unsub = recording.engine.addListener((blob) => {
      const sent = transcriber.sendAudio(blob);
      recording.engine.setOnline(sent || transcriber.status === "connected");
    });
    return unsub;
  }, [recording.engine, transcriber]);

  useEffect(() => {
    recording.engine.setOnline(transcriber.status === "connected");
  }, [recording.engine, transcriber.status]);

  const startSession = useCallback(async () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume();
    }

    const setupCtx = (() => {
      try {
        return JSON.parse(localStorage.getItem("listener-context-v2") ?? "{}");
      } catch {
        return {};
      }
    })();

    transcriber.connect({
      mode: settings.mode,
      deviceId,
      names: setupCtx.names,
      keywords: setupCtx.keywords,
      notes: setupCtx.notes,
      boost_phrases: (setupCtx.keywords ?? "")
        .split(/[,;\n]/)
        .map((s: string) => s.trim())
        .filter(Boolean),
      recordConversations: settings.recordConversations,
      audioMimeType: recording.mimeType,
      conversationId: conversationIdRef.current,
    });

    await recording.start(settings.micDeviceId);

    try {
      const wl = await (navigator as Navigator & {
        wakeLock?: { request: (kind: "screen") => Promise<WakeLockSentinel> };
      }).wakeLock?.request("screen");
      if (wl) setWakeLock(wl);
    } catch {
      // Ignore wake lock errors.
    }
  }, [transcriber, recording, settings, deviceId]);

  const stopSession = useCallback(() => {
    recording.stop();
    transcriber.disconnect();
    if (wakeLock) {
      void wakeLock.release();
      setWakeLock(null);
    }
  }, [recording, transcriber, wakeLock]);

  const save = () => {
    saveConversation(store.getChunks());
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 1500);
  };

  const onPickSpeaker = (raw: string, name: string | null) => {
    const next = new Map(speakerAssignments);
    if (name) next.set(raw, name);
    else next.delete(raw);
    setSpeakerAssignments(next);
    setSpeakerPickerTarget(null);
  };

  const micLevel = useMicLevel(recording.stream);

  useEffect(() => {
    if (!settings.transcriptionOutputDeviceId) return;
    const audios = document.querySelectorAll<HTMLAudioElement>("audio");
    audios.forEach((a) => void trySetSinkId(a, settings.transcriptionOutputDeviceId!));
  }, [settings.transcriptionOutputDeviceId]);

  const isRunning = transcriber.status === "connected" || transcriber.status === "reconnecting";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="p-3 border-b border-slate-800 flex items-center gap-2">
        <h1 className="font-semibold flex-1">WilliamsPhamily</h1>
        <button
          className="text-sm text-slate-400 hover:text-slate-200"
          onClick={() => setSettingsOpen((o) => !o)}
        >
          Settings
        </button>
      </header>

      {settingsOpen ? (
        <SettingsPanel
          inputs={devices.inputs}
          outputs={devices.outputs}
          ttsVoices={ttsVoices}
        />
      ) : null}

      <main className="flex-1 overflow-y-auto p-3">
        <TranscriptionDisplay
          chunks={chunks}
          partialBlocks={partialBlocks}
          speakerAssignments={speakerAssignments}
          filterTranscript={settings.filterTranscript}
          onPickSpeaker={setSpeakerPickerTarget}
          onTapVi={(text) => setViModal(text)}
        />
      </main>

      <footer className="p-3 border-t border-slate-800 space-y-2">
        <MicStatusBar level={micLevel} bufferCount={recording.bufferCount} />
        <div className="flex items-center gap-2">
          {!isRunning ? (
            <button
              className="flex-1 bg-emerald-500 hover:bg-emerald-400 rounded py-3 font-semibold"
              onClick={() => void startSession()}
            >
              Start
            </button>
          ) : (
            <button
              className="flex-1 bg-rose-500 hover:bg-rose-400 rounded py-3 font-semibold"
              onClick={stopSession}
            >
              Stop
            </button>
          )}
          <button
            className="bg-slate-800 hover:bg-slate-700 rounded px-3 py-3"
            onClick={save}
          >
            {savedOk ? "Saved" : "Save"}
          </button>
        </div>

        <div className="flex justify-center pt-2">
          <PushToTalkButton
            mode={settings.mode}
            ttsVoice={settings.stVoices[langsForMode(settings.mode).tgt]}
            translationMicDeviceId={settings.translationMicDeviceId}
            translationOutputDeviceId={settings.translationOutputDeviceId}
            fetchTtsAudio={fetchTtsAudio}
            deviceId={deviceId}
            conversationId={conversationIdRef.current}
          />
        </div>
      </footer>

      <SpeakerPickerModal
        rawSpeaker={speakerPickerTarget}
        mode={settings.mode}
        currentName={
          speakerPickerTarget
            ? speakerAssignments.get(speakerPickerTarget)
            : undefined
        }
        onSelect={onPickSpeaker}
        onClose={() => setSpeakerPickerTarget(null)}
      />

      {viModal ? (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center p-6 z-40"
          onClick={() => setViModal(null)}
        >
          <div className="text-3xl text-white text-center">{viModal}</div>
        </div>
      ) : null}
    </div>
  );
}

function SettingsPanel({
  inputs,
  outputs,
  ttsVoices,
}: {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  ttsVoices: string[];
}) {
  const s = useSettings();
  const { src, tgt } = langsForMode(s.mode);

  return (
    <div className="p-3 border-b border-slate-800 space-y-3 bg-slate-900/50">
      <label className="block">
        <span className="text-sm text-slate-400">Mode</span>
        <select
          className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
          value={s.mode}
          onChange={(e) =>
            s.setMode(e.target.value as typeof s.mode)
          }
        >
          <option value="vi-en">Vietnamese → English</option>
          <option value="en-vi">English → Vietnamese</option>
          <option value="ko-en">Korean → English</option>
          <option value="en-ko">English → Korean</option>
          <option value="vi-ko">Vietnamese → Korean</option>
          <option value="ko-vi">Korean → Vietnamese</option>
        </select>
      </label>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={s.readOutLoud}
          onChange={(e) => s.setReadOutLoud(e.target.checked)}
        />
        <span className="text-sm">Read translation aloud</span>
      </label>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={s.filterTranscript}
          onChange={(e) => s.setFilterTranscript(e.target.checked)}
        />
        <span className="text-sm">Show translation only</span>
      </label>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={s.recordConversations}
          onChange={(e) => s.setRecordConversations(e.target.checked)}
        />
        <span className="text-sm">Save audio recording on server</span>
      </label>

      <label className="block">
        <span className="text-sm text-slate-400">Playback speed</span>
        <input
          type="range"
          min={0.5}
          max={2.0}
          step={0.05}
          value={s.playbackSpeed}
          onChange={(e) => s.setPlaybackSpeed(Number(e.target.value))}
          className="w-full"
        />
        <span className="text-xs text-slate-500">{s.playbackSpeed.toFixed(2)}×</span>
      </label>

      <VoiceSelect
        label={`TTS voice (${tgt})`}
        value={s.ttsVoices[tgt]}
        onChange={(v) => s.setTtsVoiceForLang(tgt, v)}
        voices={ttsVoices}
      />
      <VoiceSelect
        label={`Speak-to-them voice (${tgt})`}
        value={s.stVoices[tgt]}
        onChange={(v) => s.setStVoiceForLang(tgt, v)}
        voices={ttsVoices}
      />

      <DeviceSelect
        label="Microphone (transcription)"
        value={s.micDeviceId}
        onChange={s.setMicDeviceId}
        devices={inputs}
      />
      <DeviceSelect
        label="Speaker (transcript read-out)"
        value={s.transcriptionOutputDeviceId}
        onChange={s.setTranscriptionOutputDeviceId}
        devices={outputs}
      />
      <DeviceSelect
        label="Microphone (push-to-talk)"
        value={s.translationMicDeviceId}
        onChange={s.setTranslationMicDeviceId}
        devices={inputs}
      />
      <DeviceSelect
        label="Speaker (push-to-talk playback)"
        value={s.translationOutputDeviceId}
        onChange={s.setTranslationOutputDeviceId}
        devices={outputs}
      />

      <div className="text-xs text-slate-500">
        Source: {src} · Target: {tgt}
      </div>
    </div>
  );
}

function DeviceSelect({
  label,
  value,
  onChange,
  devices,
}: {
  label: string;
  value: string | null;
  onChange: (id: string | null) => void;
  devices: MediaDeviceInfo[];
}) {
  return (
    <label className="block">
      <span className="text-sm text-slate-400">{label}</span>
      <select
        className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">System default</option>
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || d.deviceId.slice(0, 12)}
          </option>
        ))}
      </select>
    </label>
  );
}

function VoiceSelect({
  label,
  value,
  onChange,
  voices,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  voices: string[];
}) {
  return (
    <label className="block">
      <span className="text-sm text-slate-400">{label}</span>
      <select
        className="w-full mt-1 bg-slate-800 rounded px-3 py-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">— select a voice —</option>
        {voices.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ListenPage() {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    if (import.meta.env.DEV) return true;
    if (!REQUIRED_CODE) return true;
    return localStorage.getItem("vlf_access_granted") === "1";
  });

  if (!unlocked) return <AccessGate onUnlock={() => setUnlocked(true)} />;

  return (
    <TranscriptionStoreProvider>
      <ListenMain />
    </TranscriptionStoreProvider>
  );
}

export default ListenPage;
