import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLocale, getMessages } from "@/lib/i18n";
import { formatWhen } from "@/lib/when";
import { StudioTitle } from "@/components/home/feed";

export default async function AdminFailedUploadsPage() {
  const ok = await requireAdmin();
  if (!ok) redirect("/admin");
  const locale = await getLocale();
  const t = await getMessages(locale);
  const rows = await prisma.failedStudentUpload.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      createdAt: true,
      pieceCode: true,
      studentId: true,
      teacherId: true,
      classId: true,
      reason: true,
      stage: true,
      kind: true,
      fileSizeBytes: true,
      contentType: true,
      deviceFamily: true,
      mediaId: true,
      httpStatus: true,
    },
  });

  return (
    <div className="space-y-6">
      <StudioTitle title={t.admin.failedUploadsTitle} meta={t.admin.failedUploadsHelp} />
      {rows.length === 0 ? <p className="text-ink-soft">{t.admin.failedUploadsEmpty}</p> : null}
      <div className="studio-panel overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-ink-soft">
              <th className="py-2 pr-3">When</th>
              <th className="py-2 pr-3">Piece</th>
              <th className="py-2 pr-3">Stage</th>
              <th className="py-2 pr-3">Reason</th>
              <th className="py-2 pr-3">Student</th>
              <th className="py-2 pr-3">Teacher</th>
              <th className="py-2 pr-3">Device</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-ink/5">
                <td className="py-2 pr-3 whitespace-nowrap">{formatWhen(row.createdAt, locale)}</td>
                <td className="py-2 pr-3 font-mono text-xs">{row.pieceCode}</td>
                <td className="py-2 pr-3">{row.stage}</td>
                <td className="py-2 pr-3">{row.reason}</td>
                <td className="py-2 pr-3 font-mono text-xs">{row.studentId ?? "—"}</td>
                <td className="py-2 pr-3 font-mono text-xs">{row.teacherId ?? "—"}</td>
                <td className="py-2 pr-3">{row.deviceFamily ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}