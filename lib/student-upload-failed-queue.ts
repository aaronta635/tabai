import type { FailedUploadStage } from "@prisma/client";

export const FAILED_UPLOAD_QUEUE_KEY = "para_failed_upload_reports_v1";
export const FAILED_UPLOAD_QUEUE_MAX = 24;

export type QueuedFailedUploadReport = {
  reportId: string;
  pieceCode: string;
  stage: FailedUploadStage;
  reason: string;
  kind?: "take" | "practice" | "overdub";
  fileSizeBytes?: number;
  contentType?: string;
  mediaId?: string;
  httpStatus?: number;
  errorKey?: string;
  at: number;
};

function readQueue(): QueuedFailedUploadReport[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(FAILED_UPLOAD_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is QueuedFailedUploadReport => {
      return (
        typeof row === "object" &&
        row !== null &&
        typeof (row as QueuedFailedUploadReport).reportId === "string" &&
        typeof (row as QueuedFailedUploadReport).pieceCode === "string" &&
        typeof (row as QueuedFailedUploadReport).stage === "string" &&
        typeof (row as QueuedFailedUploadReport).reason === "string"
      );
    });
  } catch {
    return [];
  }
}

function writeQueue(rows: QueuedFailedUploadReport[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(FAILED_UPLOAD_QUEUE_KEY, JSON.stringify(rows.slice(0, FAILED_UPLOAD_QUEUE_MAX)));
}

export function enqueueFailedUploadReport(row: QueuedFailedUploadReport) {
  const queue = readQueue();
  if (queue.some((existing) => existing.reportId === row.reportId)) return;
  queue.unshift(row);
  writeQueue(queue);
}

export function dequeueFailedUploadReports(reportIds: string[]) {
  if (reportIds.length === 0) return;
  const drop = new Set(reportIds);
  writeQueue(readQueue().filter((row) => !drop.has(row.reportId)));
}

export function listQueuedFailedUploadReports() {
  return readQueue();
}

export function newFailedUploadReportId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `r_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}