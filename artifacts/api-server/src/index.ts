import express from "express";
import http from "node:http";
import pinoHttp from "pino-http";
import { WebSocketServer, type WebSocket } from "ws";
import { apiRouter } from "./routes/index.js";
import { handleTranscribeWs } from "./routes/transcribe.js";
import { handleRecordRawWs } from "./routes/record-raw.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { migrateLocalRecordingsToGcs } from "./lib/recordings.js";

const app = express();
app.use(pinoHttp({ logger }));
app.use(express.json({ limit: "1mb" }));
app.use("/api", apiRouter);

const httpServer = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

const activeClients = new Set<WebSocket>();
const registry = { activeClients };

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/api/transcribe") {
    wss.handleUpgrade(req, socket, head, (ws) => handleTranscribeWs(ws, req, registry));
  } else if (url.pathname === "/api/record-raw") {
    wss.handleUpgrade(req, socket, head, (ws) => handleRecordRawWs(ws, req, registry));
  } else {
    socket.destroy();
  }
});

function getActiveSessions(): number {
  return activeClients.size;
}

httpServer.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "API server listening");
  migrateLocalRecordingsToGcs().catch((err) =>
    logger.warn({ err }, "Migration of local recordings to GCS failed"),
  );
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("SIGTERM received; shutting down");
  httpServer.close();
  for (const ws of activeClients) {
    try {
      ws.close(1001, "Server shutting down");
    } catch (err) {
      logger.warn({ err }, "Error closing client during shutdown");
    }
  }
  const deadline = Date.now() + 30_000;
  const poll = setInterval(() => {
    if (getActiveSessions() === 0 || Date.now() > deadline) {
      clearInterval(poll);
      process.exit(0);
    }
  }, 500);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
