import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Language, SettingsState, TranscriptionMode } from "../types";

const STORAGE_KEYS = {
  mode: "vlf_mode",
  ttsSpeed: "vlf_tts_speed",
  readOutLoud: "vlf_read_out_loud",
  filterTranscript: "vlf_filter_transcript",
  recordConversations: "vlf_record_conversations",
  ttsVoices: "vlf_tts_voices",
  stVoices: "vlf_st_voices",
  micDeviceId: "vlf_mic_device_id",
  transcriptionOutputDeviceId: "vlf_transcription_output_device_id",
  translationMicDeviceId: "vlf_translation_mic_device_id",
  translationOutputDeviceId: "vlf_translation_output_device_id",
} as const;

const DEFAULTS: SettingsState = {
  mode: "vi-en",
  playbackSpeed: 1.0,
  readOutLoud: false,
  filterTranscript: false,
  recordConversations: false,
  ttsVoices: { en: "", vi: "", ko: "" },
  stVoices: { en: "", vi: "", ko: "" },
  micDeviceId: null,
  transcriptionOutputDeviceId: null,
  translationMicDeviceId: null,
  translationOutputDeviceId: null,
};

function readBool(key: string, fallback: boolean): boolean {
  const v = localStorage.getItem(key);
  if (v === null) return fallback;
  return v === "1";
}

function readDeviceId(key: string): string | null {
  const v = localStorage.getItem(key);
  if (v === null || v === "null" || v === "") return null;
  return v;
}

function readVoiceMap(key: string): Record<Language, string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { en: "", vi: "", ko: "" };
    const parsed = JSON.parse(raw) as Partial<Record<Language, string>>;
    return {
      en: parsed.en ?? "",
      vi: parsed.vi ?? "",
      ko: parsed.ko ?? "",
    };
  } catch {
    return { en: "", vi: "", ko: "" };
  }
}

function readSettingsFromStorage(): SettingsState {
  if (typeof window === "undefined") return DEFAULTS;
  return {
    mode: (localStorage.getItem(STORAGE_KEYS.mode) as TranscriptionMode) ?? DEFAULTS.mode,
    playbackSpeed: Number(
      localStorage.getItem(STORAGE_KEYS.ttsSpeed) ?? String(DEFAULTS.playbackSpeed),
    ),
    readOutLoud: readBool(STORAGE_KEYS.readOutLoud, DEFAULTS.readOutLoud),
    filterTranscript: readBool(STORAGE_KEYS.filterTranscript, DEFAULTS.filterTranscript),
    recordConversations: readBool(
      STORAGE_KEYS.recordConversations,
      DEFAULTS.recordConversations,
    ),
    ttsVoices: readVoiceMap(STORAGE_KEYS.ttsVoices),
    stVoices: readVoiceMap(STORAGE_KEYS.stVoices),
    micDeviceId: readDeviceId(STORAGE_KEYS.micDeviceId),
    transcriptionOutputDeviceId: readDeviceId(STORAGE_KEYS.transcriptionOutputDeviceId),
    translationMicDeviceId: readDeviceId(STORAGE_KEYS.translationMicDeviceId),
    translationOutputDeviceId: readDeviceId(STORAGE_KEYS.translationOutputDeviceId),
  };
}

function persist(state: SettingsState): void {
  localStorage.setItem(STORAGE_KEYS.mode, state.mode);
  localStorage.setItem(STORAGE_KEYS.ttsSpeed, String(state.playbackSpeed));
  localStorage.setItem(STORAGE_KEYS.readOutLoud, state.readOutLoud ? "1" : "0");
  localStorage.setItem(
    STORAGE_KEYS.filterTranscript,
    state.filterTranscript ? "1" : "0",
  );
  localStorage.setItem(
    STORAGE_KEYS.recordConversations,
    state.recordConversations ? "1" : "0",
  );
  localStorage.setItem(STORAGE_KEYS.ttsVoices, JSON.stringify(state.ttsVoices));
  localStorage.setItem(STORAGE_KEYS.stVoices, JSON.stringify(state.stVoices));
  localStorage.setItem(STORAGE_KEYS.micDeviceId, state.micDeviceId ?? "null");
  localStorage.setItem(
    STORAGE_KEYS.transcriptionOutputDeviceId,
    state.transcriptionOutputDeviceId ?? "null",
  );
  localStorage.setItem(
    STORAGE_KEYS.translationMicDeviceId,
    state.translationMicDeviceId ?? "null",
  );
  localStorage.setItem(
    STORAGE_KEYS.translationOutputDeviceId,
    state.translationOutputDeviceId ?? "null",
  );
}

