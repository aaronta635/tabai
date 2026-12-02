"use client";

import { logoutAccount } from "@/app/onboarding/actions";
import { ZaloRecoveryCard, type ZaloRecoveryLabels } from "@/components/account/zalo-recovery-card";
import { StudioShell } from "@/components/studio-shell";
import { useStudioMessages } from "@/components/studio/use-studio-messages";

export function StudentAppShell({
  studentName,
  avatarSrc,
  locale,
  tourSeen,
  zaloRecovery = false,
  children,
}: {
  studentName: string;
  avatarSrc?: string | null;
  locale: "en" | "vi";
  tourSeen: boolean;
  zaloRecovery?: boolean;
  children: React.ReactNode;
}) {
  const t = useStudioMessages(locale);
  const recovery: ZaloRecoveryLabels = t.zaloRecovery;
  return (
    <StudioShell
      variant="student"
      name={studentName}
      avatarSrc={avatarSrc}
      tour={{
        role: "student",
        back: t.tour.back,
        next: t.tour.next,
        close: t.tour.close,
        done: t.tour.done,
        progress: t.tour.progress,
        steps: [
          { href: "/student", title: t.tour.studentHomeTitle, body: t.tour.studentHomeBody },
          {
            href: "student-demo",
            fallback: "/student",
            title: t.tour.studentDemoTitle,
            body: t.tour.studentDemoBody,
          },
          { href: "/student/classes", title: t.tour.studentClassesTitle, body: t.tour.studentClassesBody },
          { href: "/student/schedule", title: t.tour.studentScheduleTitle, body: t.tour.studentScheduleBody },
          { href: "/student/takes", title: t.tour.studentTakesTitle, body: t.tour.studentTakesBody },
          { href: "/student/profile", title: t.tour.studentProfileTitle, body: t.tour.studentProfileBody },
        ],
      }}
      tourSeen={tourSeen}
      home="/student"
      kicker={t.studio.kicker}
      items={[
        { href: "/student", icon: "home", label: t.student.navHome, exact: true },
        { href: "/student/work", icon: "assignment", label: t.student.navWork },
        { href: "/student/takes", icon: "video", label: t.student.navTakes },
        { href: "/student/classes", icon: "class", label: t.student.navClasses },
        { href: "/student/schedule", icon: "calendar", label: t.student.navSchedule },
        { href: "/student/progress", icon: "progress", label: t.student.navProgress },
        { href: "/student/settings", icon: "settings", label: t.student.navSettings },
      ]}
      menuLinks={[{ href: "/student/profile", label: t.student.navProfile }]}
      signOutAction={logoutAccount}
      labels={{
        signOut: t.auth.signOut,
        menu: t.student.menu,
        close: t.student.close,
        themeOn: t.theme.on,
        themeOff: t.theme.off,
      }}
    >
      <ZaloRecoveryCard role="student" showInitially={zaloRecovery} labels={recovery} />
      {children}
    </StudioShell>
  );
}
