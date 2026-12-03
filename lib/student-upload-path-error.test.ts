import { describe, expect, it } from "vitest";
import { completeStepFacingKey, signStepFacingKey } from "@/lib/student-upload-path-error";

describe("student upload path errors", () => {
  it("never surfaces English server strings at sign", () => {
    expect(signStepFacingKey("register first", "take")).toBe("uploadNotSent");
    expect(signStepFacingKey("Could not create upload URL", "take")).toBe("uploadNotSent");
    expect(signStepFacingKey("file too large", "overdub")).toBe("tooBigClip");
  });

  it("maps complete failures to friendly keys", () => {
    expect(completeStepFacingKey("note too long")).toBe("noteTooLong");
    expect(completeStepFacingKey("media mismatch")).toBe("uploadNotSent");
  });
});