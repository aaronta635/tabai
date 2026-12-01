import { describe, expect, it } from "vitest";
import { baseContentType, isSupportedStudentVideoMime } from "@/lib/student-video-upload";

describe("student upload-url MIME contract", () => {
  it("echoes supported browser video types", () => {
    const requested = baseContentType('video/quicktime; codecs="hvc1"');
    expect(isSupportedStudentVideoMime(requested)).toBe(true);
    const contentType = requested.startsWith("video/") && isSupportedStudentVideoMime(requested) ? requested : "video/mp4";
    expect(contentType).toBe("video/quicktime");
  });

  it("falls back to video/mp4 when type is missing", () => {
    const requested = baseContentType("");
    const contentType = requested.startsWith("video/") && isSupportedStudentVideoMime(requested) ? requested : "video/mp4";
    expect(contentType).toBe("video/mp4");
  });
});