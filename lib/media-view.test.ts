import { beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNED_MEDIA_FIRST_WAIT_MS, SIGNED_MEDIA_RETRY_WAIT_MS } from "@/lib/constants";
import { mediaStoragePath, sheetView, signedMediaTag, signedMediaUrl, SIGNED_MEDIA_MAX_ATTEMPTS } from "@/lib/media-view";
import { SIGNED_READ_TTL_SECONDS, SIGNED_URL_CACHE_SECONDS } from "@/lib/storage";

const createSignedReadUrl = vi.hoisted(() => vi.fn());
const cachedById = vi.hoisted(() => vi.fn());

vi.mock("@/lib/storage", () => ({
  createSignedReadUrl,
  SIGNED_READ_TTL_SECONDS: 60 * 60,
  SIGNED_URL_CACHE_SECONDS: 45 * 60,
}));

vi.mock("@/lib/teacher-cache", () => ({
  cachedById: (...args: unknown[]) => cachedById(...args),
}));

describe("sheetView", () => {
  it("detects images, PDFs, and other files", () => {
    expect(sheetView("teachers/a/sheet.png")).toBe("image");
    expect(sheetView("teachers/a/sheet.PDF")).toBe("pdf");
    expect(sheetView("teachers/a/sheet")).toBe("pdf");
    expect(sheetView("teachers/a/sheet.musicxml")).toBe("musicxml");
    expect(sheetView("teachers/a/sheet.xml")).toBe("musicxml");
  });
});

describe("mediaStoragePath", () => {
  it("reads a storage path and ignores pending-shaped junk", () => {
    expect(mediaStoragePath({ storagePath: "teachers/a/x.pdf" })).toBe("teachers/a/x.pdf");
    expect(mediaStoragePath({ storagePath: "pending" })).toBeNull();
    expect(mediaStoragePath({ storagePath: 1 })).toBeNull();
    expect(mediaStoragePath(null)).toBeNull();
  });
});

describe("signed media cache", () => {
  it("expires before the signed URL does", () => {
    expect(SIGNED_URL_CACHE_SECONDS).toBe(45 * 60);
    expect(SIGNED_READ_TTL_SECONDS).toBe(60 * 60);
    expect(SIGNED_URL_CACHE_SECONDS).toBeLessThan(SIGNED_READ_TTL_SECONDS);
  });

  it("tags cache entries by storage path", () => {
    expect(signedMediaTag("teachers/a/x.pdf")).toBe("media:teachers/a/x.pdf");
  });
});

describe("signedMediaUrl", () => {
  beforeEach(() => {
    createSignedReadUrl.mockReset();
    cachedById.mockReset();
    cachedById.mockImplementation((_key, _id, _extra, _tags, _revalidate, load: () => Promise<string>) => load());
  });

  it("returns null for empty paths without signing", async () => {
    expect(await signedMediaUrl(null)).toBeNull();
    expect(await signedMediaUrl("pending")).toBeNull();
    expect(createSignedReadUrl).not.toHaveBeenCalled();
  });

  it("succeeds on the first try", async () => {
    createSignedReadUrl.mockResolvedValueOnce("https://signed.example/a");
    await expect(signedMediaUrl("teachers/a/x.mp4")).resolves.toBe("https://signed.example/a");
    expect(createSignedReadUrl).toHaveBeenCalledTimes(1);
    expect(cachedById).toHaveBeenCalledTimes(1);
  });

  it("retries once and succeeds on the second try", async () => {
    createSignedReadUrl.mockRejectedValueOnce(new Error("storage sign read timed out after 10000ms"));
    createSignedReadUrl.mockResolvedValueOnce("https://signed.example/b");
    await expect(signedMediaUrl("teachers/b/x.mp4")).resolves.toBe("https://signed.example/b");
    expect(createSignedReadUrl).toHaveBeenCalledTimes(2);
    expect(createSignedReadUrl).toHaveBeenNthCalledWith(1, "teachers/b/x.mp4", SIGNED_READ_TTL_SECONDS, SIGNED_MEDIA_FIRST_WAIT_MS);
    expect(createSignedReadUrl).toHaveBeenNthCalledWith(
      2,
      "teachers/b/x.mp4",
      SIGNED_READ_TTL_SECONDS,
      SIGNED_MEDIA_RETRY_WAIT_MS,
    );
  });

  it("returns null after two failures and does not try a third time", async () => {
    createSignedReadUrl.mockRejectedValue(new Error("storage sign read timed out after 10000ms"));
    await expect(signedMediaUrl("teachers/c/x.mp4")).resolves.toBeNull();
    expect(createSignedReadUrl).toHaveBeenCalledTimes(SIGNED_MEDIA_MAX_ATTEMPTS);
  });
});