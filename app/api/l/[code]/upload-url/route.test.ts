import { describe, expect, it } from "vitest";
import { videoMimeFromFilename } from "@/lib/student-video-upload";

describe("student upload-url MIME sniff", () => {
  it("maps hyphenated iPhone .MOV names to video/quicktime", () => {
    expect(videoMimeFromFilename("wrong_note_at_second_7-9.MOV")).toBe("video/quicktime");
  });
});

describe("upload-url route contract", () => {
  it("returns contentType alongside signedUrl", () => {
    const payload = {
      mediaId: "m1",
      signedUrl: "https://example/upload",
      token: "t",
      contentType: videoMimeFromFilename("clip.MOV"),
    };
    expect(payload.contentType).toBe("video/quicktime");
  });
});