export interface SettingsAPI extends SettingsState {
  setMode(mode: TranscriptionMode): void;
  setPlaybackSpeed(speed: number): void;
  setReadOutLoud(v: boolean): void;
  setFilterTranscript(v: boolean): void;
  setRecordConversations(v: boolean): void;
  setTtsVoiceForLang(lang: Language, voice: string): void;
  setStVoiceForLang(lang: Language, voice: string): void;
  setMicDeviceId(id: string | null): void;
  setTranscriptionOutputDeviceId(id: string | null): void;
  setTranslationMicDeviceId(id: string | null): void;
  setTranslationOutputDeviceId(id: string | null): void;
}

const SettingsContext = createContext<SettingsAPI | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SettingsState>(() => readSettingsFromStorage());

  useEffect(() => {
    persist(state);
  }, [state]);

  const setMode = useCallback((mode: TranscriptionMode) => {
    setState((s) => ({ ...s, mode }));
  }, []);
  const setPlaybackSpeed = useCallback((playbackSpeed: number) => {
    setState((s) => ({ ...s, playbackSpeed }));
  }, []);
  const setReadOutLoud = useCallback((readOutLoud: boolean) => {
    setState((s) => ({ ...s, readOutLoud }));
  }, []);
  const setFilterTranscript = useCallback((filterTranscript: boolean) => {
    setState((s) => ({ ...s, filterTranscript }));
  }, []);
  const setRecordConversations = useCallback((recordConversations: boolean) => {
    setState((s) => ({ ...s, recordConversations }));
  }, []);
  const setTtsVoiceForLang = useCallback((lang: Language, voice: string) => {
    setState((s) => ({ ...s, ttsVoices: { ...s.ttsVoices, [lang]: voice } }));
  }, []);
  const setStVoiceForLang = useCallback((lang: Language, voice: string) => {
    setState((s) => ({ ...s, stVoices: { ...s.stVoices, [lang]: voice } }));
  }, []);
  const setMicDeviceId = useCallback((micDeviceId: string | null) => {
    setState((s) => ({ ...s, micDeviceId }));
  }, []);
  const setTranscriptionOutputDeviceId = useCallback(
    (transcriptionOutputDeviceId: string | null) => {
      setState((s) => ({ ...s, transcriptionOutputDeviceId }));
    },
    [],
  );
  const setTranslationMicDeviceId = useCallback(
    (translationMicDeviceId: string | null) => {
      setState((s) => ({ ...s, translationMicDeviceId }));
    },
    [],
  );
  const setTranslationOutputDeviceId = useCallback(
    (translationOutputDeviceId: string | null) => {
      setState((s) => ({ ...s, translationOutputDeviceId }));
    },
    [],
  );

  const api = useMemo<SettingsAPI>(
    () => ({
      ...state,
      setMode,
      setPlaybackSpeed,
      setReadOutLoud,
      setFilterTranscript,
      setRecordConversations,
      setTtsVoiceForLang,
      setStVoiceForLang,
      setMicDeviceId,
      setTranscriptionOutputDeviceId,
      setTranslationMicDeviceId,
      setTranslationOutputDeviceId,
    }),
    [
      state,
      setMode,
      setPlaybackSpeed,
      setReadOutLoud,
      setFilterTranscript,
      setRecordConversations,
      setTtsVoiceForLang,
      setStVoiceForLang,
      setMicDeviceId,
      setTranscriptionOutputDeviceId,
      setTranslationMicDeviceId,
      setTranslationOutputDeviceId,
    ],
  );

  return <SettingsContext.Provider value={api}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsAPI {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside <SettingsProvider>");
  return ctx;
}
