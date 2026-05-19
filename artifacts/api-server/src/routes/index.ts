import { Router } from "express";
import { healthzRouter } from "./healthz.js";
import { ttsRouter } from "./tts.js";
import { translateRouter } from "./translate.js";

export const apiRouter = Router();

apiRouter.use(healthzRouter);
apiRouter.use(ttsRouter);
apiRouter.use(translateRouter);
// Session token route is scaffolded but not wired (see spec §8.2).
// apiRouter.use(sessionRouter);
