import { beforeEach, describe, expect, it, vi } from "vitest";

const failed = vi.hoisted(() => ({
  deleteMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { failedStudentUpload: failed },
}));

import { FAILED_UPLOAD_RETENTION_DAYS, purgeOldFailedUploads } from "@/lib/failed-upload-retention";

describe("purgeOldFailedUploads", () => {
  beforeEach(() => {
    failed.deleteMany.mockReset();
    failed.deleteMany.mockResolvedValue({ count: 3 });
  });

  it("deletes rows older than the retention window", async () => {
    const now = Date.parse("2026-12-03T12:00:00.000Z");
    const deleted = await purgeOldFailedUploads(now);
    expect(deleted).toBe(3);
    const cutoff = failed.deleteMany.mock.calls[0]?.[0].where.createdAt.lt as Date;
    const days = (now - cutoff.getTime()) / (24 * 60 * 60 * 1000);
    expect(days).toBeCloseTo(FAILED_UPLOAD_RETENTION_DAYS, 5);
  });
});