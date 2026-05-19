import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logger } from "../logger.js";
import { uploadFileToGcs } from "./gcs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RECORDINGS_DIR = path.resolve(__dirname, "../recordings");
const FALLBACK_DIR = path.resolve(__dirname, "../../../recordings");

export function ensureRecordingDir(conversationId: string): string {
  const dir = path.join(RECORDINGS_DIR, conversationId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function openLocalRecordingStream(
  conversationId: string,
  extension: "webm" | "mp4" | "wav",
): { path: string; stream: fs.WriteStream } {
  const dir = ensureRecordingDir(conversationId);
  const filename = `part-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
  const filePath = path.join(dir, filename);
  return { path: filePath, stream: fs.createWriteStream(filePath) };
}

export async function migrateLocalRecordingsToGcs(): Promise<void> {
  for (const root of [RECORDINGS_DIR, FALLBACK_DIR]) {
    if (!fs.existsSync(root)) continue;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(webm|mp4)$/i.test(entry.name)) files.push(full);
      }
    };
    walk(root);

    for (const localPath of files) {
      const filename = path.basename(localPath);
      const dest = `recordings/pre-migration/${filename}`;
      const contentType = filename.endsWith(".mp4") ? "video/mp4" : "audio/webm";
      const ok = await uploadFileToGcs(localPath, dest, contentType);
      if (ok) {
        try {
          fs.unlinkSync(localPath);
        } catch (err) {
          logger.warn({ err, localPath }, "Failed to delete local file after upload");
        }
      }
    }
  }
}
