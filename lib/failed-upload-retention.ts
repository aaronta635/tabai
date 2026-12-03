import { prisma } from "@/lib/prisma";

export const FAILED_UPLOAD_RETENTION_DAYS = 30;

export function failedUploadRetentionCutoff(now = Date.now()) {
  return new Date(now - FAILED_UPLOAD_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

export async function purgeOldFailedUploads(now = Date.now()) {
  const cutoff = failedUploadRetentionCutoff(now);
  const result = await prisma.failedStudentUpload.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return result.count;
}