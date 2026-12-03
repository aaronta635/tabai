"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { FilePicker } from "@/components/file-picker";
import { TakeRecorder } from "@/components/student/take-recorder";
import { ParaIcon } from "@/components/ui/para-icon";
import { API_WAIT_MS, MAX_CLIP_SECONDS, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, MEDIA_PUT_WAIT_MS } from "@/lib/constants";
import { requiredText, submissionNote } from "@/lib/forms";
import {
  isFetchTransportFailure,
  readUploadPutError,
  studentUploadFailureMessage,
  uploadPutHeaders,
  uploadSignBody,
} from "@/lib/student-video-upload";
import { fetchWithServiceWait, isServiceWaitTimeout } from "@/lib/service-wait";
import { ensureFailedUploadReportFlush, reportStudentUploadFailed } from "@/lib/student-upload-failed-report";
import {
  completeStepFacingKey,
  facingFromUploadPutKey,
  signStepFacingKey,
  StudentUploadPathError,
} from "@/lib/student-upload-path-error";
import type { FailedUploadStage } from "@prisma/client";

type Kind = "take" | "practice" | "overdub";
type SendPhase = "sign" | "upload" | "save";

export type SubmitDesk = {
  pieceTitle: string;
  teacherName: string;
  brief: string | null;
  tips: string | null;
  meta: string | null;
};

type Props = {
  code: string;
  needsProfile: boolean;
  clipUrl?: string | null;
  desk?: SubmitDesk | null;
  /** Student workspace presentation; public/guest upload keeps its existing layout. */
  variant?: "studio";
};

type JsonBag = {
  error?: string;
  fields?: { name?: boolean; contactHandle?: boolean };
  signedUrl?: string;
  mediaId?: string;
  contentType?: string;
  page?: string;
  studentId?: string;
};

async function readJson(res: Response): Promise<JsonBag> {
  const text = await res.text();
  if (!text) return { error: res.statusText || "empty response" };
  try {
    return JSON.parse(text) as JsonBag;
  } catch {
    return { error: text };
  }
}

