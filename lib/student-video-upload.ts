/** Client-side video MIME for student takes (no extra copy of the file body). */

const VIDEO_PREFIXES = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"]);

/** Drop codec parameters iOS sometimes adds to Content-Type on the signed PUT. */
export function baseContentType(type: string): string {
  const base = type.split(";")[0]?.trim().toLowerCase() ?? "";
  return base || "";
}

export function isSupportedStudentVideoMime(mime: string): boolean {
  const base = baseContentType(mime);
  return VIDEO_PREFIXES.has(base);
}

/**
 * Prefer the browser-reported type; default to video/mp4 when empty (previous behaviour).
 * Do not override from filename — bucket MIME allowlists are not confirmed in repo config.
 */
export function videoMimeForUpload(file: Pick<File, "name" | "type">): string {
  const fromType = baseContentType(file.type || "");
  if (fromType.startsWith("video/") && isSupportedStudentVideoMime(fromType)) return fromType;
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
  return { "Content-Type": mime || "video/mp4" };
}

export type UploadPutErrorKey = "unsupported" | "tooLarge" | "timeout" | "token" | "generic";

export function uploadPutErrorKey(status: number, bodyText: string): UploadPutErrorKey {
  const lower = bodyText.toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    lower.includes("invalid jwt") ||
    lower.includes("jwt expired") ||
    lower.includes("token has expired") ||
    (lower.includes("token") && (lower.includes("invalid") || lower.includes("expired")))
  ) {
    return "token";
  }
  if (
    status === 413 ||
    lower.includes("exceeded the maximum allowed size") ||
    lower.includes("payload too large") ||
    lower.includes("entity too large")
  ) {
    return "tooLarge";
  }
  if (status === 408 || lower.includes("timeout") || lower.includes("timed out")) return "timeout";
  if (
    status === 415 ||
    (lower.includes("mime") && lower.includes("not supported")) ||
    (lower.includes("content-type") && lower.includes("not allowed"))
  ) {
    return "unsupported";
  }
  return "generic";
}

export function studentUploadErrorMessage(
  key: UploadPutErrorKey,
  t: (
    k: "uploadUnsupported" | "uploadTooLarge" | "uploadTimeout" | "uploadToken" | "uploadFailed",
  ) => string,
): string {
  switch (key) {
    case "unsupported":
      return t("uploadUnsupported");
    case "tooLarge":
      return t("uploadTooLarge");
    case "timeout":
      return t("uploadTimeout");
    case "token":
      return t("uploadToken");
    default:
      return t("uploadFailed");
  }
}

export async function readUploadPutError(res: Response): Promise<UploadPutErrorKey> {
  const body = (await res.text().catch(() => "")).slice(0, 240);
  return uploadPutErrorKey(res.status, body || res.statusText);
}

export function isNetworkUploadFailure(err: unknown) {
  if (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: string }).name === "AbortError"
  ) {
    return true;
  }
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("aborted")
  );
}

export function studentUploadFailureMessage(
  err: unknown,
  putKey: UploadPutErrorKey | null,
  t: (
    k:
      | "uploadUnsupported"
      | "uploadTooLarge"
      | "uploadTimeout"
      | "uploadToken"
      | "uploadFailed"
      | "uploadNotSent",
  ) => string,
): string {
  if (isNetworkUploadFailure(err)) return t("uploadNotSent");
  if (putKey) return studentUploadErrorMessage(putKey, t);
  return t("uploadNotSent");
}