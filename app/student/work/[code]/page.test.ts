import { createElement } from "react";

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, Suspense: ({ children }: { children: React.ReactNode }) => children };
});
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import StudentPiecePage from "./page";

const fixture = vi.hoisted(() => ({
  canSubmit: false,
  tutorialUrl: null as string | null,
  sheetUrl: null as string | null,
  mediaSignFailed: false,
  history: [] as { id: string; kind: string; submittedAt: Date; replies: { id: string }[] }[],
}));
vi.mock("@/lib/auth", () => ({ readStudentSession: async () => ({ id: "student-a", name: "Student A" }) }));
vi.mock("@/lib/i18n", () => ({ getLocale: async () => "en", getMessages: async () => en }));
vi.mock("@/lib/prisma", () => ({ prisma: { submission: { findMany: async () => fixture.history } } }));
vi.mock("@/lib/piece-view", () => ({
  loadPieceClassroomCore: async () => ({
    canSubmit: fixture.canSubmit,
    needsProfile: false,
    bound: { student: { id: "student-a" }, otherClass: false },
    assigned: { dueAt: null, goal: "Synthetic goal" },
    piece: {
      id: "piece-1",
      title: "Exercise A",
      teacher: { name: "Teacher A" },
      description: "Assignment instructions A",
      note: null,
      tips: "Practice tip A",
      dueAt: null,
      goal: null,
    },
    mediaPaths: { tutorial: null, sheet: null, clip: null },
  }),
}));
vi.mock("./assignment-desk", async () => {
  const { MediaLoadRetry } = await import("@/components/student/media-load-retry");
  const { StudentUpload } = await import("@/components/student/upload-form");
  const { createElement: el } = await import("react");
  return {
    StudentPieceAssignmentDesk: () =>
      el(
        "div",
        { className: "student-assignment-desk" },
        fixture.mediaSignFailed
          ? el(MediaLoadRetry, { message: en.student.mediaLoadFailed, retryLabel: en.student.mediaLoadRetry })
          : null,
        fixture.canSubmit
          ? el(StudentUpload, {
              variant: "studio",
              code: "example",
              needsProfile: false,
              clipUrl: null,
              desk: { pieceTitle: "Exercise A", teacherName: "Teacher A", brief: null, tips: null, meta: null },
            })
          : null,
      ),
  };
});

async function pageHtml() {
  const content = await StudentPiecePage({ params: Promise.resolve({ code: "example" }) });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", timeZone: "UTC", messages: en, children: content }));
}

it("retains the existing canSubmit visibility condition for assignment context and the upload desk", async () => {
  fixture.canSubmit = false;
  const blocked = await pageHtml();
  expect(blocked).not.toContain("Assignment instructions A");
  expect(blocked).not.toContain("Practice tip A");
  expect(blocked).not.toContain('class="student-upload');
  expect(blocked).not.toContain("Practice this piece");

  fixture.canSubmit = true;
  const allowed = await pageHtml();
  expect(allowed).toContain("Assignment instructions A");
  expect(allowed).toContain("Practice tip A");
  expect(allowed).toContain('class="student-upload');
  expect(allowed).toContain("Practice this piece");
  expect(allowed).toContain('href="/student/work/example/practice"');
  fixture.canSubmit = false;
  fixture.tutorialUrl = null;
  fixture.sheetUrl = null;
  fixture.mediaSignFailed = false;
});

it("shows a retry message when signing failed but media exists", async () => {
  fixture.canSubmit = true;
  fixture.mediaSignFailed = true;
  fixture.tutorialUrl = null;
  fixture.sheetUrl = null;
  const html = await pageHtml();
  expect(html).toContain("Couldn&#x27;t load the tutorial or score.");
  expect(html).toContain("Try again");
  expect(html).toContain('role="status"');
});

it("shows a reply as replied, not as an A–F grade", async () => {
  fixture.history = [
    {
      id: "take-1",
      kind: "take",
      submittedAt: new Date("2026-11-20T00:00:00.000Z"),
      replies: [{ id: "reply-1" }],
    },
  ];
  const html = await pageHtml();
  expect(html).toContain(en.student.replied);
  expect(html).not.toMatch(/>A</);
  fixture.history = [];
});
