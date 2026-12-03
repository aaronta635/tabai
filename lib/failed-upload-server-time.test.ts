import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  failedStudentUpload: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  classMembership: { findFirst: vi.fn(async () => null) },
}));

const retention = vi.hoisted(() => ({
  purgeOldFailedUploads: vi.fn(async () => 0),
}));

const limits = vi.hoisted(() => ({
  tooManyFailedUploadReports: vi.fn(async () => true),
}));

vi.mock("next/server", () => ({
  after: (work: () => void | Promise<void>) => {
    void work();
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/failed-upload-retention", () => retention);
vi.mock("@/lib/failed-upload-limits", () => limits);

import { recordFailedStudentUpload } from "@/lib/failed-upload";

describe("failed upload server time", () => {
  beforeEach(() => {
    prismaMock.failedStudentUpload.findUnique.mockReset();
    prismaMock.failedStudentUpload.create.mockReset();
    limits.tooManyFailedUploadReports.mockReset();
    limits.tooManyFailedUploadReports.mockResolvedValue(true);
  });

  it("applies the hourly rate cap using server insert time, not clientFailedAt", async () => {
    await expect(
      recordFailedStudentUpload({
        pieceCode: "abcd12",
        teacherId: "tea_1",
        studentId: "stu_1",
        reason: "other",
        stage: "sign",
        clientFailedAt: new Date("2020-01-01T00:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ failedUploadRateLimited: true });
    expect(limits.tooManyFailedUploadReports).toHaveBeenCalledWith("stu_1");
    expect(prismaMock.failedStudentUpload.create).not.toHaveBeenCalled();
  });

  it("stores clientFailedAt without overriding createdAt", async () => {
    limits.tooManyFailedUploadReports.mockResolvedValueOnce(false);
    const clientFailedAt = new Date("2020-01-01T00:00:00.000Z");
    prismaMock.failedStudentUpload.create.mockResolvedValueOnce({
      id: "fail_1",
      createdAt: new Date("2026-12-03T12:00:00.000Z"),
      clientFailedAt,
      studentId: "stu_1",
      teacherId: "tea_1",
      classId: null,
      pieceCode: "abcd12",
      reason: "other",
      stage: "sign",
      kind: null,
      fileSizeBytes: null,
      contentType: null,
      deviceFamily: null,
      mediaId: null,
      httpStatus: null,
    });
    await recordFailedStudentUpload({
      pieceCode: "abcd12",
      teacherId: "tea_1",
      studentId: "stu_1",
      reason: "other",
      stage: "sign",
      clientFailedAt,
    });
    expect(prismaMock.failedStudentUpload.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clientFailedAt,
      }),
    });
    expect(prismaMock.failedStudentUpload.create.mock.calls[0]![0].data).not.toHaveProperty("createdAt");
  });
});