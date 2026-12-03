import type { FailedUploadStage } from "@prisma/client";
import {
  parseFailedUploadReason,
  parseSubmissionKindForFail,
  reasonFromSignError,
  reasonFromUploadPutKey,
} from "@/lib/failed-upload-reason";
import { baseContentType, type UploadPutErrorKey } from "@/lib/student-video-upload";

export type StudentUploadFailReport = {
  stage: FailedUploadStage;
  kind?: "take" | "practice" | "overdub";
  file?: Pick<File, "size" | "type">;
  mediaId?: string;
  httpStatus?: number;
  errorKey?: UploadPutErrorKey;
  signError?: string;
  reason?: string;
  aborted?: boolean;
};

function resolveReason(report: StudentUploadFailReport) {
  if (report.aborted) return "network_aborted";
  const explicit = parseFailedUploadReason(report.reason);
  if (explicit) return explicit;
  if (report.errorKey) return reasonFromUploadPutKey(report.errorKey);
  if (report.signError || report.httpStatus) {
    return reasonFromSignError(report.signError, report.httpStatus);
  }
  return "other";
}

/** Fire-and-forget client report; never throws. */
export function reportStudentUploadFailed(code: string, report: StudentUploadFailReport) {
  const kind = report.kind ? parseSubmissionKindForFail(report.kind) : null;
  const body = {
    stage: report.stage,
    kind: kind ?? undefined,
    fileSizeBytes: report.file?.size,
    contentType: report.file?.type ? baseContentType(report.file.type) : undefined,
    mediaId: report.mediaId,
    httpStatus: report.httpStatus,
    reason: resolveReason(report),
    errorKey: report.errorKey,
  };
  void (async () => {
    try {
      await fetch(`/api/l/${code}/upload-failed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      // Reporting must never disturb the student UI.
    }
  })();
}