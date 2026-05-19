import { Router } from "express";
import { TtsGenerateRequestSchema } from "@wp/api-zod";
import { SonioxNodeClient } from "../lib/soniox.js";
import { logger } from "../logger.js";

export const ttsRouter = Router();

const VOICE_DEFAULTS = {
  en: "en_us_male_warm",
  vi: "vi_vn_female_calm",
  ko: "ko_kr_female_clear",
};

ttsRouter.get("/tts/voices", async (_req, res) => {
  try {
    const voices = await SonioxNodeClient.tts.listModels();
    res.json(voices);
  } catch (err) {
    logger.error({ err }, "Failed to list TTS voices");
    res.status(502).json({ error: "Failed to list voices" });
  }
});

ttsRouter.get("/tts/voice-defaults", (_req, res) => {
  res.json(VOICE_DEFAULTS);
});

ttsRouter.post("/tts/generate", async (req, res) => {
  const parsed = TtsGenerateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.format() });
    return;
  }
  const { text, lang, voice, format = "mp3" } = parsed.data;
  const resolvedVoice = voice ?? VOICE_DEFAULTS[lang as keyof typeof VOICE_DEFAULTS];
  if (!resolvedVoice) {
    res.status(400).json({ error: `No voice for language ${lang}` });
    return;
  }

  try {
    const result = await SonioxNodeClient.tts.generate({
      text,
      voice: resolvedVoice,
      model: "tts-rt-v1",
      language: lang,
      audio_format: format,
    });

    const contentType =
      format === "wav" ? "audio/wav" : format === "opus" ? "audio/opus" : "audio/mpeg";
    res.setHeader("Content-Type", contentType);

    const audio = (result as { audio?: Buffer | Uint8Array }).audio ?? result;
    res.send(Buffer.isBuffer(audio) ? audio : Buffer.from(audio as Uint8Array));
  } catch (err) {
    logger.error({ err }, "TTS generation failed");
    res.status(502).json({ error: "TTS generation failed" });
  }
});
