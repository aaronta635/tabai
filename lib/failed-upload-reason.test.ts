import { describe, expect, it } from "vitest";
import {
  clampClientFailedAt,
  reasonFromSignError,
  reasonFromUploadPutKey,
  shouldRetryFailedUploadReport,
} from "@/lib/failed-upload-reason";

describe("failed upload reason mapping", () => {
  it("maps PR #41 upload put keys", () => {
    expect(reasonFromUploadPutKey("token")).toBe("invalid_token");
    expect(reasonFromUploadPutKey("tooLarge")).toBe("too_large");
    expect(reasonFromUploadPutKey("unsupported")).toBe("unsupported_type");
    expect(reasonFromUploadPutKey("timeout")).toBe("network_aborted");
    expect(reasonFromUploadPutKey("generic")).toBe("other");
  });

  it("retries only transient server outcomes", () => {
    expect(shouldRetryFailedUploadReport(429)).toBe(true);
    expect(shouldRetryFailedUploadReport(500)).toBe(true);
    expect(shouldRetryFailedUploadReport(400)).toBe(false);
  });

  it("clamps client failure timestamps to seven days", () => {
    const now = Date.parse("2026-12-03T12:00:00.000Z");
    const tooOld = now - 8 * 24 * 60 * 60 * 1000;
    expect(clampClientFailedAt(tooOld, now).getTime()).toBeGreaterThan(tooOld);
  });

  it("maps sign-step errors", () => {
    expect(reasonFromSignError("file too large", 400)).toBe("too_large");
    expect(reasonFromSignError("Could not create upload URL", 500)).toBe("storage_error");
    expect(reasonFromSignError("register first", 401)).toBe("invalid_token");
  });

});