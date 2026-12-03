import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/student-upload-failed-queue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/student-upload-failed-queue")>();
  return {
    ...actual,
    dequeueFailedUploadReports: vi.fn(),
    listQueuedFailedUploadReports: vi.fn(() => [
      {
        reportId: "r-offline-1",
        pieceCode: "abcd12",
        stage: "put",
        reason: "network_aborted",
        at: Date.now(),
      },
    ]),
  };
});

import { dequeueFailedUploadReports, listQueuedFailedUploadReports } from "@/lib/student-upload-failed-queue";
import { flushQueuedFailedUploadReports } from "@/lib/student-upload-failed-report";

describe("flushQueuedFailedUploadReports", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "x" }), { status: 201 })));
    vi.stubGlobal("navigator", { onLine: true });
  });

  it("posts queued reports and dequeues on success", async () => {
    await flushQueuedFailedUploadReports();
    expect(fetch).toHaveBeenCalledWith(
      "/api/l/abcd12/upload-failed",
      expect.objectContaining({ method: "POST" }),
    );
    expect(dequeueFailedUploadReports).toHaveBeenCalledWith(["r-offline-1"]);
    expect(listQueuedFailedUploadReports).toHaveBeenCalled();
  });
});