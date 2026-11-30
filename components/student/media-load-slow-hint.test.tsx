/** @vitest-environment happy-dom */

import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { MediaLoadSlowHint } from "@/components/student/media-load-slow-hint";
import { renderWithIntl } from "@/test/render";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => {
  router.refresh.mockReset();
});

it("renders the slow-load hint with aria-live polite", () => {
  renderWithIntl(<MediaLoadSlowHint message="Still loading…" retryLabel="Try again" />, ["student"]);
  const live = screen.getByText(/Still loading/);
  expect(live.closest('[aria-live="polite"]')).toBeTruthy();
  expect(screen.getByRole("button", { name: "Try again" })).toHaveClass("tap-target");
});