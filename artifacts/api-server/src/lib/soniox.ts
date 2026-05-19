// Thin wrapper around the @soniox/node SDK. The SDK's actual exports may
// differ across versions; this module centralizes the access points so the
// rest of the server doesn't import from "@soniox/node" directly.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
import * as Soniox from "@soniox/node";
import { env } from "../env.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SonioxAny = Soniox as any;

export const SonioxNodeClient = new SonioxAny.SonioxNodeClient({
  apiKey: env.SONIOX_API_KEY,
});

export const RealtimeSttSession = SonioxAny.RealtimeSttSession as {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  new (apiKey: string, wsUrl: string, config: unknown): SonioxRealtimeSession;
};

export interface SonioxRealtimeSession {
  connect(): Promise<void> | void;
  sendAudio(data: Buffer | Uint8Array): void;
  finish(): void;
  close(): void;
  on(event: "token" | "error" | "close", cb: (...args: unknown[]) => void): void;
}

export type Mode =
  | "vi-en" | "en-vi"
  | "ko-en" | "en-ko"
  | "vi-ko" | "ko-vi";

export function langsForMode(mode: Mode): { src: string; tgt: string } {
  const [src, tgt] = mode.split("-");
  return { src, tgt };
}

export const FAMILY_TERMS = [
  "phở", "bún", "cơm", "kimchi", "bibimbap",
  "Lam", "Tahm", "Phương", "Lê",
  "blood pressure", "prescription", "appointment",
];
