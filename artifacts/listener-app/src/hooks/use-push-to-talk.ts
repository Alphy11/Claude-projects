import { useCallback, useRef, useState } from "react";
import type { RealtimeToken, TranscriptionMode } from "../modules/types";
import { langsForMode } from "../modules/types";

export type PttPhase = "idle" | "recording" | "processing" | "result" | "error";

export interface PttResult {
  original: string;
  translation: string;
}

export interface UsePushToTalkOptions {
  mode: TranscriptionMode;
  translationMicDeviceId: string | null;
  conversationId: string;
  deviceId: string;
}

function pickMimeType(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported?.(c)) return c;
  }
  return "audio/webm";
}

interface Accumulator {
  push(token: RealtimeToken): void;
  result(): PttResult;
}

export function buildTokenAccumulator(): Accumulator {
  let finalOriginal = "";
  let partialOriginal = "";
  let finalTranslation = "";
  let partialTranslation = "";

  return {
    push(token) {
      const text = token.text;
      if (token.translation_status === "translation") {
        if (token.is_final) {
          finalTranslation += text;
          partialTranslation = "";
        } else {
          partialTranslation += text;
        }
      } else {
        if (token.is_final) {
          finalOriginal += text;
          partialOriginal = "";
        } else {
          partialOriginal += text;
        }
      }
    },
    result() {
      return {
        original: (finalOriginal + partialOriginal).trim(),
        translation: (finalTranslation + partialTranslation).trim(),
      };
    },
  };
}

export function usePushToTalk(opts: UsePushToTalkOptions) {
  const [phase, setPhase] = useState<PttPhase>("idle");
  const [result, setResult] = useState<PttResult>({ original: "", translation: "" });
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const accumulatorRef = useRef<Accumulator | null>(null);

  const start = useCallback(async () => {
    setError(null);
    setResult({ original: "", translation: "" });
    accumulatorRef.current = buildTokenAccumulator();

    const constraints: MediaStreamConstraints = {
      audio: opts.translationMicDeviceId
        ? { deviceId: { exact: opts.translationMicDeviceId } }
        : true,
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    streamRef.current = stream;

    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, { mimeType });
    recorderRef.current = recorder;

    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}/api/transcribe`);
    wsRef.current = ws;

    ws.onopen = () => {
      const { src, tgt } = langsForMode(opts.mode);
      ws.send(JSON.stringify({
        mode: opts.mode,
        deviceId: opts.deviceId,
        recordConversations: false,
        audioMimeType: mimeType,
        conversationId: opts.conversationId,
        // PTT-specific markers if the server cares to differentiate:
        ptt: true,
        srcLang: src,
        tgtLang: tgt,
      }));
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(ev.data);
        }
      };
      recorder.start(250);
      setPhase("recording");
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      try {
        const msg = JSON.parse(ev.data) as {
          type: string;
          result?: { tokens?: RealtimeToken[] };
          message?: string;
        };
        if (msg.type === "result" && msg.result?.tokens && accumulatorRef.current) {
          for (const t of msg.result.tokens) accumulatorRef.current.push(t);
          setResult(accumulatorRef.current.result());
        } else if (msg.type === "error") {
          setError(msg.message ?? "Server error");
          setPhase("error");
        }
      } catch {
        // Ignore unparseable messages.
      }
    };

    ws.onerror = () => {
      setError("Connection error");
      setPhase("error");
    };

    ws.onclose = () => {
      if (accumulatorRef.current) {
        setResult(accumulatorRef.current.result());
      }
      setPhase((p) => (p === "error" ? p : "idle"));
    };
  }, [opts.mode, opts.translationMicDeviceId, opts.conversationId, opts.deviceId]);

  const stop = useCallback(() => {
    setPhase("processing");
    try {
      recorderRef.current?.stop();
    } catch {
      // Ignore.
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send("finish");
    }
  }, []);

  const cancel = useCallback(() => {
    try {
      recorderRef.current?.stop();
    } catch {
      // Ignore.
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    try {
      wsRef.current?.close();
    } catch {
      // Ignore.
    }
    wsRef.current = null;
    setPhase("idle");
  }, []);

  return { phase, result, error, start, stop, cancel };
}
