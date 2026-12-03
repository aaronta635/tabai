import { describe, expect, it } from "vitest";
import {
  studentUploadFailureMessage,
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

  it("maps Safari transport errors to uploadNotSent and keeps timeout copy", () => {
    const t = (key: string) =>
      ({
        uploadNotSent: "Didn't send.",
        uploadTimeout: "Upload timed out. Check your connection and try again, or try a shorter clip.",
        uploadUnsupported: "unsupported",
        uploadTooLarge: "too large",
        uploadToken: "token",
        uploadFailed: "failed",
      })[key] ?? key;
    expect(studentUploadFailureMessage(new TypeError("Load failed"), null, t)).toBe("Didn't send.");
    expect(
      studentUploadFailureMessage(
        new Error("Upload timed out. Check your connection and try again, or try a shorter clip."),
        null,
        t,
      ),
    ).toBe("Upload timed out. Check your connection and try again, or try a shorter clip.");
    expect(studentUploadFailureMessage(new Error("Upload timed out. Check your connection and try again, or try a shorter clip."), "timeout", t)).toBe(
      "Upload timed out. Check your connection and try again, or try a shorter clip.",
    );
  });

  it("classifies upload errors", () => {
    expect(uploadPutErrorKey(401, "Invalid JWT")).toBe("token");
    expect(uploadPutErrorKey(400, "The object exceeded the maximum allowed size")).toBe("tooLarge");
    expect(uploadPutErrorKey(415, "mime type video/foo not supported")).toBe("unsupported");
    expect(uploadPutErrorKey(400, "something else")).toBe("generic");
  });
});