import { ParaIcon } from "@/components/ui/para-icon";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signInPath } from "@/lib/return-path";
import { readStudentSession } from "@/lib/auth";
import { getLocale, getMessages } from "@/lib/i18n";
import { duePhrase } from "@/lib/practice";
import { pieceSetupLabel } from "@/lib/piece-setup";
import { senderName } from "@/lib/demo-teacher";
import { loadPieceClassroomCore } from "@/lib/piece-view";
import { prisma } from "@/lib/prisma";
import { formatWhen } from "@/lib/when";
import { PracticeTimer } from "@/components/student/practice-timer";
import { AddPanel } from "@/components/disclosure";
import { StudentPieceAssignmentDesk } from "./assignment-desk";

export default async function StudentPiecePage({ params }: { params: Promise<{ code: string }> }) {
  const student = await readStudentSession();
  if (!student) redirect(signInPath("student", "/student"));
  const { code } = await params;
  const room = await loadPieceClassroomCore(code);
  const locale = await getLocale();
  const t = await getMessages(locale);
  const dueAt = room.assigned?.dueAt ?? room.piece.dueAt;
  const goal = room.assigned?.goal ?? room.piece.goal;
  const brief = room.piece.description || room.piece.note;
  const tips = room.piece.tips && room.piece.tips !== brief ? room.piece.tips : null;
  const meta = [
    pieceSetupLabel(room.piece, locale === "en" ? "en" : "vi"),
    duePhrase(dueAt, locale, t.student.due),
    goal,
  ]
    .filter(Boolean)
    .join(" · ");
  const teacherName = senderName(room.piece.teacher.name, room.piece.demo);
  const history = room.bound.student
    ? await prisma.submission.findMany({
        where: { studentId: room.bound.student.id, pieceId: room.piece.id, kind: { in: ["take", "overdub"] } },
        orderBy: { submittedAt: "desc" },
        take: 5,
        select: {
          id: true,
          kind: true,
          submittedAt: true,
          replies: { take: 1, select: { grade: true } },
        },
      })
    : [];

  return (
    <div className="student-assignment space-y-5">
      <header className="studio-page-head">
        <Link href="/student/work" className="tap-target font-ui text-sm text-ink-soft hover:text-ink">
          ← {t.student.navWork}
        </Link>
        <h1 className="font-display mt-3">{t.student.submitVideo}</h1>
        <p className="studio-page-meta">{t.student.submitKicker}</p>
      </header>

      {room.bound.otherClass ? <p className="tile text-sm">{t.student.otherClass}</p> : null}
      {!room.canSubmit && room.bound.student ? <p className="tile text-sm">{t.student.joinHelp}</p> : null}

      {room.canSubmit ? <section className="student-material student-context space-y-4">
        <div>
          <p className="field-label">{t.student.thisPiece}</p>
          <h2>{room.piece.title}</h2>
          <p className="mt-2 text-sm">{t.student.teacherLabel}: {teacherName}</p>
          {meta ? <p className="page-meta">{meta}</p> : null}
        </div>
        {brief ? <div><h3 className="field-label">{t.student.brief}</h3><p className="whitespace-pre-wrap leading-relaxed">{brief}</p></div> : null}
        {tips ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{tips}</p> : null}
        {!room.needsProfile ? (
          <p>
            <Link href={`/student/work/${code}/practice`} className="btn">
              {t.student.openPracticeSession}
            </Link>
          </p>
        ) : null}
      </section> : null}

      <Suspense fallback={<StudentPieceAssignmentDeskSkeleton />}>
        <StudentPieceAssignmentDesk
          code={code}
          pieceId={room.piece.id}
          mediaPaths={room.mediaPaths}
          canSubmit={room.canSubmit}
          needsProfile={room.needsProfile}
          desk={{
            pieceTitle: room.piece.title,
            teacherName,
            brief,
            tips,
            meta: meta || null,
          }}
        />
      </Suspense>

      <section className="student-material student-reading">
        <h2 className="font-display text-base">{t.student.sentBefore}</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">{t.student.noSentBefore}</p>
        ) : (
          <div className="sent-list mt-2">
            {history.map((row) => {
              const reply = row.replies[0];
              const kind =
                row.kind === "practice" ? t.student.kindPractice : row.kind === "overdub" ? t.student.kindOverdub : t.student.kindTake;
              return (
                <Link key={row.id} href={`/student/takes/${row.id}`}>
                  <span>
                    <span className="block font-medium">{kind}</span>
                    <span className="text-sm text-ink-soft">{formatWhen(row.submittedAt, locale)}</span>
                  </span>
                  <span className="status-chip is-quiet">{reply ? reply.grade || t.student.replied : t.student.waitingReply}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {room.canSubmit && !room.needsProfile ? (
        <AddPanel icon={<ParaIcon name="plus" />} label={t.student.practice}>
          <PracticeTimer code={code} />
        </AddPanel>
      ) : null}
    </div>
  );
}

function StudentPieceAssignmentDeskSkeleton() {
  return (
    <div className="student-assignment-desk space-y-3" aria-busy="true">
      <div className="skeleton piece-video-sm w-full max-w-md" />
      <div className="skeleton h-11 w-36" />
      <div className="skeleton h-48 w-full max-w-xl" />
    </div>
  );
}