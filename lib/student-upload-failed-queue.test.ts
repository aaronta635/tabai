import { beforeEach, describe, expect, it, vi } from "vitest";
import { FAILED_UPLOAD_CLIENT_MAX_AGE_MS } from "@/lib/failed-upload-reason";
import {
  enqueueFailedUploadReport,
  FAILED_UPLOAD_QUEUE_KEY,
  listQueuedFailedUploadReports,
  pruneFailedUploadQueue,
} from "@/lib/student-upload-failed-queue";

describe("failed upload offline queue", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
  });

  it("dedupes by report id", () => {
    const now = Date.now();
    enqueueFailedUploadReport({
      reportId: "r1",
      studentId: "stu_1",
      pieceCode: "abcd12",
      stage: "put",
      reason: "network_aborted",
      at: now,
    });
    enqueueFailedUploadReport({
      reportId: "r1",
      studentId: "stu_1",
      pieceCode: "abcd12",
      stage: "put",
      reason: "network_aborted",
      at: now,
    });
    expect(listQueuedFailedUploadReports()).toHaveLength(1);
  });

  it("drops entries older than seven days", () => {
    const now = Date.now();
    const stale = now - FAILED_UPLOAD_CLIENT_MAX_AGE_MS - 60_000;
    enqueueFailedUploadReport({
      reportId: "old",
      studentId: "stu_1",
      pieceCode: "abcd12",
      stage: "put",
      reason: "network_aborted",
      at: stale,
    });
    expect(listQueuedFailedUploadReports()).toHaveLength(0);
    expect(pruneFailedUploadQueue(JSON.parse(localStorage.getItem(FAILED_UPLOAD_QUEUE_KEY) ?? "[]"))).toHaveLength(0);
  });
});