import { SIGNED_MEDIA_FIRST_WAIT_MS, SIGNED_MEDIA_RETRY_WAIT_MS } from "@/lib/constants";
import { createSignedReadUrl, SIGNED_READ_TTL_SECONDS, SIGNED_URL_CACHE_SECONDS } from "@/lib/storage";
import { cachedById } from "@/lib/teacher-cache";

type StoredMedia = { storagePath: string };

export function sheetView(path: string): "pdf" | "image" | "musicxml" | "file" {
  const name = path.split("/").pop()?.split("?")[0]?.toLowerCase() ?? "";
  if (/\.(png|jpe?g|webp)$/.test(name)) return "image";
  if (name.endsWith(".xml") || name.endsWith(".musicxml")) return "musicxml";
  if (name.endsWith(".pdf") || !name.includes(".")) return "pdf";
  return "file";
}

export function mediaStoragePath(media: unknown): string | null {
  if (!media || typeof media !== "object") return null;
  if (!("storagePath" in media)) return null;
  const path = (media as StoredMedia).storagePath;
  if (typeof path !== "string" || path === "pending") return null;
  return path;
}

export function signedMediaTag(path: string) {
  return `media:${path}`;
}

const SIGNED_MEDIA_MAX_ATTEMPTS = 2;

async function signMediaOnce(path: string, attempt: number) {
  const waitMs = attempt === 0 ? SIGNED_MEDIA_FIRST_WAIT_MS : SIGNED_MEDIA_RETRY_WAIT_MS;
  const load = () => createSignedReadUrl(path, SIGNED_READ_TTL_SECONDS, waitMs);
  if (attempt === 0) {
    return cachedById("signed-media", path, [], [signedMediaTag(path)], SIGNED_URL_CACHE_SECONDS, load);
  }
  return load();
}

export async function signedMediaUrl(path: string | null) {
  if (!path || path === "pending") return null;
  for (let attempt = 0; attempt < SIGNED_MEDIA_MAX_ATTEMPTS; attempt++) {
    try {
      return await signMediaOnce(path, attempt);
    } catch {
      // one bounded retry; signing uses SIGNED_MEDIA_FIRST_WAIT_MS per attempt
    }
  }
  return null;
}

export { SIGNED_MEDIA_MAX_ATTEMPTS };
