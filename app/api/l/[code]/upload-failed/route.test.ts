import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  studentForPiece: vi.fn(),
}));

const failed = vi.hoisted(() => ({
  recordFailedStudentUpload: vi.fn(),
}));

const guard = vi.hoisted(() => ({
  allowFailedUploadReport: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  studentForPiece: auth.studentForPiece,
}));

vi.mock("@/lib/failed-upload", () => ({
  recordFailedStudentUpload: failed.recordFailedStudentUpload,
}));

vi.mock("@/lib/failed-upload-guard", () => ({
  allowFailedUploadReport: guard.allowFailedUploadReport,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    piece: {
      findUnique: vi.fn(async () => ({
        id: "piece_1",
        teacherId: "tea_1",
        archived: false,
      })),
    },
  },
}));

import { POST } from "@/app/api/l/[code]/upload-failed/route";

describe("POST /api/l/[code]/upload-failed", () => {
  beforeEach(() => {
    auth.studentForPiece.mockReset();
    failed.recordFailedStudentUpload.mockReset();
    guard.allowFailedUploadReport.mockReset();
    guard.allowFailedUploadReport.mockReturnValue(true);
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
    expect(failed.recordFailedStudentUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        pieceCode: "abcd12",
        studentId: "stu_1",
        teacherId: "tea_1",
        reason: "network_aborted",
        stage: "put",
        fileSizeBytes: 2_000_000,
        contentType: "video/mp4",
        userAgent: expect.stringContaining("iPhone"),
      }),
    );
    const arg = failed.recordFailedStudentUpload.mock.calls[0]?.[0];
    expect(arg).not.toHaveProperty("filename");
    expect(arg).not.toHaveProperty("video");
  });

  it("rate limits noisy clients", async () => {
    guard.allowFailedUploadReport.mockReturnValueOnce(false);
    const response = await POST(
      new NextRequest("https://app.paramuzic.com/api/l/abcd12/upload-failed", {
        method: "POST",
        body: JSON.stringify({ stage: "sign", reason: "other" }),
      }),
      { params: Promise.resolve({ code: "abcd12" }) },
    );
    expect(response.status).toBe(429);
    expect(failed.recordFailedStudentUpload).not.toHaveBeenCalled();
  });
});