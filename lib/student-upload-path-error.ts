import type { UploadPutErrorKey } from "@/lib/student-video-upload";

export type UploadUserFacingKey =
  | "uploadNotSent"
  | "uploadTimeout"
  | "uploadUnsupported"
  | "uploadTooLarge"
  | "uploadToken"
  | "uploadFailed"
  | "tooBig"
  | "tooBigClip"
  | "noteTooLong"
  | "nameRequired"
  | "contactRequired";

export function facingFromUploadPutKey(key: UploadPutErrorKey): UploadUserFacingKey {
  switch (key) {
    case "unsupported":
      return "uploadUnsupported";
    case "tooLarge":
      return "uploadTooLarge";
    case "timeout":
      return "uploadTimeout";
    case "token":
      return "uploadToken";
    default:
      return "uploadFailed";
  }
}

export class StudentUploadPathError extends Error {
  readonly uploadFacing: UploadUserFacingKey;

  constructor(facing: UploadUserFacingKey) {
    super(facing);
    this.name = "StudentUploadPathError";
    this.uploadFacing = facing;
  }
}

export function isStudentUploadPathError(err: unknown): err is StudentUploadPathError {
  return err instanceof StudentUploadPathError;
}

export function signStepFacingKey(
  serverError: string | undefined,
  kind: "take" | "practice" | "overdub",
): UploadUserFacingKey {
  if (serverError === "file too large") {
    return kind === "overdub" ? "tooBigClip" : "tooBig";
  }
  return "uploadNotSent";
}

export function completeStepFacingKey(serverError: string | undefined): UploadUserFacingKey {
  if (serverError === "note too long") return "noteTooLong";
  return "uploadNotSent";
}