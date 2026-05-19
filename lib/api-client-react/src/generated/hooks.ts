// AUTO-GENERATED from lib/api-spec/src/openapi.yaml
// Do not edit by hand.

import { useQuery, useMutation, type UseQueryOptions } from "@tanstack/react-query";
import type {
  HealthCheckResponse,
  TtsVoice,
  TtsVoiceDefaults,
  TtsGenerateRequest,
  TranslateRequest,
  TranslateResponse,
  CreateSessionTokenBody,
  CreateSessionTokenResponse,
} from "@wp/api-zod";

const API_BASE = "/api";

async function jsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Request to ${path} failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function useHealthCheck(
  options?: Omit<UseQueryOptions<HealthCheckResponse>, "queryKey" | "queryFn">,
) {
  return useQuery({
    queryKey: ["healthz"],
    queryFn: () => jsonRequest<HealthCheckResponse>("/healthz"),
    ...options,
  });
}

export function useListTtsVoices(
  options?: Omit<UseQueryOptions<TtsVoice[]>, "queryKey" | "queryFn">,
) {
  return useQuery({
    queryKey: ["tts", "voices"],
    queryFn: () => jsonRequest<TtsVoice[]>("/tts/voices"),
    ...options,
  });
}

export function useTtsVoiceDefaults(
  options?: Omit<UseQueryOptions<TtsVoiceDefaults>, "queryKey" | "queryFn">,
) {
  return useQuery({
    queryKey: ["tts", "voice-defaults"],
    queryFn: () => jsonRequest<TtsVoiceDefaults>("/tts/voice-defaults"),
    ...options,
  });
}

export function useGenerateTts() {
  return useMutation({
    mutationFn: async (body: TtsGenerateRequest) => {
      const res = await fetch(`${API_BASE}/tts/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`TTS generate failed: ${res.status}`);
      return res.blob();
    },
  });
}

export function useTranslateText() {
  return useMutation({
    mutationFn: (body: TranslateRequest) =>
      jsonRequest<TranslateResponse>("/translate", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}

export function useCreateSessionToken() {
  return useMutation({
    mutationFn: (body: CreateSessionTokenBody) =>
      jsonRequest<CreateSessionTokenResponse>("/session-token", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  });
}
