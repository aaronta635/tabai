import { describe, expect, it } from "vitest";
import { isFetchTransportFailure } from "@/lib/fetch-transport-error";
import { ServiceWaitTimeout } from "@/lib/service-wait";

describe("isFetchTransportFailure", () => {
  it("detects Safari, Chrome, and Firefox transport errors", () => {
    expect(isFetchTransportFailure(new TypeError("Load failed"))).toBe(true);
    expect(isFetchTransportFailure(new TypeError("The network connection was lost."))).toBe(true);
    expect(isFetchTransportFailure(new Error("NSURLErrorDomain -999 cancelled"))).toBe(true);
    expect(isFetchTransportFailure(new TypeError("Failed to fetch"))).toBe(true);
    expect(isFetchTransportFailure(new TypeError("NetworkError when attempting to fetch resource."))).toBe(true);
    expect(isFetchTransportFailure({ name: "AbortError", message: "aborted" })).toBe(true);
  });

  it("does not treat service wait timeouts or user upload messages as transport", () => {
    expect(isFetchTransportFailure(new ServiceWaitTimeout("/api/upload", 120_000))).toBe(false);
    expect(
      isFetchTransportFailure(
        new Error("Upload timed out. Check your connection and try again, or try a shorter clip."),
      ),
    ).toBe(false);
  });
});