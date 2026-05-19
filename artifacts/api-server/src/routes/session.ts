import { Router } from "express";
import { CreateSessionTokenBodySchema } from "@wp/api-zod";
import { SonioxNodeClient } from "../lib/soniox.js";
import { logger } from "../logger.js";

// Scaffolded but not currently mounted in the main router. See spec §8.2.
export const sessionRouter = Router();

sessionRouter.post("/session-token", async (req, res) => {
  const parsed = CreateSessionTokenBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const durationSeconds = parsed.data.duration_seconds ?? 3600;

  try {
    const tempKey = await SonioxNodeClient.auth.createTemporaryKey({
      usage_type: "transcribe_websocket",
      expires_in_seconds: durationSeconds,
    });
    res.json({
      api_key: (tempKey as { api_key: string }).api_key,
      expires_at: new Date(Date.now() + durationSeconds * 1000).toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Failed to create temporary Soniox key");
    res.status(502).json({ error: "Failed to create session token" });
  }
});
