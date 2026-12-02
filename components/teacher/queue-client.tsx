"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  approveStudent,
  markOpened,
  requestDraft,
  saveLetter,
  sendReply,
  setIssueVerdict,
} from "@/app/teacher/actions";
import { DeleteTakeButton } from "@/components/teacher/delete-take-button";
import { RevertReplyButton } from "@/components/teacher/revert-reply-button";
import { FactBars } from "@/components/teacher/fact-bars";
import { TakeAnalyzeStatus } from "@/components/teacher/take-analyze-status";
import { type AnalyzeJobView } from "@/lib/analyze-status";
import { NUDGE_MESSAGE } from "@/lib/deep-links";
import { requiredText } from "@/lib/forms";
import { formatClock, type FactVerdict, type ObservationMarker } from "@/lib/score-model";
import { API_WAIT_MS, GEMINI_DRAFT_WAIT_MS } from "@/lib/constants";
import { fetchWithServiceWait } from "@/lib/service-wait";
import { fetchTakeVideo, readTakeVideo } from "@/lib/take-video-link";

export type QueueItem = {
  id: string;
  kind: "pending" | "unanswered" | "answered" | "practice";
  studentId: string;
  studentName: string;
  pieceTitle: string;
  waitingMs: number;
  mediaId: string | null;
  videoUrl?: string | null;
  draft: string | null;
  draftAt?: string | null;
  reply: string | null;
  teacherPick: boolean;
  skipReason: string | null;
  nudgeUrl: string | null;
  submissionId: string | null;
  markers: ObservationMarker[];
  positives?: string[];
  pitchJudge?: "ok" | "weak";
  submissionKind?: "take" | "practice" | "overdub" | null;
  studentNote?: string | null;
  analyzeJob?: AnalyzeJobView | null;
};

function waitLabel(ms: number, locale: string) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  const isHours = minutes >= 60;
  const unit = isHours ? "hour" : "minute";
  const count = isHours ? Math.round(minutes / 60) : minutes;
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(count);
}

