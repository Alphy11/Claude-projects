export type Language = "en" | "vi" | "ko";

export type TranscriptionMode =
  | "vi-en" | "en-vi"
  | "ko-en" | "en-ko"
  | "vi-ko" | "ko-vi";

export type RecordingStatus = "idle" | "recording" | "draining";

export type TranscriberStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export type TtsStatus = "idle" | "playing";

export interface SpeakerChunk {
  id: number;
  speaker: string;
  original: string;
  translation: string;
  committedAt: number;
}

export interface SavedConversation {
  id: string;
  savedAt: number;
  chunks: SpeakerChunk[];
}

export const MAX_SAVED = 5;

export interface SettingsState {
  mode: TranscriptionMode;
  playbackSpeed: number;
  readOutLoud: boolean;
  filterTranscript: boolean;
  recordConversations: boolean;
  ttsVoices: Record<Language, string>;
  stVoices: Record<Language, string>;
  micDeviceId: string | null;
  transcriptionOutputDeviceId: string | null;
  translationMicDeviceId: string | null;
  translationOutputDeviceId: string | null;
}

export interface RealtimeToken {
  text: string;
  is_final: boolean;
  speaker: string;
  translation_status: "none" | "original" | "translation";
  language: string;
}

export interface PartialBlock {
  speaker: string;
  language: string;
  text: string;
}

export function langsForMode(mode: TranscriptionMode): {
  src: Language;
  tgt: Language;
} {
  const [src, tgt] = mode.split("-") as [Language, Language];
  return { src, tgt };
}
