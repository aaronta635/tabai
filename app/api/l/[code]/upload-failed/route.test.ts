import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  studentForPiece: vi.fn(),
}));

const failed = vi.hoisted(() => ({
  recordFailedStudentUpload: vi.fn(),
}));

const rateLimit = vi.hoisted(() => {
  class FailedUploadRateLimited extends Error {
    readonly failedUploadRateLimited = true as const;
  }
  return { FailedUploadRateLimited };
});

vi.mock("@/lib/auth", () => ({
  studentForPiece: auth.studentForPiece,
}));

vi.mock("@/lib/failed-upload", () => ({
  recordFailedStudentUpload: failed.recordFailedStudentUpload,
  FailedUploadRateLimited: rateLimit.FailedUploadRateLimited,
}));

vi.mock("@/lib/failed-upload-media", () => ({
  failedUploadMediaAllowed: vi.fn(async () => true),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    piece: {
      findUnique: vi.fn(async () => ({
        id: "piece_1",
        teacherId: "tea_1",
        archived: false,
        demo: true,
      })),
    },
  },
}));

import { POST } from "@/app/api/l/[code]/upload-failed/route";

describe("POST /api/l/[code]/upload-failed", () => {
  beforeEach(() => {
    auth.studentForPiece.mockReset();
    failed.recordFailedStudentUpload.mockReset();
    failed.recordFailedStudentUpload.mockResolvedValue({ id: "fail_1" });
    auth.studentForPiece.mockResolvedValue({
      student: { id: "stu_1" },
      otherClass: false,
    });
  });

  it("rejects unauthenticated students", async () => {
    auth.studentForPiece.mockResolvedValueOnce({ student: null, otherClass: false });
    const response = await POST(
      new NextRequest("https://app.paramuzic.com/api/l/abcd12/upload-failed", {
        method: "POST",
        body: JSON.stringify({ stage: "put", reason: "other" }),
      }),
      { params: Promise.resolve({ code: "abcd12" }) },
    );
    expect(response.status).toBe(401);
  });

  it("records a failure without echoing video data", async () => {
    const response = await POST(
      new NextRequest("https://app.paramuzic.com/api/l/abcd12/upload-failed", {
        method: "POST",
        headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" },
        body: JSON.stringify({
          reportId: "client-report-1",
          stage: "put",
          reason: "network_aborted",
          kind: "take",
          fileSizeBytes: 2_000_000,
          contentType: "video/mp4",
        }),
      }),
      { params: Promise.resolve({ code: "abcd12" }) },
    );
    expect(response.status).toBe(201);
    expect(auth.studentForPiece).toHaveBeenCalledWith("tea_1", { demo: true });
    expect(failed.recordFailedStudentUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        pieceCode: "abcd12",
        studentId: "stu_1",
        teacherId: "tea_1",
        reason: "network_aborted",
        stage: "put",
        clientReportId: "client-report-1",
      }),
    );
  });

  it("passes client failure time separately from server createdAt", async () => {
    const failedAt = Date.now() - 60_000;
    await POST(
      new NextRequest("https://app.paramuzic.com/api/l/abcd12/upload-failed", {
        method: "POST",
        body: JSON.stringify({ stage: "put", reason: "other", failedAt }),
      }),
      { params: Promise.resolve({ code: "abcd12" }) },
    );
    expect(failed.recordFailedStudentUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        clientFailedAt: expect.any(Date),
      }),
    );
    const passed = failed.recordFailedStudentUpload.mock.calls.at(-1)![0] as {
      clientFailedAt?: Date;
    };
    expect(passed.clientFailedAt?.getTime()).toBe(failedAt);
  });

  it("rate limits noisy clients", async () => {
    failed.recordFailedStudentUpload.mockRejectedValueOnce(new rateLimit.FailedUploadRateLimited());
    const response = await POST(
      new NextRequest("https://app.paramuzic.com/api/l/abcd12/upload-failed", {
        method: "POST",
        body: JSON.stringify({ stage: "sign", reason: "other", reportId: "client-report-2" }),
      }),
      { params: Promise.resolve({ code: "abcd12" }) },
    );
    expect(response.status).toBe(429);
  });
});