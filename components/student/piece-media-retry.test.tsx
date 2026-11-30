/** @vitest-environment happy-dom */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LoopSpeedPlayer } from "@/components/student/loop-speed-player";
import { OpenSheetButton } from "@/components/student/open-sheet-button";
import { PieceMedia } from "@/components/student/piece-media";
import { PieceSheetImage } from "@/components/student/piece-sheet-image";
import { renderWithIntl } from "@/test/render";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.refresh.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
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

it("shows media retry when the inline score image fails to load", () => {
  renderWithIntl(<PieceSheetImage src="https://cdn.example/sheet.png" className="w-full" />, ["student"]);
  const img = document.querySelector("img");
  expect(img).toBeTruthy();
  fireEvent.error(img!);
  expect(screen.getByText("Couldn't load the tutorial or score.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});

it("shows media retry when opening the score fails a reachability check", async () => {
  const user = userEvent.setup();
  const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 403 });
  vi.stubGlobal("fetch", fetchMock);
  renderWithIntl(<OpenSheetButton sheetUrl="https://cdn.example/sheet.pdf" label="Open score" />, ["student"]);
  await user.click(screen.getByRole("button", { name: "Open score" }));
  await waitFor(() => {
    expect(screen.getByText("Couldn't load the tutorial or score.")).toBeInTheDocument();
  });
  expect(fetchMock).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Open score" })).toBeNull();
});

it("wires compact piece media through video and open-score retry paths", async () => {
  const user = userEvent.setup();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
  renderWithIntl(
    <PieceMedia
      compact
      tutorialUrl="https://cdn.example/tutorial.mp4"
      clipUrl={null}
      sheetUrl="https://cdn.example/sheet.pdf"
      sheetKind="pdf"
      labels={{ reference: "Tutorial", clip: "Clip", sheet: "Score", openSheet: "Open score" }}
    />,
    ["student"],
  );
  fireEvent.error(document.querySelector("video")!);
  expect(screen.getByText("Couldn't load the tutorial or score.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Open score" }));
  await waitFor(() => {
    expect(screen.getAllByText("Couldn't load the tutorial or score.").length).toBeGreaterThanOrEqual(2);
  });
});