import type { FailedUploadReason, FailedUploadStage } from "@prisma/client";
import type { UploadPutErrorKey } from "@/lib/student-video-upload";

export function reasonFromUploadPutKey(key: UploadPutErrorKey): FailedUploadReason {
  switch (key) {
    case "token":
      return "invalid_token";
    case "tooLarge":
      return "too_large";
    case "unsupported":
      return "unsupported_type";
    case "timeout":
      return "network_aborted";
    default:
      return "other";
  }
}

export function reasonFromSignError(error: string | undefined, httpStatus?: number): FailedUploadReason {
  const normalized = (error ?? "").toLowerCase();
  if (normalized.includes("file too large") || normalized.includes("too large")) return "too_large";
  if (normalized.includes("could not create upload") || httpStatus === 500) return "storage_error";
  if (httpStatus === 401 || httpStatus === 403) return "invalid_token";
  return "other";
}

export function parseFailedUploadStage(value: unknown): FailedUploadStage | null {
  if (value === "sign" || value === "put" || value === "complete") return value;
  return null;
}

export function parseFailedUploadReason(value: unknown): FailedUploadReason | null {
  const reasons: FailedUploadReason[] = [
    "too_large",
    "unsupported_type",
    "invalid_token",
    "network_aborted",
    "storage_error",
    "other",
  ];
  if (typeof value === "string" && reasons.includes(value as FailedUploadReason)) {
    return value as FailedUploadReason;
  }
  return null;
}

export function parseSubmissionKindForFail(value: unknown) {
  if (value === "take" || value === "practice" || value === "overdub") return value;
  return null;
}

const CLIENT_REPORT_ID = /^[a-zA-Z0-9_-]{8,64}$/;

export function parseClientReportId(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!CLIENT_REPORT_ID.test(trimmed)) return undefined;
  return trimmed;
}