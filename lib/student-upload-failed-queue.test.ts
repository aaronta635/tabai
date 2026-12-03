import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  dequeueFailedUploadReports,
  enqueueFailedUploadReport,
  FAILED_UPLOAD_QUEUE_KEY,
  listQueuedFailedUploadReports,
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
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-1111-1111-1111-111111111111" });
  });

  it("dedupes by report id and flushes dequeue", () => {
    enqueueFailedUploadReport({
      reportId: "r1",
      pieceCode: "abcd12",
      stage: "put",
      reason: "network_aborted",
      at: Date.now(),
    });
    enqueueFailedUploadReport({
      reportId: "r1",
      pieceCode: "abcd12",
      stage: "put",
      reason: "network_aborted",
      at: Date.now(),
    });
    expect(listQueuedFailedUploadReports()).toHaveLength(1);
    dequeueFailedUploadReports(["r1"]);
    expect(listQueuedFailedUploadReports()).toHaveLength(0);
    expect(localStorage.getItem(FAILED_UPLOAD_QUEUE_KEY)).toBe("[]");
  });
});