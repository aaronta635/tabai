import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { MEDIA_BUCKET, STORAGE_DOWNLOAD_WAIT_MS, STORAGE_META_WAIT_MS, STORAGE_UPLOAD_WAIT_MS } from "@/lib/constants";
import { withServiceWait } from "@/lib/service-wait";

let cached: SupabaseClient | null = null;

function realtimeTransport() {
  if (typeof globalThis.WebSocket === "function") return globalThis.WebSocket;
  return WebSocket as unknown as typeof globalThis.WebSocket;
}

export function supabaseAdmin() {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url) {
    throw new Error("SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL is required");
  }
  if (!serviceRole) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is unset. Add the service_role secret from Supabase → Project Settings → API to .env.local. The private media bucket cannot be read with the anon key.",
    );
  }
  cached = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: realtimeTransport() },
  });
  return cached;
}

export async function createSignedUpload(path: string, upsert = false) {
  const { data, error } = await withServiceWait(
    supabaseAdmin().storage.from(MEDIA_BUCKET).createSignedUploadUrl(path, { upsert }),
    "storage sign upload",
    STORAGE_META_WAIT_MS,
  );
  if (error || !data) {
    throw new Error(error?.message ?? "Could not create upload URL");
  }
  return data;
}

export const SIGNED_READ_TTL_SECONDS = 60 * 60;
export const SIGNED_URL_CACHE_SECONDS = 45 * 60;

export async function createSignedReadUrl(
  path: string,
  expiresIn = SIGNED_READ_TTL_SECONDS,
  waitMs = STORAGE_META_WAIT_MS,
) {
  const { data, error } = await withServiceWait(
    supabaseAdmin().storage.from(MEDIA_BUCKET).createSignedUrl(path, expiresIn),
    "storage sign read",
    waitMs,
  );
  if (error || !data) {
    throw new Error(error?.message ?? "Could not create read URL");
  }
  return data.signedUrl;
}

export async function downloadMedia(path: string) {
  const { data, error } = await withServiceWait(
    supabaseAdmin().storage.from(MEDIA_BUCKET).download(path),
    "storage download",
    STORAGE_DOWNLOAD_WAIT_MS,
  );
  if (error || !data) {
    throw new Error(error?.message ?? "Could not download media");
  }
  return Buffer.from(await withServiceWait(data.arrayBuffer(), "storage download body", STORAGE_DOWNLOAD_WAIT_MS));
}

export async function uploadMedia(path: string, body: Buffer, contentType: string) {
  const { error } = await withServiceWait(
    supabaseAdmin().storage.from(MEDIA_BUCKET).upload(path, body, {
      contentType,
      upsert: true,
    }),
    "storage upload",
    STORAGE_UPLOAD_WAIT_MS,
  );
  if (error) {
    throw new Error(error.message);
  }
}

export async function removeMedia(path: string) {
  const { error } = await withServiceWait(
    supabaseAdmin().storage.from(MEDIA_BUCKET).remove([path]),
    "storage remove",
    STORAGE_META_WAIT_MS,
  );
  if (error) {
    throw new Error(error.message);
  }
}
