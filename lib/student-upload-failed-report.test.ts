import { beforeEach, describe, expect, it, vi } from "vitest";

const queue = vi.hoisted(() => ({
  listQueuedFailedUploadReports: vi.fn(() => [
    {
      reportId: "r-offline-1",
      studentId: "stu_1",
      pieceCode: "abcd12",
      stage: "put" as const,
      reason: "network_aborted",
      at: Date.now(),
    },
    {
      reportId: "r-other-student",
      studentId: "stu_2",
      pieceCode: "abcd12",
      stage: "put" as const,
      reason: "network_aborted",
      at: Date.now(),
    },
  ]),
  replaceFailedUploadQueue: vi.fn(),
}));

vi.mock("@/lib/student-upload-failed-queue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/student-upload-failed-queue")>();
  return {
    ...actual,
    listQueuedFailedUploadReports: queue.listQueuedFailedUploadReports,
    replaceFailedUploadQueue: queue.replaceFailedUploadQueue,
  };
});

import { flushQueuedFailedUploadReports, currentStudentIdForUploadReports } from "@/lib/student-upload-failed-report";

describe("flushQueuedFailedUploadReports", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { onLine: true });
    queue.replaceFailedUploadQueue.mockReset();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "stu_1" }), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ok" }), { status: 201 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ error: "bad" }), { status: 400 })),
    );
  });

  it("flushes only the signed-in student's rows and drops permanent rejects", async () => {
    await flushQueuedFailedUploadReports();
    expect(await currentStudentIdForUploadReports()).toBe("stu_1");
    expect(queue.replaceFailedUploadQueue).toHaveBeenCalled();
    const remaining = queue.replaceFailedUploadQueue.mock.calls[0]?.[0] as { reportId: string }[];
    expect(remaining.some((row) => row.reportId === "r-other-student")).toBe(true);
    expect(remaining.some((row) => row.reportId === "r-offline-1")).toBe(false);
  });
});