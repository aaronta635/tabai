import { describe, expect, it } from "vitest";
import {
  uploadPutErrorKey,
  uploadPutHeaders,
  uploadSignBody,
  videoMimeForUpload,
} from "@/lib/student-video-upload";

describe("student video upload MIME", () => {
  it("uses video/quicktime from a .MOV filename when the browser leaves type empty", () => {
    const file = { name: "wrong_note_at_second_7-9.MOV", type: "" };
    expect(videoMimeForUpload(file)).toBe("video/quicktime");
    expect(uploadSignBody(file).contentType).toBe("video/quicktime");
    expect(uploadPutHeaders(file, "video/quicktime")).toEqual({ "Content-Type": "video/quicktime" });
  });

  it("strips codec parameters from Content-Type headers", () => {
    const file = { name: "take.mov", type: 'video/quicktime; codecs="hvc1"' };
    expect(videoMimeForUpload(file)).toBe("video/quicktime");
    expect(uploadPutHeaders(file, null)).toEqual({ "Content-Type": "video/quicktime" });
  });

  it("classifies storage 400 mime complaints as unsupported", () => {
    expect(uploadPutErrorKey(400, "mime type application/octet-stream is not supported")).toBe("unsupported");
  });
});