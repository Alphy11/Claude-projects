import { Router } from "express";
import { TranslateRequestSchema } from "@wp/api-zod";
import { logger } from "../logger.js";

export const translateRouter = Router();

translateRouter.post("/translate", async (req, res) => {
  const parsed = TranslateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  const { text, from, to } = parsed.data;

  try {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.searchParams.set("q", text);
    url.searchParams.set("langpair", `${from}|${to}`);
    const upstream = await fetch(url.toString());
    if (!upstream.ok) {
      res.status(502).json({ error: "Upstream translation failed" });
      return;
    }
    const data = (await upstream.json()) as {
      responseData?: { translatedText?: string };
    };
    res.json({ translation: data.responseData?.translatedText ?? "" });
  } catch (err) {
    logger.error({ err }, "Translation failed");
    res.status(502).json({ error: "Translation failed" });
  }
});

translateRouter.post("/ptt", (_req, res) => {
  res.status(410).json({ error: "Endpoint removed; use client-side flow" });
});
