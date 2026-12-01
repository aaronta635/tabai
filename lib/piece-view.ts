import { notFound } from "next/navigation";
import { studentForPiece } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canSubmitPiece } from "@/lib/demo-piece";
import { assignmentForStudentPiece } from "@/lib/lms";
import { mediaStoragePath, sheetView, signedMediaUrl } from "@/lib/media-view";
import { parseSheetSync } from "@/lib/score-model";

export type PieceMediaPaths = {
  tutorial: string | null;
  sheet: string | null;
  clip: string | null;
};

export async function loadPieceClassroomCore(code: string) {
  const piece = await prisma.piece.findUnique({
    where: { code },
    select: {
      id: true,
      title: true,
      note: true,
      description: true,
      tips: true,
      goal: true,
      dueAt: true,
      songKey: true,
      tuning: true,
      archived: true,
      demo: true,
      teacherId: true,
      teacher: { select: { name: true } },
      sheetMedia: { select: { storagePath: true } },
      tutorialMedia: { select: { storagePath: true } },
      referenceMedia: { select: { storagePath: true } },
      clipMedia: { select: { storagePath: true } },
    },
  });
  if (!piece || piece.archived) notFound();

  const bound = await studentForPiece(piece.teacherId, { demo: piece.demo });
  const student = bound.student;
  const assigned =
    student && !bound.otherClass
      ? await assignmentForStudentPiece({
          studentId: student.id,
          teacherId: piece.teacherId,
          pieceId: piece.id,
        })
      : null;
  const member = student && !bound.otherClass ? Boolean(assigned) : false;
  const needsProfile = !student;
  const canSubmit = canSubmitPiece({
    demo: piece.demo,
    otherClass: bound.otherClass,
    needsProfile,
    member,
  });

  const tutorialPath =
    mediaStoragePath(piece.tutorialMedia) ?? mediaStoragePath(piece.referenceMedia);
  const sheetPath = mediaStoragePath(piece.sheetMedia);
  const clipPath = mediaStoragePath(piece.clipMedia);

  const mediaPaths: PieceMediaPaths = {
    tutorial: tutorialPath,
    sheet: sheetPath,
    clip: clipPath,
  };

  return {
    piece,
    bound,
    assigned,
    needsProfile,
    canSubmit,
    mediaPaths,
  };
}

export async function signPieceReferenceMedia(pieceId: string, paths: PieceMediaPaths) {
  const [tutorialUrl, sheetUrl, clipUrl, readyModel] = await Promise.all([
    signedMediaUrl(paths.tutorial),
    signedMediaUrl(paths.sheet),
    signedMediaUrl(paths.clip),
    prisma.pieceModel.findFirst({
      where: { pieceId, status: "ready" },
      orderBy: { version: "desc" },
      select: { sheetSyncJson: true },
    }),
  ]);

  const mediaSignFailed = pieceMediaSignFailed(paths, {
    tutorial: tutorialUrl,
    sheet: sheetUrl,
    clip: clipUrl,
  });

  return {
    tutorialUrl,
    sheetUrl,
    clipUrl,
    mediaSignFailed,
    sheetKind: sheetView(paths.sheet ?? ""),
    sheetSync: parseSheetSync(readyModel?.sheetSyncJson),
  };
}

export async function loadPieceClassroom(code: string) {
  const core = await loadPieceClassroomCore(code);
  const signed = await signPieceReferenceMedia(core.piece.id, core.mediaPaths);
  const { mediaPaths: _paths, ...rest } = core;
  return { ...rest, ...signed };
}

function storedMediaExpectsUrl(path: string | null) {
  return Boolean(path && path !== "pending");
}

export function pieceMediaSignFailed(
  paths: { tutorial: string | null; sheet: string | null; clip: string | null },
  urls: { tutorial: string | null; sheet: string | null; clip: string | null },
) {
  return (
    (storedMediaExpectsUrl(paths.tutorial) && !urls.tutorial) ||
    (storedMediaExpectsUrl(paths.sheet) && !urls.sheet) ||
    (storedMediaExpectsUrl(paths.clip) && !urls.clip)
  );
}