async function mediaDuration(file: File) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const video = document.createElement("video");
      const timer = window.setTimeout(() => {
        video.onloadedmetadata = null;
        video.onerror = null;
        reject(new Error("duration"));
      }, 4000);
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(video.duration || 0);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("duration"));
      };
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function StudentUpload({ code, needsProfile, clipUrl, desk, variant }: Props) {
  const t = useTranslations("student");
  const onboarding = useTranslations("onboarding");
  const fieldId = useId();
  const [ageBand, setAgeBand] = useState<"under18" | "adult">("adult");
  const [contactType, setContactType] = useState<"zalo" | "messenger">("zalo");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<SendPhase>("sign");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ name?: string; contactHandle?: string }>({});
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [video, setVideo] = useState<File | null>(null);
  const [kind, setKind] = useState<Kind>("take");

  useEffect(() => {
    ensureFailedUploadReportFlush();
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldError({});
    const form = event.currentTarget;
    const data = new FormData(form);
    const picked = video;
    if (!picked) {
      setError(t("needFile"));
      return;
    }
    if (picked.size > MAX_VIDEO_BYTES) {
      setError(kind === "overdub" ? t("tooBigClip") : t("tooBig"));
      return;
    }

    setPhase("sign");
    setBusy(true);
    let leaving = false;
    let failStage: FailedUploadStage = "sign";
    let uploadReportStudentId: string | undefined;
    try {
      try {
        const duration = await mediaDuration(picked);
        const maxSeconds = kind === "overdub" ? MAX_CLIP_SECONDS : MAX_VIDEO_SECONDS;
        // Recorded webm files can report an infinite length; the recorder already enforces the limit.
        if (Number.isFinite(duration) && duration > maxSeconds) {
          setError(kind === "overdub" ? t("tooBigClip") : t("tooBig"));
          return;
        }
      } catch {
        // duration is best-effort; size already checked
      }

      if (needsProfile) {
        const nameRaw = String(data.get("name") ?? "");
        const contactRaw = String(data.get("contactHandle") ?? "");
        if (!requiredText(nameRaw) || !requiredText(contactRaw)) {
          const next = {
            name: !requiredText(nameRaw) ? t("nameRequired") : undefined,
            contactHandle: !requiredText(contactRaw) ? t("contactRequired") : undefined,
          };
          setFieldError(next);
          setError([next.name, next.contactHandle].filter(Boolean).join(" "));
          setBusy(false);
          return;
        }
        const register = await fetchWithServiceWait(
          `/api/l/${code}/register`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: nameRaw.trim(),
              ageBand,
              contactType,
              contactHandle: contactRaw.trim(),
              publicOk: ageBand === "adult" && data.get("publicOk") === "on",
              consent: true,
            }),
          },
          API_WAIT_MS,
        );
        const registerJson = await readJson(register);
        if (!register.ok) {
          if (registerJson.error === "phone_taken") {
            setFieldError({ contactHandle: onboarding("phoneTaken") });
            setError(onboarding("phoneTaken"));
            setBusy(false);
            return;
          }
          setFieldError({
            name: registerJson.fields?.name ? t("nameRequired") : undefined,
            contactHandle: registerJson.fields?.contactHandle ? t("contactRequired") : undefined,
          });
          if (registerJson.fields?.name) throw new StudentUploadPathError("nameRequired");
          if (registerJson.fields?.contactHandle) throw new StudentUploadPathError("contactRequired");
          throw new StudentUploadPathError("uploadNotSent");
        }
        if (typeof registerJson.studentId === "string") uploadReportStudentId = registerJson.studentId;
      }

      const sign = await fetchWithServiceWait(
        `/api/l/${code}/upload-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(uploadSignBody(picked)),
        },
        API_WAIT_MS,
      );
      const signed = await readJson(sign);
      if (!sign.ok) {
        if (signed.error !== "file too large") {
          reportStudentUploadFailed(code, {
            stage: "sign",
            kind,
            file: picked,
            httpStatus: sign.status,
            signError: signed.error,
            studentId: uploadReportStudentId,
          });
        }
        throw new StudentUploadPathError(signStepFacingKey(signed.error, kind));
      }
      if (typeof signed.signedUrl !== "string" || typeof signed.mediaId !== "string") {
        reportStudentUploadFailed(code, {
          stage: "sign",
          kind,
          file: picked,
          httpStatus: sign.status,
          signError: "sign failed",
          studentId: uploadReportStudentId,
        });
        throw new StudentUploadPathError("uploadNotSent");
      }

      setPhase("upload");
      failStage = "put";
      const put = await fetchWithServiceWait(
        signed.signedUrl,
        {
          method: "PUT",
          headers: uploadPutHeaders(picked, signed.contentType),
          body: picked,
        },
        MEDIA_PUT_WAIT_MS,
      );
      if (!put.ok) {
        const key = await readUploadPutError(put);
        reportStudentUploadFailed(code, {
          stage: "put",
          kind,
          file: picked,
          mediaId: signed.mediaId,
          httpStatus: put.status,
          errorKey: key,
          studentId: uploadReportStudentId,
        });
        throw new StudentUploadPathError(facingFromUploadPutKey(key));
      }

      const note = submissionNote(String(data.get("note") ?? ""));
      if (note === undefined) {
        setError(t("noteTooLong"));
        setBusy(false);
        return;
      }

      setPhase("save");
      failStage = "complete";
      const complete = await fetchWithServiceWait(
        `/api/l/${code}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mediaId: signed.mediaId, kind, note }),
        },
        API_WAIT_MS,
      );
      const finished = await readJson(complete);
      if (!complete.ok) {
        reportStudentUploadFailed(code, {
          stage: "complete",
          kind,
          file: picked,
          mediaId: signed.mediaId,
          httpStatus: complete.status,
          signError: finished.error,
          studentId: uploadReportStudentId,
        });
        throw new StudentUploadPathError(completeStepFacingKey(finished.error));
      }
      if (typeof finished.page === "string") {
        leaving = true;
        window.location.href = finished.page;
        return;
      }
      setDone(true);
    } catch (err) {
      if (picked && (isFetchTransportFailure(err) || isServiceWaitTimeout(err))) {
        reportStudentUploadFailed(code, {
          stage: failStage,
          kind,
          file: picked,
          aborted: isFetchTransportFailure(err),
          serviceWaitTimeout: isServiceWaitTimeout(err),
          studentId: uploadReportStudentId,
        });
      }
      setError(studentUploadFailureMessage(err, null, t));
    } finally {
      if (!leaving) setBusy(false);
    }
  }

  if (done) {
    return <p className="text-sm">{t("sent")}</p>;
  }

  const modes: { id: Kind; label: string; show: boolean }[] = [
    { id: "take", label: t("sendTake"), show: true },
    { id: "practice", label: t("sendPractice"), show: variant !== "studio" },
    { id: "overdub", label: t("overdub"), show: Boolean(clipUrl) },
  ];

  const modeRow = (
    <div className={variant ? "student-modes" : "flex flex-wrap gap-2"}>
      {modes
        .filter((mode) => mode.show)
        .map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={variant ? "student-mode" : kind === mode.id ? "btn px-3 py-1.5 text-sm" : "btn btn-quiet px-3 py-1.5 text-sm"}
            aria-pressed={variant ? kind === mode.id : undefined}
            onClick={() => setKind(mode.id)}
          >
            {variant ? <ParaIcon name={kind === mode.id ? "check" : "video"} /> : null}{mode.label}
          </button>
        ))}
    </div>
  );
  const help = (
    <p className="text-sm text-ink-soft">
      {kind === "practice" ? t("practiceHelp") : kind === "overdub" ? t("overdubHelp") : t("takeHelp")}
    </p>
  );
  const noteField = (
    <label className="block">
      <span className="field-label">{t("noteToTeacher")}</span>
      <textarea
        name="note"
        maxLength={800}
        rows={4}
        placeholder={t("notePlaceholder")}
        className="field mt-2 min-h-28"
      />
    </label>
  );
  const recorder = (
    <TakeRecorder
      kind={kind}
      maxSeconds={kind === "overdub" ? MAX_CLIP_SECONDS : MAX_VIDEO_SECONDS}
      onTake={setVideo}
      onActiveChange={setRecorderOpen}
      icons={Boolean(variant)}
    />
  );
  const actionLabel = kind === "practice" ? t("sendPractice") : kind === "overdub" ? t("overdub") : desk ? t("sendToTeacher") : t("submit");
  const phaseLabel = phase === "upload" ? t("sendingUpload") : phase === "save" ? t("sendingSave") : t("sending");
  const sendLabel = busy ? phaseLabel : actionLabel;
  const sendStatus = busy ? (
    <div className="send-status" role="status">
      <div className="send-strings" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
        <i className="send-pick" />
      </div>
      <p>{phaseLabel}</p>
    </div>
  ) : null;

  return (
    <form onSubmit={onSubmit} className={`${variant ? "student-upload space-y-5" : "space-y-5"}${busy ? " is-sending" : ""}`} aria-busy={busy}>
      {needsProfile ? (
        <div className="space-y-4 rounded-2xl bg-white/70 p-4">
          <label className="block text-sm">
            {t("name")}
            <input required name="name" aria-invalid={variant && fieldError.name ? true : undefined} aria-describedby={variant && fieldError.name ? `${fieldId}-name` : undefined} className="mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-3" />
            {fieldError.name ? <p id={variant ? `${fieldId}-name` : undefined} className="mt-1 text-sm text-danger">{fieldError.name}</p> : null}
          </label>
          <fieldset className="text-sm">
            <legend>{t("age")}</legend>
            <div className="mt-2 flex gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="ageBand"
                  checked={ageBand === "adult"}
                  onChange={() => setAgeBand("adult")}
                />
                {t("adult")}
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="ageBand"
                  checked={ageBand === "under18"}
                  onChange={() => setAgeBand("under18")}
                />
                {t("under18")}
              </label>
            </div>
          </fieldset>
          <fieldset className="text-sm">
            <legend>{t("contact")}</legend>
            <div className="mt-2 flex gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={contactType === "zalo"}
                  onChange={() => setContactType("zalo")}
                />
                Zalo
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={contactType === "messenger"}
                  onChange={() => setContactType("messenger")}
                />
                Messenger
              </label>
            </div>
            <input
              required
              name="contactHandle"
              aria-label={variant ? t("contact") : undefined}
              aria-invalid={variant && fieldError.contactHandle ? true : undefined}
              aria-describedby={variant && fieldError.contactHandle ? `${fieldId}-contact` : undefined}
              placeholder={contactType === "zalo" ? t("zalo") : t("messenger")}
              className="mt-2 w-full rounded-xl border border-ink/15 bg-white px-3 py-3"
            />
            {fieldError.contactHandle ? <p id={variant ? `${fieldId}-contact` : undefined} className="mt-1 text-sm text-danger">{fieldError.contactHandle}</p> : null}
          </fieldset>
          <p className="text-sm leading-relaxed text-ink-soft">{t("consent")}</p>
          <p className="text-sm text-ink-soft">{t("under18Line")}</p>
          {ageBand === "adult" ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="publicOk" defaultChecked className="mt-1" />
              {t("publicOk")}
            </label>
          ) : (
            <p className="text-sm text-ink-soft">{t("publicForcedOff")}</p>
          )}
        </div>
      ) : null}

      {variant && desk ? (
        <section className="submit-card space-y-5">
          <div className="submit-card-head">
            <h2>{t("newSubmission")}</h2>
            <p>{t("dropHint")}</p>
          </div>
          {modeRow}
          {help}
          {recorderOpen ? null : (
            <FilePicker
              dropIcon={<ParaIcon name="upload" />}
              accept="video/*"
              capture="environment"
              file={video}
              onFile={setVideo}
              buttonLabel={t("browseFiles")}
              changeLabel={t("changeFile")}
              dropTitle={t("dropHere")}
              dropHint={t("dropHint")}
            />
          )}
          {recorder}
          {noteField}
          {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
          {sendStatus}
          <button type="submit" disabled={busy || !video} aria-label={actionLabel} aria-busy={busy} className="btn submit-send">{sendLabel}</button>
        </section>
      ) : desk ? (
        <section className="submit-card">
          <div className="submit-card-head">
            <h2>{t("newSubmission")}</h2>
            <p>{t("dropHint")}</p>
          </div>
          <div className="submit-desk">
            <div className="space-y-3">
              {recorderOpen ? null : (
                <FilePicker
                  accept="video/*"
                  capture="environment"
                  file={video}
                  onFile={setVideo}
                  buttonLabel={t("browseFiles")}
                  changeLabel={t("changeFile")}
                  dropTitle={t("dropHere")}
                  dropHint={t("dropHint")}
                />
              )}
              {recorder}
            </div>
            <div className="space-y-4">
              <div>
                <p className="field-label">{t("thisPiece")}</p>
                <p className="font-display mt-1 text-xl">{desk.pieceTitle}</p>
                {desk.meta ? <p className="mt-1 text-sm text-ink-soft">{desk.meta}</p> : null}
              </div>
              <div>
                <p className="field-label">{t("teacherLabel")}</p>
                <p className="mt-1">{desk.teacherName}</p>
              </div>
              {desk.brief ? (
                <div>
                  <p className="field-label">{t("brief")}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{desk.brief}</p>
                </div>
              ) : null}
              {desk.tips ? <p className="text-sm leading-relaxed text-ink-soft">{desk.tips}</p> : null}
              {modeRow}
              {help}
              {noteField}
              {error ? <p className="text-sm text-danger">{error}</p> : null}
              {sendStatus}
              <button type="submit" disabled={busy || !video} aria-busy={busy} className="btn submit-send disabled:opacity-60">
                {sendLabel}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {modeRow}
          {help}
          <div>
            <p className="mb-2 text-sm font-medium">{kind === "overdub" ? t("overdub") : t("upload")}</p>
            {recorderOpen ? null : (
              <FilePicker
                accept="video/*"
                capture="environment"
                file={video}
                onFile={setVideo}
                buttonLabel={t("chooseFile")}
                changeLabel={t("changeFile")}
                size="lg"
              />
            )}
          </div>
          {recorder}
          {noteField}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {sendStatus}
          <button type="submit" disabled={busy} aria-busy={busy} className="btn disabled:opacity-60">
            {sendLabel}
          </button>
        </>
      )}
    </form>
  );
}
