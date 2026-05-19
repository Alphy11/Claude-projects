import type { WebSocket } from "ws";
import type { IncomingMessage } from "node:http";
import fs from "node:fs";
import { openLocalRecordingStream } from "../lib/recordings.js";
import { logger } from "../logger.js";

const SAMPLE_RATE = 16000;
const NUM_CHANNELS = 1;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;

export function handleRecordRawWs(
  ws: WebSocket,
  req: IncomingMessage,
  registry: { activeClients: Set<WebSocket> },
): void {
  registry.activeClients.add(ws);

  const url = new URL(req.url ?? "/", "http://localhost");
  const conversationId = url.searchParams.get("conversationId") ?? `raw-${Date.now()}`;
  const target = openLocalRecordingStream(conversationId, "wav");
  // We'll write the body of the WAV first, then patch the header on close.
  target.stream.write(Buffer.alloc(44));

  const chunks: Buffer[] = [];

  ws.on("message", (raw, isBinary) => {
    if (!isBinary) return;
    const buf = raw as Buffer;
    chunks.push(buf);
    target.stream.write(buf);
  });

  const finalize = () => {
    target.stream.end(() => {
      try {
        const pcm = Buffer.concat(chunks);
        const dataSize = pcm.length;
        const header = buildWavHeader(dataSize);
        const fd = fs.openSync(target.path, "r+");
        fs.writeSync(fd, header, 0, 44, 0);
        fs.closeSync(fd);
      } catch (err) {
        logger.warn({ err, path: target.path }, "Failed to finalize WAV header");
      }
    });
    registry.activeClients.delete(ws);
  };

  ws.on("close", finalize);
  ws.on("error", (err) => {
    logger.warn({ err }, "record-raw WS error");
    finalize();
  });
}

function buildWavHeader(dataSize: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(NUM_CHANNELS, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * NUM_CHANNELS * BYTES_PER_SAMPLE, 28);
  header.writeUInt16LE(NUM_CHANNELS * BYTES_PER_SAMPLE, 32);
  header.writeUInt16LE(BITS_PER_SAMPLE, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return header;
}
