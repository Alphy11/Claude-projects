// AUTO-GENERATED from lib/api-spec/src/openapi.yaml
// Do not edit by hand.

import { z } from "zod";

export const HealthCheckResponseSchema = z.object({
  status: z.string(),
});
export type HealthCheckResponse = z.infer<typeof HealthCheckResponseSchema>;

export const TtsVoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  language: z.string(),
  gender: z.string().nullable().optional(),
});
export type TtsVoice = z.infer<typeof TtsVoiceSchema>;

export const TtsVoiceDefaultsSchema = z.object({
  en: z.string(),
  vi: z.string(),
  ko: z.string(),
});
export type TtsVoiceDefaults = z.infer<typeof TtsVoiceDefaultsSchema>;

export const TtsGenerateRequestSchema = z.object({
  text: z.string(),
  lang: z.string(),
  voice: z.string().optional(),
  speed: z.number().optional(),
  format: z.enum(["mp3", "wav", "opus"]).optional(),
});
export type TtsGenerateRequest = z.infer<typeof TtsGenerateRequestSchema>;

export const TranslateRequestSchema = z.object({
  text: z.string(),
  from: z.string(),
  to: z.string(),
});
export type TranslateRequest = z.infer<typeof TranslateRequestSchema>;

export const TranslateResponseSchema = z.object({
  translation: z.string(),
});
export type TranslateResponse = z.infer<typeof TranslateResponseSchema>;

export const CreateSessionTokenBodySchema = z.object({
  duration_seconds: z.number().min(1).max(3600).optional(),
});
export type CreateSessionTokenBody = z.infer<typeof CreateSessionTokenBodySchema>;

export const CreateSessionTokenResponseSchema = z.object({
  api_key: z.string(),
  expires_at: z.string(),
});
export type CreateSessionTokenResponse = z.infer<typeof CreateSessionTokenResponseSchema>;
