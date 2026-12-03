import { prisma } from "@/lib/prisma";

export const FAILED_UPLOAD_MAX_PER_STUDENT_PER_HOUR = 40;
export const FAILED_UPLOAD_SIGN_TOO_LARGE_PER_HOUR = 12;

export function hourAgo(now = Date.now()) {
  return new Date(now - 60 * 60 * 1000);
}

export async function failedUploadCountSince(studentId: string, since: Date) {
  return prisma.failedStudentUpload.count({
    where: { studentId, createdAt: { gte: since } },
  });
}

export async function tooManyFailedUploadReports(studentId: string, now = Date.now()) {
  const count = await failedUploadCountSince(studentId, hourAgo(now));
  return count >= FAILED_UPLOAD_MAX_PER_STUDENT_PER_HOUR;
}

export async function tooManySignTooLargeReports(studentId: string, now = Date.now()) {
  const count = await prisma.failedStudentUpload.count({
    where: {
      studentId,
      stage: "sign",
      reason: "too_large",
      createdAt: { gte: hourAgo(now) },
    },
  });
  return count >= FAILED_UPLOAD_SIGN_TOO_LARGE_PER_HOUR;
}