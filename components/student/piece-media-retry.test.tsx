/** @vitest-environment happy-dom */

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LoopSpeedPlayer } from "@/components/student/loop-speed-player";
import { PieceMedia } from "@/components/student/piece-media";
import { PieceSheetImage } from "@/components/student/piece-sheet-image";
import { renderWithIntl } from "@/test/render";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.refresh.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("shows media retry when the tutorial video fails to load", () => {
  renderWithIntl(<LoopSpeedPlayer src="https://cdn.example/tutorial.mp4" compact />, ["student"]);
  const el = document.querySelector("video");
  expect(el).toBeTruthy();
  fireEvent.error(el!);
  expect(screen.getByText("Couldn't load the tutorial or score.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(document.querySelector("video")).toBeNull();
});

it("remounts the video when Try again is tapped", async () => {
  const user = userEvent.setup();
  renderWithIntl(<LoopSpeedPlayer src="https://cdn.example/tutorial.mp4" compact />, ["student"]);
  const el = document.querySelector("video")!;
  fireEvent.error(el);
  const loadSpy = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(document.querySelector("video")).toBeTruthy();
  expect(router.refresh).toHaveBeenCalled();
  expect(loadSpy).toHaveBeenCalled();
});

it("shows media retry when the inline score image fails to load", () => {
  renderWithIntl(<PieceSheetImage src="https://cdn.example/sheet.png" className="w-full" />, ["student"]);
  const img = document.querySelector("img");
  expect(img).toBeTruthy();
  fireEvent.error(img!);
  expect(screen.getByText("Couldn't load the tutorial or score.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});

it("remounts the score image when Try again is tapped", async () => {
  const user = userEvent.setup();
  renderWithIntl(<PieceSheetImage src="https://cdn.example/sheet.png" className="w-full" />, ["student"]);
  fireEvent.error(document.querySelector("img")!);
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(document.querySelector("img")).toBeTruthy();
  expect(router.refresh).toHaveBeenCalled();
});

it("uses a plain link for compact open score", () => {
  renderWithIntl(
    <PieceMedia
      compact
      tutorialUrl={null}
      clipUrl={null}
      sheetUrl="https://cdn.example/sheet.pdf"
      sheetKind="pdf"
      labels={{ reference: "Tutorial", clip: "Clip", sheet: "Score", openSheet: "Open score" }}
    />,
    ["student"],
  );
  const link = screen.getByRole("link", { name: "Open score" });
  expect(link).toHaveAttribute("href", "https://cdn.example/sheet.pdf");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveClass("tap-target");
});