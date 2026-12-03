import { describe, expect, it } from "vitest";
import { alertPayloadHasNoPii, failedUploadAlertPayload } from "@/lib/failed-upload";

describe("failed upload alerts", () => {
  it("builds a payload without names or video bodies", () => {
    const payload = failedUploadAlertPayload({
      id: "fail_1",
      createdAt: new Date("2026-12-03T12:00:00.000Z"),
      studentId: "stu_1",
      teacherId: "tea_1",
      classId: "cls_1",
      pieceCode: "abcd12",
      reason: "network_aborted",
      stage: "put",
      kind: "take",
      fileSizeBytes: 4_000_000,
      contentType: "video/mp4",
      deviceFamily: "ios",
      mediaId: "med_1",
      httpStatus: 0,
    });
    expect(payload.event).toBe("upload_failed");
    expect(alertPayloadHasNoPii(payload)).toBe(true);
    expect(JSON.stringify(payload)).not.toContain("video/mp4;base64");
  });
});