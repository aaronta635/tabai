import type { FailedUploadReason, FailedUploadStage, SubmissionKind } from "@prisma/client";
import { deviceFamilyFromUserAgent } from "@/lib/failed-upload-device";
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

export function failedUploadAlertPayload(row: {
  id: string;
  createdAt: Date;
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
    at: row.createdAt.toISOString(),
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

async function postFailedUploadWebhook(payload: FailedUploadAlertPayload) {
  const url = process.env.FAILED_UPLOAD_WEBHOOK_URL?.trim();
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Webhook failures must not block the student response path.
  }
}

export function logFailedUploadAlert(payload: FailedUploadAlertPayload) {
  console.error(JSON.stringify(payload));
}

export async function emitFailedUploadAlert(payload: FailedUploadAlertPayload) {
  logFailedUploadAlert(payload);
  await postFailedUploadWebhook(payload);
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
  detail?: string | null;
}) {
  const classId =
    input.classId !== undefined
      ? input.classId
      : input.studentId
        ? await latestClassIdForStudent(input.studentId)
        : null;
  const deviceFamily = deviceFamilyFromUserAgent(input.userAgent);
  const detail = input.detail?.trim().slice(0, 200) || null;

  const row = await prisma.failedStudentUpload.create({
    data: {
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
      detail,
    },
  });

  const payload = failedUploadAlertPayload(row);
  await emitFailedUploadAlert(payload);
  return row;
}