import type { FailedUploadStage } from "@prisma/client";
import {
  isPermanentFailedUploadReject,
  parseFailedUploadReason,
  parseSubmissionKindForFail,
  reasonFromSignError,
  reasonFromUploadPutKey,
  shouldRetryFailedUploadReport,
} from "@/lib/failed-upload-reason";
import { baseContentType, type UploadPutErrorKey } from "@/lib/student-video-upload";
import {
  dequeueFailedUploadReports,
  enqueueFailedUploadReport,
  listQueuedFailedUploadReports,
  newFailedUploadReportId,
  replaceFailedUploadQueue,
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
  serviceWaitTimeout?: boolean;
  reportId?: string;
  studentId?: string | null;
  failedAt?: number;
};

let cachedStudentId: string | null | undefined;

export async function currentStudentIdForUploadReports(): Promise<string | null> {
  if (cachedStudentId !== undefined) return cachedStudentId;
  if (typeof window === "undefined") {
    cachedStudentId = null;
    return null;
  }
  try {
    const response = await fetch("/api/student/self");
    if (!response.ok) {
      cachedStudentId = null;
      return null;
    }
    const body = (await response.json()) as { id?: string };
    cachedStudentId = typeof body.id === "string" ? body.id : null;
  } catch {
    cachedStudentId = null;
  }
  return cachedStudentId;
}

function resolveReason(report: StudentUploadFailReport) {
  if (report.aborted || report.serviceWaitTimeout) return "network_aborted";
  const explicit = parseFailedUploadReason(report.reason);
  if (explicit) return explicit;
  if (report.errorKey) return reasonFromUploadPutKey(report.errorKey);
  if (report.signError || report.httpStatus) {
    return reasonFromSignError(report.signError, report.httpStatus);
  }
  return "other";
}

function buildPayload(code: string, report: StudentUploadFailReport, reportId: string, failedAt: number) {
  const kind = report.kind ? parseSubmissionKindForFail(report.kind) : null;
  return {
    reportId,
    failedAt,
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

type PostResult = { delivered: boolean; permanentReject: boolean; retry: boolean };

async function postReport(code: string, body: Record<string, unknown>): Promise<PostResult> {
  try {
    const response = await fetch(`/api/l/${code}/upload-failed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok || response.status === 201) {
      return { delivered: true, permanentReject: false, retry: false };
    }
    if (isPermanentFailedUploadReject(response.status)) {
      return { delivered: false, permanentReject: true, retry: false };
    }
    return {
      delivered: false,
      permanentReject: false,
      retry: shouldRetryFailedUploadReport(response.status),
    };
  } catch {
    return { delivered: false, permanentReject: false, retry: true };
  }
}

async function resolveStudentId(report: StudentUploadFailReport) {
  if (report.studentId) return report.studentId;
  return currentStudentIdForUploadReports();
}

async function sendOrQueue(code: string, report: StudentUploadFailReport, reportId: string) {
  const failedAt = report.failedAt ?? Date.now();
  const studentId = await resolveStudentId(report);
  const body = buildPayload(code, report, reportId, failedAt);
  const queued: QueuedFailedUploadReport = {
    reportId,
    studentId: studentId ?? null,
    pieceCode: code,
    stage: report.stage,
    reason: String(body.reason),
    kind: report.kind,
    fileSizeBytes: body.fileSizeBytes,
    contentType: body.contentType,
    mediaId: body.mediaId,
    httpStatus: body.httpStatus,
    errorKey: report.errorKey,
    at: failedAt,
  };

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    enqueueFailedUploadReport(queued);
    return;
  }

  const result = await postReport(code, body);
  if (result.delivered) return;
  if (result.permanentReject) return;
  if (result.retry) enqueueFailedUploadReport(queued);
}

/** Fire-and-forget client report; queues offline and retries later. */
export function reportStudentUploadFailed(code: string, report: StudentUploadFailReport) {
  const reportId = report.reportId ?? newFailedUploadReportId();
  const failedAt = report.failedAt ?? Date.now();
  void sendOrQueue(code, { ...report, failedAt }, reportId);
}

export async function flushQueuedFailedUploadReports() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  const studentId = await currentStudentIdForUploadReports();
  const remaining: QueuedFailedUploadReport[] = [];
  for (const row of listQueuedFailedUploadReports()) {
    if (studentId && row.studentId && row.studentId !== studentId) {
      remaining.push(row);
      continue;
    }
    if (!row.studentId && studentId) {
      continue;
    }

    const result = await postReport(row.pieceCode, {
      reportId: row.reportId,
      failedAt: row.at,
      stage: row.stage,
      kind: row.kind,
      fileSizeBytes: row.fileSizeBytes,
      contentType: row.contentType,
      mediaId: row.mediaId,
      httpStatus: row.httpStatus,
      reason: row.reason,
      errorKey: row.errorKey,
    });

    if (result.delivered || result.permanentReject) continue;
    if (result.retry) remaining.push(row);
  }
  replaceFailedUploadQueue(remaining);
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