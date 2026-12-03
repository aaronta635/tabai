import { NextRequest, NextResponse } from "next/server";
import { studentForPiece } from "@/lib/auth";
import { failedUploadMediaAllowed } from "@/lib/failed-upload-media";
import {
  clampClientFailedAt,
  parseClientReportId,
  parseFailedUploadReason,
  parseFailedUploadStage,
  parseSubmissionKindForFail,
  reasonFromUploadPutKey,
} from "@/lib/failed-upload-reason";
import { FailedUploadRateLimited, recordFailedStudentUpload } from "@/lib/failed-upload";
import { prisma } from "@/lib/prisma";
import type { UploadPutErrorKey } from "@/lib/student-video-upload";

type Body = {
  reportId?: unknown;
  stage?: unknown;
  reason?: unknown;
  kind?: unknown;
  fileSizeBytes?: unknown;
  contentType?: unknown;
  mediaId?: unknown;
  httpStatus?: unknown;
  errorKey?: unknown;
  failedAt?: unknown;
};

const PUT_KEYS = new Set<UploadPutErrorKey>(["unsupported", "tooLarge", "timeout", "token", "generic"]);

function optionalInt(value: unknown, max: number) {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.min(Math.floor(value), max);
}

function optionalString(value: unknown, max: number) {
  if (value == null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export async function POST(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  const piece = await prisma.piece.findUnique({
    where: { code },
    select: { id: true, teacherId: true, archived: true, demo: true },
  });
  if (!piece || piece.archived) {
    return NextResponse.json({ error: "piece not found" }, { status: 404 });
  }

  const bound = await studentForPiece(piece.teacherId, { demo: piece.demo });
  if (bound.otherClass) {
    return NextResponse.json({ error: "other class" }, { status: 409 });
  }
  const student = bound.student;
  if (!student) {
    return NextResponse.json({ error: "register first" }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const clientReportId = parseClientReportId(body.reportId);
  if (clientReportId === undefined) {
    return NextResponse.json({ error: "invalid report id" }, { status: 400 });
  }

  const stage = parseFailedUploadStage(body.stage);
  if (!stage) {
    return NextResponse.json({ error: "invalid stage" }, { status: 400 });
  }

  let reason = parseFailedUploadReason(body.reason);
  if (!reason) {
    const key = typeof body.errorKey === "string" ? body.errorKey : "";
    if (PUT_KEYS.has(key as UploadPutErrorKey)) {
      reason = reasonFromUploadPutKey(key as UploadPutErrorKey);
    }
  }
  if (!reason) {
    return NextResponse.json({ error: "invalid reason" }, { status: 400 });
  }

  const fileSizeBytes = optionalInt(body.fileSizeBytes, 120_000_000);
  if (fileSizeBytes === undefined) {
    return NextResponse.json({ error: "invalid size" }, { status: 400 });
  }
  const contentType = optionalString(body.contentType, 120);
  if (contentType === undefined) {
    return NextResponse.json({ error: "invalid content type" }, { status: 400 });
  }
  const mediaId = optionalString(body.mediaId, 40);
  if (mediaId === undefined) {
    return NextResponse.json({ error: "invalid media" }, { status: 400 });
  }
  const httpStatus = optionalInt(body.httpStatus, 599);
  if (httpStatus === undefined) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }

  const kindRaw = body.kind == null ? null : parseSubmissionKindForFail(body.kind);
  if (body.kind != null && !kindRaw) {
    return NextResponse.json({ error: "invalid kind" }, { status: 400 });
  }

  const mediaOk = await failedUploadMediaAllowed(mediaId, {
    studentId: student.id,
    teacherId: piece.teacherId,
    pieceId: piece.id,
  });
  if (!mediaOk) {
    return NextResponse.json({ error: "invalid media" }, { status: 400 });
  }

  const userAgent = request.headers.get("user-agent");
  try {
    const clientFailedAt = clampClientFailedAt(body.failedAt);
    const row = await recordFailedStudentUpload({
      pieceCode: code,
      teacherId: piece.teacherId,
      studentId: student.id,
      reason,
      stage,
      kind: kindRaw,
      fileSizeBytes,
      contentType,
      mediaId,
      httpStatus,
      userAgent,
      clientReportId,
      clientFailedAt,
    });
    return NextResponse.json({ id: row.id }, { status: 201 });
  } catch (error) {
    if (error instanceof FailedUploadRateLimited) {
      return NextResponse.json({ error: "slow down" }, { status: 429, headers: { "Retry-After": "60" } });
    }
    throw error;
  }
}