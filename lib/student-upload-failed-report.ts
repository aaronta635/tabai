import type { FailedUploadStage } from "@prisma/client";
import {
  parseFailedUploadReason,
  parseSubmissionKindForFail,
  reasonFromSignError,
  reasonFromUploadPutKey,
} from "@/lib/failed-upload-reason";
import { baseContentType, type UploadPutErrorKey } from "@/lib/student-video-upload";
import {
  dequeueFailedUploadReports,
  enqueueFailedUploadReport,
  listQueuedFailedUploadReports,
  newFailedUploadReportId,
  type QueuedFailedUploadReport,
} from "@/lib/student-upload-failed-queue";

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
  reportId?: string;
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

function buildPayload(code: string, report: StudentUploadFailReport, reportId: string) {
  const kind = report.kind ? parseSubmissionKindForFail(report.kind) : null;
  return {
    reportId,
    stage: report.stage,
    kind: kind ?? undefined,
    fileSizeBytes: report.file?.size,
    contentType: report.file?.type ? baseContentType(report.file.type) : undefined,
    mediaId: report.mediaId,
    httpStatus: report.httpStatus,
    reason: resolveReason(report),
    errorKey: report.errorKey,
    pieceCode: code,
  };
}

async function postReport(code: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/l/${code}/upload-failed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.ok || response.status === 201;
}

async function sendOrQueue(code: string, report: StudentUploadFailReport, reportId: string) {
  const body = buildPayload(code, report, reportId);
  const queued: QueuedFailedUploadReport = {
    reportId,
    pieceCode: code,
    stage: report.stage,
    reason: String(body.reason),
    kind: report.kind,
    fileSizeBytes: body.fileSizeBytes,
    contentType: body.contentType,
    mediaId: body.mediaId,
    httpStatus: body.httpStatus,
    errorKey: report.errorKey,
    at: Date.now(),
  };

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    enqueueFailedUploadReport(queued);
    return;
  }

  try {
    const ok = await postReport(code, body);
    if (!ok) enqueueFailedUploadReport(queued);
  } catch {
    enqueueFailedUploadReport(queued);
  }
}

/** Fire-and-forget client report; queues offline and retries later. */
export function reportStudentUploadFailed(code: string, report: StudentUploadFailReport) {
  const reportId = report.reportId ?? newFailedUploadReportId();
  void sendOrQueue(code, report, reportId);
}

export async function flushQueuedFailedUploadReports() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  const queue = listQueuedFailedUploadReports();
  const delivered: string[] = [];
  for (const row of [...queue].reverse()) {
    try {
      const ok = await postReport(row.pieceCode, {
        reportId: row.reportId,
        stage: row.stage,
        kind: row.kind,
        fileSizeBytes: row.fileSizeBytes,
        contentType: row.contentType,
        mediaId: row.mediaId,
        httpStatus: row.httpStatus,
        reason: row.reason,
        errorKey: row.errorKey,
      });
      if (ok) delivered.push(row.reportId);
    } catch {
      break;
    }
  }
  if (delivered.length > 0) dequeueFailedUploadReports(delivered);
}

let flushHooksInstalled = false;

export function ensureFailedUploadReportFlush() {
  if (typeof window === "undefined" || flushHooksInstalled) return;
  flushHooksInstalled = true;
  void flushQueuedFailedUploadReports();
  window.addEventListener("online", () => {
    void flushQueuedFailedUploadReports();
  });
}