import { describe, expect, it } from "vitest";
import {
  isClientNetworkFailure,
  reasonFromSignError,
  reasonFromUploadPutKey,
} from "@/lib/failed-upload-reason";

describe("failed upload reason mapping", () => {
  it("maps PR #41 upload put keys", () => {
    expect(reasonFromUploadPutKey("token")).toBe("invalid_token");
    expect(reasonFromUploadPutKey("tooLarge")).toBe("too_large");
    expect(reasonFromUploadPutKey("unsupported")).toBe("unsupported_type");
    expect(reasonFromUploadPutKey("timeout")).toBe("network_aborted");
    expect(reasonFromUploadPutKey("generic")).toBe("other");
  });

  it("maps sign-step errors", () => {
    expect(reasonFromSignError("file too large", 400)).toBe("too_large");
    expect(reasonFromSignError("Could not create upload URL", 500)).toBe("storage_error");
    expect(reasonFromSignError("register first", 401)).toBe("invalid_token");
  });

  it("detects client network failures", () => {
    expect(isClientNetworkFailure(new Error("fetch failed to fetch"))).toBe(true);
    expect(isClientNetworkFailure({ name: "AbortError", message: "aborted" })).toBe(true);
    expect(isClientNetworkFailure(new Error("sign failed"))).toBe(false);
  });
});