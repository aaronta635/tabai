/** Client-side video MIME for student takes (no extra copy of the file body). */

const VIDEO_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

const VIDEO_PREFIXES = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"]);

export function videoExtFromName(filename: string): string | null {
  const dot = filename.lastIndexOf(".");
  if (dot < 1) return null;
  return filename.slice(dot).toLowerCase();
}

export function videoMimeFromFilename(filename: string): string | null {
  const ext = videoExtFromName(filename);
  return ext ? (VIDEO_EXT[ext] ?? null) : null;
}

/** Drop codec parameters iOS sometimes adds to Content-Type on the signed PUT. */
export function baseContentType(type: string): string {
  const base = type.split(";")[0]?.trim().toLowerCase() ?? "";
  return base || "application/octet-stream";
}

export function isSupportedStudentVideoMime(mime: string): boolean {
  const base = baseContentType(mime);
  return VIDEO_PREFIXES.has(base);
}

/**
 * Resolve the PUT Content-Type for a picked file. Prefer the browser type, then the
 * filename extension (iPhone often leaves type empty for some .MOV exports).
 */
export function videoMimeForUpload(file: Pick<File, "name" | "type">): string {
  const fromType = baseContentType(file.type || "");
  if (fromType.startsWith("video/") && isSupportedStudentVideoMime(fromType)) return fromType;
  const fromName = videoMimeFromFilename(file.name);
  if (fromName) return fromName;
  return "video/mp4";
}

export function uploadSignBody(file: Pick<File, "name" | "size" | "type">) {
  return {
    size: file.size,
    filename: file.name,
    contentType: videoMimeForUpload(file),
  };
}

export function uploadPutHeaders(file: Pick<File, "name" | "type">, signedContentType?: string | null) {
  const mime = signedContentType?.trim()
    ? baseContentType(signedContentType)
    : videoMimeForUpload(file);
  return { "Content-Type": mime };
}

export type UploadPutErrorKey = "unsupported" | "tooLarge" | "timeout" | "generic";

export function uploadPutErrorKey(status: number, bodyText: string): UploadPutErrorKey {
  const lower = bodyText.toLowerCase();
  if (status === 413 || lower.includes("payload too large") || lower.includes("too large")) return "tooLarge";
  if (status === 408 || lower.includes("timeout") || lower.includes("timed out")) return "timeout";
  if (
    status === 400 ||
    status === 415 ||
    lower.includes("mime") ||
    lower.includes("content-type") ||
    lower.includes("not supported")
  ) {
    return "unsupported";
  }
  return "generic";
}

export function studentUploadErrorMessage(
  key: UploadPutErrorKey,
  t: (k: "uploadUnsupported" | "uploadTooLarge" | "uploadTimeout" | "uploadFailed") => string,
): string {
  switch (key) {
    case "unsupported":
      return t("uploadUnsupported");
    case "tooLarge":
      return t("uploadTooLarge");
    case "timeout":
      return t("uploadTimeout");
    default:
      return t("uploadFailed");
  }
}

export async function readUploadPutError(res: Response): Promise<UploadPutErrorKey> {
  const body = (await res.text().catch(() => "")).slice(0, 240);
  return uploadPutErrorKey(res.status, body || res.statusText);
}