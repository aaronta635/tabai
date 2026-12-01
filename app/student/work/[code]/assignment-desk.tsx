import { getLocale, getMessages } from "@/lib/i18n";
import { signPieceReferenceMedia, type PieceMediaPaths } from "@/lib/piece-view";
import { MediaLoadRetry } from "@/components/student/media-load-retry";
import { PieceMedia } from "@/components/student/piece-media";
import { StudentUpload } from "@/components/student/upload-form";

export async function StudentPieceAssignmentDesk({
  code,
  pieceId,
  mediaPaths,
  canSubmit,
  needsProfile,
  desk,
}: {
  code: string;
  pieceId: string;
  mediaPaths: PieceMediaPaths;
  canSubmit: boolean;
  needsProfile: boolean;
  desk: {
    pieceTitle: string;
    teacherName: string;
    brief: string | null;
    tips: string | null;
    meta: string | null;
  };
}) {
  const locale = await getLocale();
  const t = await getMessages(locale);
  const media = await signPieceReferenceMedia(pieceId, mediaPaths);
  const showReference =
    media.tutorialUrl || media.clipUrl || media.sheetUrl || media.mediaSignFailed;

  return (
    <div className="student-assignment-desk">
      {showReference ? (
        <div className="student-material student-reference space-y-3">
          {media.mediaSignFailed ? (
            <MediaLoadRetry message={t.student.mediaLoadFailed} retryLabel={t.student.mediaLoadRetry} />
          ) : null}
          {media.tutorialUrl || media.clipUrl || media.sheetUrl ? (
            <PieceMedia
              compact
              tutorialUrl={media.tutorialUrl}
              clipUrl={media.clipUrl}
              sheetUrl={media.sheetUrl}
              sheetKind={media.sheetKind}
              sheetSync={media.sheetSync}
              labels={{
                reference: t.student.reference,
                clip: t.student.clip,
                sheet: t.student.sheet,
                openSheet: t.student.openSheet,
              }}
            />
          ) : null}
        </div>
      ) : null}

      {canSubmit ? (
        <StudentUpload
          variant="studio"
          code={code}
          needsProfile={needsProfile}
          clipUrl={media.clipUrl}
          desk={desk}
        />
      ) : null}
    </div>
  );
}