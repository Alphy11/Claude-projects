function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const env = {
  PORT: Number(process.env.PORT ?? 0) || (() => {
    throw new Error("PORT environment variable is required");
  })(),
  SONIOX_API_KEY: required("SONIOX_API_KEY"),
  SONIOX_API_WS_URL:
    process.env.SONIOX_API_WS_URL ?? "wss://stt-rt.soniox.com/transcribe-websocket",
  DEFAULT_OBJECT_STORAGE_BUCKET_ID: process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID,
  MAX_SESSION_MINUTES: Number(process.env.MAX_SESSION_MINUTES ?? 90),
  RECORD_FIXTURE: process.env.RECORD_FIXTURE === "true",
  NODE_ENV: process.env.NODE_ENV ?? "development",
};
