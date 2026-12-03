import { prisma } from "@/lib/prisma";
import { isOwnTakeMedia } from "@/lib/take-media";

export async function failedUploadMediaAllowed(
  mediaId: string | null | undefined,
  input: { studentId: string; teacherId: string; pieceId: string },
) {
  if (!mediaId) return true;
  const media = await prisma.media.findUnique({
    where: { id: mediaId },
    select: { storagePath: true },
  });
  if (!media || media.storagePath === "pending") return false;
  return isOwnTakeMedia(media.storagePath, {
    teacherId: input.teacherId,
    pieceId: input.pieceId,
    studentId: input.studentId,
  });
}