export function QueueClient({
  tab,
  labels,
  counts,
  items,
  hideTabs = false,
}: {
  tab: "unanswered" | "pending" | "answered" | "practice";
  labels: { unanswered: string; pending: string; answered: string; practice: string };
  counts: { unanswered: number; pending: number; answered: number; practice: number };
  items: QueueItem[];
  hideTabs?: boolean;
}) {
  const t = useTranslations("teacher");
  const locale = useLocale();
  const [index, setIndex] = useState(0);
  const [letter, setLetter] = useState("");
  const [highlightAt, setHighlightAt] = useState<number | null>(null);
  const [fast, setFast] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [observation, setObservation] = useState<{ itemId: string; index: number } | null>(null);
  const letterRef = useRef<HTMLTextAreaElement>(null);
  const letterDirty = useRef(false);
  const draftSince = useRef<string | null>(null);
  const verdictQueue = useRef(Promise.resolve());
  const verdictTicket = useRef<Record<number, number>>({});
  const verdictItem = useRef<string | null>(null);
  const [pending, start] = useTransition();
  const [videoState, setVideoState] = useState<{ mediaId: string | null; url: string | null }>({
    mediaId: null,
    url: null,
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [verdicts, setVerdicts] = useState<Record<number, FactVerdict>>({});
  const [draftTimedOut, setDraftTimedOut] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [marksChanged, setMarksChanged] = useState(false);

  const item = items[index] ?? null;
  const mediaId = item?.mediaId ?? null;
  const providedUrl = item?.videoUrl ?? null;
  const videoUrl = providedUrl ?? (videoState.mediaId === mediaId ? videoState.url : null);

  const factsReady =
    !item ||
    item.markers.length === 0 ||
    item.markers.every((marker) => {
      const verdict = verdicts[marker.index] ?? marker.verdict;
      return verdict != null;
    });

  const submitReply = useCallback(async (submissionId: string, text: string, moment: number | null) => {
    if (!requiredText(text)) {
      setActionError(t("replyRequired"));
      return;
    }
    const result = await sendReply({
      submissionId,
      text,
      grade: null,
      highlightStartS: moment,
      keyPoint: text,
    });
    if (result && "error" in result) {
      setActionError(
        result.error === "stale_item" ? t("staleReply") : result.error === "bad_grade" ? t("badGrade") : t("replyRequired"),
      );
      return;
    }
    setActionError(null);
    setIndex((i) => i + 1);
  }, [t]);

  useEffect(() => {
    setIndex(0);
  }, [tab, items.length]);

  useEffect(() => {
    if (!item) return;
    const next: Record<number, FactVerdict> = {};
    for (const marker of item.markers) next[marker.index] = marker.verdict ?? null;
    setVerdicts(next);
    letterDirty.current = false;
    draftSince.current = null;
    setLetter(item.draft ?? "");
    setHighlightAt(null);
    setActionError(null);
    setDrafting(false);
    setMarksChanged(false);
    if (item.submissionId && item.kind === "unanswered") {
      void Promise.resolve(markOpened(item.submissionId)).catch(() => undefined);
    }
  }, [item?.id]);

  useEffect(() => {
    if (!drafting || !item?.submissionId || item.kind !== "unanswered") return;
    let cancelled = false;
    let timer = 0;
    const tick = async () => {
      if (cancelled || letterDirty.current) return;
      try {
        const res = await fetchWithServiceWait(
          `/api/teacher/draft?submissionId=${encodeURIComponent(item.submissionId!)}`,
          {},
          API_WAIT_MS,
        );
        if (!res.ok) return;
        const latest = (await res.json()) as { text?: string | null; createdAt?: string | null };
        const since = draftSince.current;
        if (cancelled || letterDirty.current || !latest.text) return;
        if (since && latest.createdAt && latest.createdAt <= since) return;
        window.clearInterval(timer);
        setLetter(latest.text);
        setDrafting(false);
        setMarksChanged(false);
      } catch {
        // The letter stays until the next check.
      }
    };
    void tick();
    timer = window.setInterval(() => void tick(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [drafting, item?.id, item?.submissionId, item?.kind]);

  const marksNewerThanLetter = Boolean(
    item?.draftAt &&
      item.markers.some((marker) => marker.verdictAt && item.draftAt && marker.verdictAt > item.draftAt),
  );
  const canStartDraft =
    item?.kind === "unanswered" &&
    item.markers.length > 0 &&
    factsReady &&
    !drafting &&
    (!letter.trim() || marksChanged || marksNewerThanLetter);

  const draftingLetter = drafting;

  useEffect(() => {
    if (!draftingLetter) {
      setDraftTimedOut(false);
      return;
    }
    const id = window.setTimeout(() => setDraftTimedOut(true), GEMINI_DRAFT_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [draftingLetter, item?.id]);

  useEffect(() => {
    if (!mediaId || providedUrl) return;
    const cached = readTakeVideo(mediaId);
    if (cached) {
      setVideoState({ mediaId, url: cached });
      return;
    }
    let cancelled = false;
    void fetchTakeVideo(mediaId).then((url) => {
      if (!cancelled) setVideoState({ mediaId, url });
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId, providedUrl]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = fast ? 1.5 : 1;
  }, [fast, item?.id, videoUrl]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const inField = Boolean(target.closest("input,textarea,select,[contenteditable=true]"));
      const inControl = Boolean(target.closest("a,button,summary,video,audio,[role=button],[role=dialog]"));
      if (inControl || pending) return;
      if (event.code === "Space" && !inField) {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play().catch(() => undefined);
        else video.pause();
      }
      if (event.key === "e" && !inField && item?.kind === "unanswered") {
        event.preventDefault();
        queueMicrotask(() => letterRef.current?.focus());
      }
      if (event.key === "Enter" && !event.shiftKey) {
        if (inField && !event.metaKey && !event.ctrlKey) return;
        if (item?.kind === "unanswered" && item.submissionId) {
          event.preventDefault();
          start(async () => {
            await submitReply(item.submissionId!, letter, highlightAt);
          });
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, letter, highlightAt, submitReply, pending]);

  const grouped = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of items) {
      map.set(row.pieceTitle, (map.get(row.pieceTitle) ?? 0) + 1);
    }
    return map;
  }, [items]);

  return (
    <div>
      {hideTabs ? null : (
      <div className="flex gap-2 text-sm">
        {(["unanswered", "pending", "answered", "practice"] as const).map((key) => (
          <Link
            key={key}
            href={
              key === "practice"
                ? "/teacher/submissions?kind=practice"
                : key === "answered"
                  ? "/teacher/submissions?status=answered"
                  : key === "pending"
                    ? "/teacher/classes"
                    : "/teacher/submissions"
            }
            className={`rounded-full px-3 py-1 ${tab === key ? "bg-beat text-white" : "bg-cream ring-1 ring-ink/10"}`}
          >
            {labels[key]} {counts[key]}
          </Link>
        ))}
      </div>
      )}

      {!hideTabs && tab === "unanswered" && grouped.size > 0 ? (
        <p className="mt-3 text-xs text-ink-soft">
          {[...grouped.entries()].map(([title, n]) => `${title} (${n})`).join(" · ")}
        </p>
      ) : null}

      {!item ? (
        <p className="mt-10 text-ink-soft">{tab === "pending" ? t("emptyPending") : t("emptyQueue")}</p>
      ) : (
        <article className="lms-card teacher-review mt-6 p-4">
          <header className="rd-review-header flex items-start justify-between gap-3">
            <div>
              {!hideTabs ? <p className="font-display text-2xl">{item.studentName}</p> : null}
              <p className="text-sm text-ink-soft">
                {!hideTabs ? item.pieceTitle : null}
                {item.submissionKind === "overdub" ? ` · ${t("overdub")}` : item.submissionKind === "practice" ? ` · ${t("practice")}` : ""}
                {!hideTabs || item.submissionKind !== "take" ? " · " : ""}
                {waitLabel(item.waitingMs, locale)} {t("waiting")}
              </p>
            </div>
          </header>

          <div className="rd-review-player">
          {item.studentNote ? (
            <div className="mt-3">
              <p className="field-label">{t("studentNote")}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{item.studentNote}</p>
            </div>
          ) : null}

          {videoUrl ? (
            <video ref={videoRef} src={videoUrl} controls playsInline className="mt-4 w-full rounded-xl bg-black" />
          ) : (
            <p className="rd-media-empty" role="status">{item.mediaId ? "…" : "No video"}</p>
          )}

          <FactBars
            resetKey={item.id}
            markers={item.markers}
            verdicts={verdicts}
            positives={item.positives ?? []}
            judgeNote={item.pitchJudge === "weak" ? t("factCouldNotJudge") : null}
            copy={{
              help: t("factBarsHelp"),
              trueLabel: t("factTrue"),
              falseLabel: t("factFalse"),
              positives: t("factPositives"),
              reasons: {
                wrong_detection: t("factReasonDetection"),
                wrong_alignment: t("factReasonAlignment"),
                wrong_piece_model: t("factReasonPiece"),
                correct_but_skip: t("factReasonSkip"),
                unsure: t("factReasonUnsure"),
              },
            }}
            selectedIndex={observation?.itemId === item.id ? observation.index : undefined}
            seekDisabled={!videoUrl}
            onSeek={(tStart, index) => {
              const video = videoRef.current;
              if (!video) return;
              video.currentTime = tStart;
              setObservation({ itemId: item.id, index });
              void video.play().catch(() => undefined);
            }}
            onVerdict={
              item.submissionId
                ? (issueIndex, verdict) => {
                    const submissionId = item.submissionId!;
                    const itemId = item.id;
                    setVerdicts((prev) => ({ ...prev, [issueIndex]: verdict }));
                    const mine = (verdictTicket.current[issueIndex] ?? 0) + 1;
                    verdictTicket.current[issueIndex] = mine;
                    verdictItem.current = itemId;
                    verdictQueue.current = verdictQueue.current.then(async () => {
                      try {
                        const result = await setIssueVerdict({ submissionId, issueIndex, verdict });
                        if (verdictItem.current !== itemId || verdictTicket.current[issueIndex] !== mine) return;
                        if (result && "ok" in result && result.ok) setMarksChanged(true);
                      } catch {
                        if (verdictItem.current !== itemId || verdictTicket.current[issueIndex] !== mine) return;
                      }
                    });
                  }
                : undefined
            }
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" aria-pressed={fast} className="teacher-speed rounded-full border border-ink/20 px-3 py-1 text-sm" onClick={() => setFast((v) => !v)}>
              {t("speed")} {fast ? "on" : "off"}
            </button>
            {item.nudgeUrl ? (
              <a
                className="rounded-full border border-ink/20 px-3 py-1 text-sm"
                href={item.nudgeUrl}
                target="_blank"
                rel="noreferrer"
              >
                {t("nudge")}
              </a>
            ) : null}
          </div>
          {item.nudgeUrl ? <p className="mt-2 text-xs text-ink-soft">{NUDGE_MESSAGE}</p> : null}
          </div>

          {item.kind === "pending" ? (
            <button
              type="button"
              disabled={pending}
              className="mt-5 w-full rounded-xl bg-beat py-3 text-white"
              onClick={() =>
                start(async () => {
                  await approveStudent(item.studentId);
                  setIndex((i) => i + 1);
                })
              }
            >
              {t("approve")}
            </button>
          ) : null}

          {item.kind === "unanswered" ? (
            <div className="teacher-feedback mt-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="chip"
                  disabled={!videoUrl}
                  onClick={() => {
                    const video = videoRef.current;
                    if (!video) return;
                    setHighlightAt(video.currentTime || 0);
                  }}
                >
                  {t("markMoment")}
                </button>
                {item.markers.map((marker) => (
                  <button
                    key={marker.index}
                    type="button"
                    className="chip"
                    onClick={() => setHighlightAt(marker.tStart)}
                  >
                    {t("useMoment", { time: formatClock(marker.tStart) })}
                  </button>
                ))}
              </div>
              {highlightAt != null ? (
                <p className="text-sm">{t("highlightAt", { time: formatClock(highlightAt) })}</p>
              ) : null}
              {item.markers.length === 0 && item.analyzeJob !== undefined ? (
                <TakeAnalyzeStatus
                  job={item.analyzeJob}
                  copy={{
                    pending: t("analyzePending", { n: item.analyzeJob?.attempts ?? 0 }),
                    running: t("analyzeRunning", { n: item.analyzeJob?.attempts ?? 0 }),
                    failed: t("analyzeFailed"),
                    none: t("analyzeNone"),
                    doneEmpty: t("analyzeDoneEmpty"),
                    timedOut: t("analyzeTimedOut"),
                  }}
                />
              ) : null}
              {item.markers.length > 0 && !factsReady ? (
                <p className="fact-draft-wait">{t("factDraftGate")}</p>
              ) : null}
              {item.markers.length > 0 ? (
                <button
                  type="button"
                  className="btn mt-3"
                  disabled={!canStartDraft || pending}
                  onClick={() => {
                    if (!item.submissionId || !canStartDraft) return;
                    draftSince.current = item.draftAt ?? null;
                    letterDirty.current = false;
                    setDraftTimedOut(false);
                    setDrafting(true);
                    void requestDraft(item.submissionId).catch(() => setDrafting(false));
                  }}
                >
                  {t("draftLetter")}
                </button>
              ) : null}
              {draftingLetter ? (
                <div className="letter-draft">
                  <p className="fact-draft-wait">{draftTimedOut ? t("factDraftTimeout") : t("factDraftWait")}</p>
                  <div
                    className="letter-draft-track"
                    role="progressbar"
                    aria-label={t("factDraftWait")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span className="letter-draft-fill" />
                  </div>
                </div>
              ) : null}
              <label className="block">
                <span className="field-label">{t("letterLabel")}</span>
                <textarea
                  ref={letterRef}
                  value={letter}
                  onChange={(event) => {
                    letterDirty.current = true;
                    setLetter(event.target.value);
                  }}
                  rows={8}
                  className="field mt-1.5 w-full"
                />
              </label>
              {actionError ? <p className="rd-error text-sm rounded-lg p-3" role="alert">{actionError}</p> : null}
              <div className="rd-review-actions mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={pending || !letter.trim()}
                  onClick={() =>
                    start(async () => {
                      if (!item.submissionId) return;
                      const result = await saveLetter(item.submissionId, letter);
                      if (result && "error" in result) {
                        setActionError(t("replyRequired"));
                        return;
                      }
                      setActionError(null);
                      letterDirty.current = false;
                    })
                  }
                >
                  {t("saveLetter")}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="btn"
                  onClick={() =>
                    start(async () => {
                      if (!item.submissionId) return;
                      await submitReply(item.submissionId, letter, highlightAt);
                    })
                  }
                >
                  {t("send")}
                </button>
              </div>
            </div>
          ) : null}

          {item.kind === "answered" && item.reply ? (
            <p className="rd-review-letter">{item.reply}</p>
          ) : null}

          <div className="desk-actions">
            {item.kind === "answered" && item.reply && item.submissionId ? (
              <RevertReplyButton
                submissionId={item.submissionId}
                label={t("revertReply")}
                confirmLabel={t("revertReplyConfirm")}
              />
            ) : null}
            {item.submissionId ? (
              <DeleteTakeButton
                submissionId={item.submissionId}
                label={t("deleteTake")}
                confirmLabel={t("deleteTakeConfirm")}
                className="desk-action is-danger"
                afterHref={index + 1 >= items.length ? "/teacher/submissions" : undefined}
                onDeleted={() => {
                  if (index + 1 < items.length) setIndex((i) => i + 1);
                }}
              />
            ) : null}
          </div>
        </article>
      )}
    </div>
  );
}
