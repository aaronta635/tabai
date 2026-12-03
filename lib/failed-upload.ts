import type { FailedUploadReason, FailedUploadStage, SubmissionKind } from "@prisma/client";
import { after } from "next/server";
import { deviceFamilyFromUserAgent } from "@/lib/failed-upload-device";
import { tooManyFailedUploadReports } from "@/lib/failed-upload-limits";
import { purgeOldFailedUploads } from "@/lib/failed-upload-retention";
import { prisma } from "@/lib/prisma";

export type FailedUploadAlertPayload = {
  event: "upload_failed";
  id: string;
  at: string;
  studentId: string | null;
  teacherId: string | null;
  classId: string | null;
  pieceCode: string;
  reason: FailedUploadReason;
  stage: FailedUploadStage;
  kind: SubmissionKind | null;
  fileSizeBytes: number | null;
  contentType: string | null;
  deviceFamily: string | null;
  mediaId: string | null;
  httpStatus: number | null;
};

export class FailedUploadRateLimited extends Error {
  readonly failedUploadRateLimited = true as const;
}

export function failedUploadAlertPayload(row: {
  id: string;
  createdAt: Date;
  clientFailedAt?: Date | null;
  studentId: string | null;
  teacherId: string | null;
  classId: string | null;
  pieceCode: string;
  reason: FailedUploadReason;
  stage: FailedUploadStage;
  kind: SubmissionKind | null;
  fileSizeBytes: number | null;
  contentType: string | null;
  deviceFamily: string | null;
  mediaId: string | null;
  httpStatus: number | null;
}): FailedUploadAlertPayload {
  return {
    event: "upload_failed",
    id: row.id,
    at: (row.clientFailedAt ?? row.createdAt).toISOString(),
    studentId: row.studentId,
    teacherId: row.teacherId,
    classId: row.classId,
    pieceCode: row.pieceCode,
    reason: row.reason,
    stage: row.stage,
    kind: row.kind,
    fileSizeBytes: row.fileSizeBytes,
    contentType: row.contentType,
    deviceFamily: row.deviceFamily,
    mediaId: row.mediaId,
    httpStatus: row.httpStatus,
  };
}

export function alertPayloadHasNoPii(payload: FailedUploadAlertPayload) {
  const json = JSON.stringify(payload);
  return (
    !/"body"/i.test(json) &&
    !/base64/i.test(json) &&
    !/@[\w.-]+\.\w+/.test(json) &&
    !/"name"/i.test(json) &&
    !payload.pieceCode.includes("@")
  );
}

export async function postFailedUploadWebhook(payload: FailedUploadAlertPayload) {
  const url = process.env.FAILED_UPLOAD_WEBHOOK_URL?.trim();
  if (!url) return;
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3_000),
  });
}

export function logFailedUploadAlert(payload: FailedUploadAlertPayload) {
  console.error(JSON.stringify(payload));
}

export function emitFailedUploadAlert(payload: FailedUploadAlertPayload) {
  logFailedUploadAlert(payload);
}

export async function latestClassIdForStudent(studentId: string) {
  const row = await prisma.classMembership.findFirst({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: { classId: true },
  });
  return row?.classId ?? null;
}

export async function recordFailedStudentUpload(input: {
  pieceCode: string;
  teacherId: string | null;
  studentId: string | null;
  classId?: string | null;
  reason: FailedUploadReason;
  stage: FailedUploadStage;
  kind?: SubmissionKind | null;
  fileSizeBytes?: number | null;
  contentType?: string | null;
  userAgent?: string | null;
  mediaId?: string | null;
  httpStatus?: number | null;
  storageCode?: string | null;
  clientReportId?: string | null;
  clientFailedAt?: Date | null;
}) {
  try {
    await purgeOldFailedUploads();
  } catch {
    // Purge must not block recording a new failure.
  }

  const clientReportId = input.clientReportId?.trim() || null;
  if (clientReportId) {
    const existing = await prisma.failedStudentUpload.findUnique({
      where: { clientReportId },
    });
    if (existing) return existing;
  }

  if (input.studentId && (await tooManyFailedUploadReports(input.studentId))) {
    throw new FailedUploadRateLimited();
  }

  const classId =
    input.classId !== undefined
      ? input.classId
      : input.studentId
        ? await latestClassIdForStudent(input.studentId)
        : null;
  const deviceFamily = deviceFamilyFromUserAgent(input.userAgent);
  const storageCode = input.storageCode?.trim().slice(0, 40) || null;

  try {
    const row = await prisma.failedStudentUpload.create({
      data: {
        clientFailedAt: input.clientFailedAt ?? null,
        pieceCode: input.pieceCode,
        teacherId: input.teacherId,
        studentId: input.studentId,
        classId,
        reason: input.reason,
        stage: input.stage,
        kind: input.kind ?? null,
        fileSizeBytes: input.fileSizeBytes ?? null,
        contentType: input.contentType?.slice(0, 120) || null,
        deviceFamily,
        mediaId: input.mediaId ?? null,
        httpStatus: input.httpStatus ?? null,
        storageCode,
        clientReportId,
      },
    });
    const payload = failedUploadAlertPayload(row);
    emitFailedUploadAlert(payload);
    after(async () => {
      try {
        await postFailedUploadWebhook(payload);
      } catch {
        // Webhook failures must not affect the student response.
      }
    });
    return row;
  } catch (error) {
    if (clientReportId && error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const existing = await prisma.failedStudentUpload.findUnique({ where: { clientReportId } });
      if (existing) return existing;
    }
    throw error;
  }
}

export async function deleteFailedUploadsForStudent(studentId: string) {
  await prisma.failedStudentUpload.deleteMany({ where: { studentId } });
}

export async function deleteFailedUploadsForTeacher(teacherId: string) {
  await prisma.failedStudentUpload.deleteMany({ where: { teacherId } });
}