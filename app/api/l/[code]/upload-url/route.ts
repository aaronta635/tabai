import { NextRequest, NextResponse } from "next/server";
import { MAX_VIDEO_BYTES } from "@/lib/constants";
import { studentForPiece } from "@/lib/auth";
import { shouldAttachTeacher } from "@/lib/demo-piece";
import { recordFailedStudentUpload } from "@/lib/failed-upload";
import { tooManySignTooLargeReports } from "@/lib/failed-upload-limits";
import { prisma } from "@/lib/prisma";
import { baseContentType, isSupportedStudentVideoMime } from "@/lib/student-video-upload";
import { createSignedUpload } from "@/lib/storage";
import { studentTakeFolder } from "@/lib/take-media";

export async function POST(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  const piece = await prisma.piece.findUnique({ where: { code } });
  if (!piece || piece.archived) {
    return NextResponse.json({ error: "piece not found" }, { status: 404 });
  }

  const bound = await studentForPiece(piece.teacherId, { demo: piece.demo });
  if (bound.otherClass) {
    return NextResponse.json({ error: "other class" }, { status: 409 });
  }
  let student = bound.student;
  if (!student) {
    return NextResponse.json({ error: "register first" }, { status: 401 });
  }
  if (shouldAttachTeacher(piece.demo, student.teacherId)) {
    student = await prisma.student.update({
      where: { id: student.id },
      data: { teacherId: piece.teacherId, stage: "in_class" },
    });
  }

  const body = (await request.json()) as { size?: number; contentType?: string; filename?: string };
  const requested =
    typeof body.contentType === "string" ? baseContentType(body.contentType) : "";

  if (!body.size || body.size > MAX_VIDEO_BYTES) {
    if (!(await tooManySignTooLargeReports(student.id))) {
      await recordFailedStudentUpload({
        pieceCode: code,
        teacherId: piece.teacherId,
        studentId: student.id,
        reason: "too_large",
        stage: "sign",
        fileSizeBytes: body.size ?? null,
        contentType: requested || null,
        userAgent: request.headers.get("user-agent"),
        httpStatus: 400,
        storageCode: "sign_too_large",
      }).catch(() => undefined);
    }
    return NextResponse.json({ error: "file too large" }, { status: 400 });
  }

  if (requested && !requested.startsWith("video/")) {
    await recordFailedStudentUpload({
      pieceCode: code,
      teacherId: piece.teacherId,
      studentId: student.id,
      reason: "unsupported_type",
      stage: "sign",
      fileSizeBytes: body.size,
      contentType: requested,
      userAgent: request.headers.get("user-agent"),
      httpStatus: 400,
      storageCode: "sign_non_video",
    }).catch(() => undefined);
  }

  const contentType =
    requested.startsWith("video/") && isSupportedStudentVideoMime(requested) ? requested : "video/mp4";

  const media = await prisma.media.create({
    data: {
      kind: "video",
      storagePath: "pending",
      sizeBytes: body.size,
    },
  });

  const path = `${studentTakeFolder({ teacherId: piece.teacherId, pieceId: piece.id, studentId: student.id })}${media.id}`;
  try {
    const signed = await createSignedUpload(path);
    await prisma.media.update({
      where: { id: media.id },
      data: { storagePath: signed.path },
    });

    return NextResponse.json({
      mediaId: media.id,
      path: signed.path,
      signedUrl: signed.signedUrl,
      token: signed.token,
      contentType,
    });
  } catch (error) {
    await prisma.media.delete({ where: { id: media.id } }).catch(() => undefined);
    const message = error instanceof Error ? error.message : "Could not create upload URL";
    await recordFailedStudentUpload({
      pieceCode: code,
      teacherId: piece.teacherId,
      studentId: student.id,
      reason: "storage_error",
      stage: "sign",
      fileSizeBytes: body.size,
      contentType: typeof body.contentType === "string" ? baseContentType(body.contentType) : null,
      userAgent: request.headers.get("user-agent"),
      mediaId: media.id,
      httpStatus: 500,
      storageCode: "sign_storage",
    }).catch(() => undefined);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
