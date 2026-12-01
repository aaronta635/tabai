import { describe, expect, it } from "vitest";
import {
  uploadPutErrorKey,
  uploadPutHeaders,
  uploadSignBody,
  videoMimeForUpload,
} from "@/lib/student-video-upload";

describe("student video upload MIME", () => {
  it("defaults empty iOS type to video/mp4 instead of forcing quicktime from .MOV", () => {
    const file = { name: "wrong_note_at_second_7-9.MOV", type: "" };
    expect(videoMimeForUpload(file)).toBe("video/mp4");
    expect(uploadSignBody(file).contentType).toBe("video/mp4");
  });

  it("keeps the browser video type when present", () => {
    const file = { name: "take.mov", type: 'video/quicktime; codecs="hvc1"' };
    expect(videoMimeForUpload(file)).toBe("video/quicktime");
    expect(uploadPutHeaders(file, null)).toEqual({ "Content-Type": "video/quicktime" });
  });

  it("classifies upload errors", () => {
    expect(uploadPutErrorKey(401, "Invalid JWT")).toBe("token");
    expect(uploadPutErrorKey(400, "The object exceeded the maximum allowed size")).toBe("tooLarge");
    expect(uploadPutErrorKey(415, "mime type video/foo not supported")).toBe("unsupported");
    expect(uploadPutErrorKey(400, "something else")).toBe("generic");
  });
});