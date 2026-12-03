import { beforeEach, describe, expect, it, vi } from "vitest";

const queue = vi.hoisted(() => ({
  rows: [] as Array<{
    reportId: string;
    studentId: string | null;
    pieceCode: string;
    stage: "put";
    reason: string;
    at: number;
  }>,
  listQueuedFailedUploadReports: vi.fn(() => queue.rows),
  replaceFailedUploadQueue: vi.fn((rows: typeof queue.rows) => {
    queue.rows = rows;
  }),
}));

vi.mock("@/lib/student-upload-failed-queue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/student-upload-failed-queue")>();
  return {
    ...actual,
    listQueuedFailedUploadReports: queue.listQueuedFailedUploadReports,
    replaceFailedUploadQueue: queue.replaceFailedUploadQueue,
  };
});

import {
  flushQueuedFailedUploadReports,
  lookupStudentSelfForUploadReports,
  resetCachedStudentIdForUploadReports,
} from "@/lib/student-upload-failed-report";

describe("flushQueuedFailedUploadReports", () => {
  beforeEach(() => {
    resetCachedStudentIdForUploadReports();
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { onLine: true });
    queue.rows = [
      {
        reportId: "r-untagged",
        studentId: null,
        pieceCode: "abcd12",
        stage: "put",
        reason: "network_aborted",
        at: Date.now(),
      },
      {
        reportId: "r-own",
        studentId: "stu_1",
        pieceCode: "abcd12",
        stage: "put",
        reason: "network_aborted",
        at: Date.now(),
      },
      {
        reportId: "r-other",
        studentId: "stu_2",
        pieceCode: "abcd12",
        stage: "put",
        reason: "network_aborted",
        at: Date.now(),
      },
    ];
    queue.replaceFailedUploadQueue.mockClear();
  });

  it("sends untagged and matching rows after reload, keeps another student's rows", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "stu_1" }), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ok" }), { status: 201 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ok" }), { status: 201 })),
    );
    await flushQueuedFailedUploadReports();
    expect(queue.replaceFailedUploadQueue).toHaveBeenCalled();
    const remaining = queue.replaceFailedUploadQueue.mock.calls[0]![0] as { reportId: string }[];
    expect(remaining.map((row) => row.reportId)).toEqual(["r-other"]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("leaves the queue untouched when the student lookup fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("offline")));
    await flushQueuedFailedUploadReports();
    expect(queue.replaceFailedUploadQueue).not.toHaveBeenCalled();
    expect(queue.rows).toHaveLength(3);
  });

  it("retries a failed lookup on the next flush instead of treating every row as eligible", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "stu_1" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ok" }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "ok" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await flushQueuedFailedUploadReports();
    expect(queue.replaceFailedUploadQueue).not.toHaveBeenCalled();
    await flushQueuedFailedUploadReports();
    const remaining = queue.replaceFailedUploadQueue.mock.calls[0]![0] as { reportId: string }[];
    expect(remaining.map((row) => row.reportId)).toEqual(["r-other"]);
  });
});

describe("lookupStudentSelfForUploadReports", () => {
  beforeEach(() => {
    resetCachedStudentIdForUploadReports();
    vi.stubGlobal("window", {});
  });

  it("does not cache a failed lookup", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await lookupStudentSelfForUploadReports()).toEqual({ ok: false, reason: "failed" });
    expect(await lookupStudentSelfForUploadReports()).toEqual({ ok: false, reason: "failed" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});