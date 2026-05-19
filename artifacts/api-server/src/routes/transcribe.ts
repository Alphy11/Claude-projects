import type { WebSocket } from "ws";
import type { IncomingMessage } from "node:http";
import {
  RealtimeSttSession,
  type SonioxRealtimeSession,
  langsForMode,
  FAMILY_TERMS,
  type Mode,
} from "../lib/soniox.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { openLocalRecordingStream } from "../lib/recordings.js";
import { openGcsWriteStream } from "../lib/gcs.js";

interface TranscribeConfig {
  mode: Mode;
  deviceId: string;
  names?: string;
  keywords?: string;
  notes?: string;
  boost_phrases?: string[];
  recordConversations?: boolean;
  audioMimeType?: string;
  conversationId: string;
}

export function handleTranscribeWs(
  ws: WebSocket,
  _req: IncomingMessage,
  registry: { activeClients: Set<WebSocket> },
): void {
  registry.activeClients.add(ws);

  let session: SonioxRealtimeSession | null = null;
  let localStream: ReturnType<typeof openLocalRecordingStream> | null = null;
  let gcsStream: ReturnType<typeof openGcsWriteStream> | null = null;
  let keepalive: NodeJS.Timeout | null = null;
  let sessionLimitTimer: NodeJS.Timeout | null = null;
  let configured = false;

  const cleanup = () => {
    if (keepalive) clearInterval(keepalive);
    if (sessionLimitTimer) clearTimeout(sessionLimitTimer);
    try {
      session?.close();
    } catch (err) {
      logger.warn({ err }, "Error closing Soniox session");
    }
    try {
      localStream?.stream.end();
    } catch (err) {
      logger.warn({ err }, "Error closing local recording stream");
    }
    try {
      gcsStream?.end();
    } catch (err) {
      logger.warn({ err }, "Error closing GCS stream");
    }
    registry.activeClients.delete(ws);
  };

  ws.on("close", cleanup);
  ws.on("error", (err) => {
    logger.warn({ err }, "Transcribe WS error");
    cleanup();
  });

  ws.on("message", (raw, isBinary) => {
    if (!configured) {
      if (isBinary) return;
      let cfg: TranscribeConfig;
      try {
        cfg = JSON.parse(raw.toString()) as TranscribeConfig;
      } catch (err) {
        logger.warn({ err }, "Invalid transcribe config");
        ws.close(1003, "Invalid config");
        return;
      }
      startSession(cfg);
      configured = true;
      return;
    }

    if (isBinary) {
      const data = raw as Buffer;
      try {
        session?.sendAudio(data);
      } catch (err) {
        logger.warn({ err }, "sendAudio failed");
      }
      localStream?.stream.write(data);
      gcsStream?.write(data);
      return;
    }

    const text = raw.toString();
    if (text === "finish") {
      try {
        session?.finish();
      } catch (err) {
        logger.warn({ err }, "finish() failed");
      }
      return;
    }
    try {
      const msg = JSON.parse(text) as { type?: string };
      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong" }));
      }
    } catch {
      // Ignore unparseable text messages.
    }
  });

  function startSession(cfg: TranscribeConfig) {
    const { src, tgt } = langsForMode(cfg.mode);

    const participantsValue = [cfg.names, cfg.notes].filter(Boolean).join("; ");
    const userKeywords = (cfg.keywords ?? "")
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const boost = cfg.boost_phrases ?? [];

    const sessionConfig = {
      model: "stt-rt-v4",
      audio_format: "auto",
      language_hints: [src],
      enable_speaker_diarization: true,
      enable_language_identification: true,
      translation: { type: "one_way", target_language: tgt },
      context: {
        general: [{ key: "participants", value: participantsValue }],
        text: cfg.notes || undefined,
        terms: [...FAMILY_TERMS, ...userKeywords, ...boost],
      },
    };

    try {
      session = new RealtimeSttSession(
        env.SONIOX_API_KEY,
        env.SONIOX_API_WS_URL,
        sessionConfig,
      );
    } catch (err) {
      logger.error({ err }, "Failed to construct Soniox session");
      ws.send(JSON.stringify({ type: "error", message: "Session init failed" }));
      ws.close(1011, "Soniox init failed");
      return;
    }

    session.on("token", (...args: unknown[]) => {
      const result = args[0];
      ws.send(JSON.stringify({ type: "result", result }));
    });
    session.on("error", (...args: unknown[]) => {
      const err = args[0];
      logger.warn({ err }, "Soniox session error");
      ws.send(JSON.stringify({ type: "error", message: String(err) }));
    });

    try {
      const maybePromise = session.connect();
      if (maybePromise instanceof Promise) {
        maybePromise.catch((err) => {
          logger.error({ err }, "Soniox connect failed");
          ws.close(1011, "Soniox connect failed");
        });
      }
    } catch (err) {
      logger.error({ err }, "Soniox connect threw synchronously");
      ws.close(1011, "Soniox connect failed");
      return;
    }

    ws.send(JSON.stringify({ type: "started" }));

    if (cfg.recordConversations) {
      const ext = cfg.audioMimeType?.includes("mp4") ? "mp4" : "webm";
      localStream = openLocalRecordingStream(cfg.conversationId, ext);
      const gcsPath = `recordings/${cfg.conversationId}/${localStream.path.split("/").pop()}`;
      const contentType = ext === "mp4" ? "video/mp4" : "audio/webm";
      gcsStream = openGcsWriteStream(gcsPath, contentType);
    }

    keepalive = setInterval(() => {
      try {
        ws.ping();
      } catch (err) {
        logger.warn({ err }, "ping failed");
      }
    }, 25_000);

    sessionLimitTimer = setTimeout(() => {
      ws.send(
        JSON.stringify({ type: "error", message: "Session limit exceeded" }),
      );
      ws.close(1000, "Session limit reached");
    }, env.MAX_SESSION_MINUTES * 60_000);
  }
}
