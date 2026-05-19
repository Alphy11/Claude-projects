import { Storage } from "@google-cloud/storage";
import type { Writable } from "node:stream";
import { env } from "../env.js";
import { logger } from "../logger.js";

const SIDECAR_TOKEN_URL = "http://127.0.0.1:1106/token";

async function fetchSidecarToken(): Promise<{ access_token: string; expires_in: number }> {
  const res = await fetch(SIDECAR_TOKEN_URL);
  if (!res.ok) throw new Error(`Sidecar token fetch failed: ${res.status}`);
  return res.json() as Promise<{ access_token: string; expires_in: number }>;
}

let storageClient: Storage | null = null;

function getStorage(): Storage | null {
  if (!env.DEFAULT_OBJECT_STORAGE_BUCKET_ID) return null;
  if (storageClient) return storageClient;

  storageClient = new Storage({
    authClient: {
      // Minimal custom auth using the sidecar token endpoint.
      getAccessToken: async () => {
        const { access_token } = await fetchSidecarToken();
        return access_token;
      },
      getRequestHeaders: async () => {
        const { access_token } = await fetchSidecarToken();
        return { Authorization: `Bearer ${access_token}` };
      },
      // The Storage client only needs these two methods from authClient at runtime.
    } as never,
  });
  return storageClient;
}

export function openGcsWriteStream(
  destPath: string,
  contentType: string,
): Writable | null {
  const storage = getStorage();
  if (!storage) return null;
  const bucketName = env.DEFAULT_OBJECT_STORAGE_BUCKET_ID!;
  const file = storage.bucket(bucketName).file(destPath);
  const stream = file.createWriteStream({ resumable: true, contentType });
  stream.on("error", (err) => logger.error({ err, destPath }, "GCS write error"));
  return stream;
}

export async function uploadFileToGcs(
  localPath: string,
  destPath: string,
  contentType: string,
): Promise<boolean> {
  const storage = getStorage();
  if (!storage) return false;
  try {
    await storage
      .bucket(env.DEFAULT_OBJECT_STORAGE_BUCKET_ID!)
      .upload(localPath, { destination: destPath, contentType, resumable: true });
    return true;
  } catch (err) {
    logger.error({ err, localPath, destPath }, "GCS upload failed");
    return false;
  }
}
