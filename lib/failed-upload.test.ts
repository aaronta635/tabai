import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  failedStudentUpload: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  classMembership: { findFirst: vi.fn(async () => null) },
}));

const retention = vi.hoisted(() => ({
  purgeOldFailedUploads: vi.fn(),
}));

const limits = vi.hoisted(() => ({
  tooManyFailedUploadReports: vi.fn(async () => false),
}));

vi.mock("next/server", () => ({
  after: (work: () => void | Promise<void>) => {
    void work();
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/failed-upload-retention", () => retention);
vi.mock("@/lib/failed-upload-limits", () => limits);

import { postFailedUploadWebhook, recordFailedStudentUpload } from "@/lib/failed-upload";

describe("failed upload alerts", () => {
  beforeEach(() => {
    prismaMock.failedStudentUpload.findUnique.mockReset();
    prismaMock.failedStudentUpload.create.mockReset();
    retention.purgeOldFailedUploads.mockReset();
    retention.purgeOldFailedUploads.mockResolvedValue(0);
    prismaMock.failedStudentUpload.create.mockResolvedValue({
      id: "fail_1",
      createdAt: new Date("2026-12-03T12:00:00.000Z"),
      studentId: "stu_1",
      teacherId: "tea_1",
      classId: null,
      pieceCode: "abcd12",
      reason: "network_aborted",
      stage: "put",
      kind: "take",
      fileSizeBytes: 4_000_000,
      contentType: "video/mp4",
      deviceFamily: "ios",
      mediaId: "med_1",
      httpStatus: 0,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    delete process.env.FAILED_UPLOAD_WEBHOOK_URL;
  });

  it("still inserts when purge fails", async () => {
    retention.purgeOldFailedUploads.mockRejectedValueOnce(new Error("db down"));
    await recordFailedStudentUpload({
      pieceCode: "abcd12",
      teacherId: "tea_1",
      studentId: "stu_1",
      reason: "other",
      stage: "sign",
    });
    expect(prismaMock.failedStudentUpload.create).toHaveBeenCalled();
  });

  it("awaits webhook delivery inside after()", async () => {
    process.env.FAILED_UPLOAD_WEBHOOK_URL = "https://example.com/hook";
    await recordFailedStudentUpload({
      pieceCode: "abcd12",
      teacherId: "tea_1",
      studentId: "stu_1",
      reason: "other",
      stage: "sign",
    });
    expect(fetch).toHaveBeenCalled();
  });
});