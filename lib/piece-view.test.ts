import { describe, expect, it } from "vitest";
import { pieceMediaSignFailed } from "@/lib/piece-view";

describe("pieceMediaSignFailed", () => {
  it("is false when nothing is stored", () => {
    expect(
      pieceMediaSignFailed(
        { tutorial: null, sheet: null, clip: null },
        { tutorial: null, sheet: null, clip: null },
      ),
    ).toBe(false);
  });

  it("is true when a stored path did not sign", () => {
    expect(
      pieceMediaSignFailed(
        { tutorial: "teachers/a/tut.mp4", sheet: "teachers/a/sheet.pdf", clip: null },
        { tutorial: null, sheet: "https://signed.example/s", clip: null },
      ),
    ).toBe(true);
  });

  it("is false when every stored path signed", () => {
    expect(
      pieceMediaSignFailed(
        { tutorial: "teachers/a/tut.mp4", sheet: null, clip: null },
        { tutorial: "https://signed.example/t", sheet: null, clip: null },
      ),
    ).toBe(false);
  });

  it("is false when media is still pending upload", () => {
    expect(
      pieceMediaSignFailed(
        { tutorial: "pending", sheet: "pending", clip: null },
        { tutorial: null, sheet: null, clip: null },
      ),
    ).toBe(false);
  });
});