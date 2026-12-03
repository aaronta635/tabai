import type { FailedUploadStage } from "@prisma/client";
import { FAILED_UPLOAD_CLIENT_MAX_AGE_MS } from "@/lib/failed-upload-reason";

export const FAILED_UPLOAD_QUEUE_KEY = "para_failed_upload_reports_v2";
export const FAILED_UPLOAD_QUEUE_MAX = 24;

export type QueuedFailedUploadReport = {
  reportId: string;
  studentId: string | null;
  pieceCode: string;
  stage: FailedUploadStage;
  reason: string;
  kind?: "take" | "practice" | "overdub";
  fileSizeBytes?: number;
  contentType?: string;
  mediaId?: string;
  httpStatus?: number;
  errorKey?: string;
  /** Original failure time (ms since epoch). */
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
        typeof (row as QueuedFailedUploadReport).reason === "string" &&
        typeof (row as QueuedFailedUploadReport).at === "number"
      );
    });
  } catch {
    return [];
  }
}

// fix typo in filter - use QueuedFailedUploadReport only

function writeQueue(rows: QueuedFailedUploadReport[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(FAILED_UPLOAD_QUEUE_KEY, JSON.stringify(rows.slice(0, FAILED_UPLOAD_QUEUE_MAX)));
}

export function pruneFailedUploadQueue(rows: QueuedFailedUploadReport[], now = Date.now()) {
  const floor = now - FAILED_UPLOAD_CLIENT_MAX_AGE_MS;
  return rows.filter((row) => row.at >= floor);
}

function normalizeQueue(rows: QueuedFailedUploadReport[]) {
  return pruneFailedUploadQueue(rows).slice(0, FAILED_UPLOAD_QUEUE_MAX);
}

export function enqueueFailedUploadReport(row: QueuedFailedUploadReport) {
  const queue = normalizeQueue(readQueue());
  if (queue.some((existing) => existing.reportId === row.reportId)) return;
  queue.unshift(row);
  writeQueue(queue);
}

export function dequeueFailedUploadReports(reportIds: string[]) {
  if (reportIds.length === 0) return;
  const drop = new Set(reportIds);
  writeQueue(normalizeQueue(readQueue().filter((row) => !drop.has(row.reportId))));
}

export function replaceFailedUploadQueue(rows: QueuedFailedUploadReport[]) {
  writeQueue(normalizeQueue(rows));
}

export function listQueuedFailedUploadReports() {
  return normalizeQueue(readQueue());
}

export function newFailedUploadReportId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `r_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}