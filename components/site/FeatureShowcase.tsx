"use client";

import { useEffect, useRef, useState } from "react";
import { LiftText } from "@/components/site/LiftText";
import { editorialCopy } from "@/lib/site/editorial-copy";
import type { Locale } from "@/lib/site/content";

const demoFiles = {
  take: "para-your-take-live.mp4",
  feedback: "para-teachers-note-live.mp4",
  next: "para-next-try-live.mp4",
};

const pinQuery =
  "(min-width: 960px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)";

function visibleEnough(element: HTMLElement, threshold: number) {
  const { top, bottom, height } = element.getBoundingClientRect();
  return (
    height > 0 &&
    Math.min(bottom, innerHeight) - Math.max(top, 80) >= height * threshold
  );
}

export function FeatureShowcase({ locale }: { locale: Locale }) {
  const copy = editorialCopy[locale];
  const demos = copy.showcase.demos.map((demo) => ({
    ...demo,
    src: `/brand/para/demos/${demoFiles[demo.id]}`,
    poster: `/brand/para/demos/${demo.id}-poster.webp`,
  }));
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const manualPause = useRef(new Set<number>());
  const [pinned, setPinned] = useState(false);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [error, setError] = useState<number | null>(null);
  const [nativeControls, setNativeControls] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  useEffect(() => {
    const display = matchMedia(pinQuery);
    const sync = () => setPinned(display.matches);
    sync();
    display.addEventListener("change", sync);
    return () => display.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!pinned || !track.current || !stage.current) return;
    const rail = track.current;
    const panel = stage.current;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top: railTop, bottom: railBottom } = rail.getBoundingClientRect();
      const progress = Math.max(
        0,
        Math.min(1, 1 - railTop / (innerHeight * 0.45)),
      );
      const eased = progress * progress * (3 - 2 * progress);
      panel.style.setProperty("--ed-expand", eased.toFixed(4));
      const panelHeight = panel.offsetHeight;
      // Fragment navigation can land within a CSS pixel of the rail boundary.
      panel.toggleAttribute(
        "data-fullscreen",
        railTop <= 1 && railBottom >= panelHeight - 1,
      );
      const top = parseFloat(getComputedStyle(panel).top);
      const travel = rail.offsetHeight - panelHeight;
      if (travel > 0) {
        const index = Math.floor(((top - railTop) / travel) * demos.length);
        setActive(Math.max(0, Math.min(demos.length - 1, index)));
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const size = new ResizeObserver(schedule);
    size.observe(rail);
    size.observe(panel);
    update();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      size.disconnect();
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      panel.style.removeProperty("--ed-expand");
      panel.removeAttribute("data-fullscreen");
    };
  }, [pinned, demos.length]);

  useEffect(() => {
    const panel = stage.current;
    if (!panel) return;
    const clips = videos.current.filter((video) => video !== null);
    const sync = () => {
      for (const [index, video] of clips.entries()) {
        if (
          document.hidden ||
          (pinned && index !== active) ||
          !visibleEnough(pinned ? panel : video, pinned ? 0.55 : 0.2)
        ) {
          video.pause();
          continue;
        }
        if (pinned && !manualPause.current.has(index) && video.paused) {
          startVideo(video, () => setError(index));
        }
      }
    };
    const observer = new IntersectionObserver(sync, {
      rootMargin: "-80px 0px 0px",
      threshold: [0, 0.2, 0.55, 1],
    });
    (pinned ? [panel] : clips).forEach((element) => observer.observe(element));
    document.addEventListener("visibilitychange", sync);
    if (!pinned) clips.forEach((video) => video.pause());
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      clips.forEach((video) => video.pause());
    };
  }, [active, pinned]);

  function goToChapter(index: number) {
    const rail = track.current;
    const panel = stage.current;
    if (!rail || !panel) return;
    const travel = rail.offsetHeight - panel.offsetHeight;
    const stickyTop = parseFloat(getComputedStyle(panel).top);
    scrollBy({
      top:
        rail.getBoundingClientRect().top -
        stickyTop +
        travel * ((index + 0.2) / demos.length),
      behavior: "smooth",
    });
  }

  function toggle(index: number) {
    const video = videos.current[index];
    if (!video) return;
    if (!video.paused) {
      manualPause.current.add(index);
      video.pause();
    } else {
      manualPause.current.delete(index);
      setError(null);
      startVideo(video, () => setError(index));
    }
  }

  function openPlayer(index: number) {
    const video = videos.current[index];
    if (!video) return;
    setNativeControls((previous) => new Set(previous).add(index));
    setError(null);
    startVideo(video, () => setError(index));
    requestAnimationFrame(() => video.focus({ preventScroll: true }));
  }

  function playback(index: number) {
    const demo = demos[index];
    const label =
      pinned && playing === index ? copy.demo.pause : copy.demo.play;
    const keyboardOnly = pinned && error !== index;
    if (!pinned && nativeControls.has(index) && error !== index) return null;
    return (
      <div
        className={
          keyboardOnly
            ? "ed-demo-controls ed-demo-keyboard"
            : "ed-demo-controls"
        }
      >
        <button
          type="button"
          aria-controls={`demo-${demo.id}`}
          aria-label={`${label} · ${demo.title}`}
          onClick={() => (pinned ? toggle(index) : openPlayer(index))}
        >
          <span aria-hidden="true">
            {pinned && playing === index ? "Ⅱ" : "▶"}
          </span>
          {!keyboardOnly ? label : null}
        </button>
        {error === index ? (
          <p className="ed-demo-error" role="status">
            {copy.demo.playbackPaused}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <section
      id="how-it-works"
      className="ed-story"
      aria-label={copy.showcase.label}
    >
      <noscript>
        <style>{".ed-demo-controls { display: none; }"}</style>
      </noscript>
      <div
        ref={track}
        className="ed-story-track"
        data-pinned={pinned || undefined}
      >
        <div ref={stage} className="ed-story-stage">
          <div className="ed-story-surface" aria-hidden="true">
            <div className="ed-pointer-glow ed-story-glow">
              <span className="ed-glow-ripple" />
            </div>
          </div>
          <div className="ed-story-deck">
            {demos.map((demo, index) => {
              const hidden = pinned && index !== active;
              return (
                <article
                  key={demo.id}
                  className="ed-story-chapter"
                  data-chapter={demo.id}
                  data-active={index === active}
                  inert={hidden || undefined}
                  aria-hidden={hidden || undefined}
                  aria-labelledby={`chapter-${demo.id}`}
                >
                  <div className="ed-chapter-copy">
                    <p className="ed-chapter-number">
                      0{index + 1} <span>/ 0{demos.length}</span>
                    </p>
                    <h2 id={`chapter-${demo.id}`}>
                      <LiftText text={demo.title} />
                    </h2>
                    <p className="ed-chapter-summary">
                      <LiftText text={demo.copy} />
                    </p>
                  </div>
                  <figure className="ed-demo">
                    <div className="ed-demo-viewport">
                      <img
                        src={demo.poster}
                        width={1440}
                        height={1080}
                        alt=""
                        decoding="async"
                      />
                      <video
                        ref={(node) => {
                          videos.current[index] = node;
                        }}
                        id={`demo-${demo.id}`}
                        width={1440}
                        height={1080}
                        poster={demo.poster}
                        data-src={demo.src}
                        preload="none"
                        muted
                        controls={
                          !pinned &&
                          nativeControls.has(index) &&
                          error !== index
                        }
                        tabIndex={
                          !pinned &&
                          nativeControls.has(index) &&
                          error !== index
                            ? 0
                            : undefined
                        }
                        playsInline
                        loop
                        aria-label={demo.title}
                        aria-describedby={`description-${demo.id}`}
                        onLoadStart={(event) => {
                          delete event.currentTarget.dataset.ready;
                        }}
                        onLoadedData={(event) => {
                          event.currentTarget.dataset.ready = "true";
                        }}
                        onPlaying={(event) => {
                          event.currentTarget.dataset.ready = "true";
                          setError((current) =>
                            current === index ? null : current,
                          );
                        }}
                        onPlay={(event) => {
                          if (document.hidden || (pinned && index !== active)) {
                            event.currentTarget.pause();
                            return;
                          }
                          videos.current.forEach((other) => {
                            if (other !== event.currentTarget) other?.pause();
                          });
                          setPlaying(index);
                        }}
                        onPause={() =>
                          setPlaying((current) =>
                            current === index ? null : current,
                          )
                        }
                        onError={(event) => {
                          delete event.currentTarget.dataset.ready;
                          setError(index);
                        }}
                      />
                    </div>
                    <figcaption>
                      <span>{copy.demo.exampleLabel}</span>
                      <p id={`description-${demo.id}`} className="sr-only">
                        {demo.description}
                      </p>
                      {!pinned ? playback(index) : null}
                      <noscript>
                        <a href={demo.src}>{copy.demo.play}</a>
                      </noscript>
                    </figcaption>
                  </figure>
                </article>
              );
            })}
          </div>
          {pinned ? (
            <div className="ed-stage-controls">
              <div className="ed-stage-progress">
                {demos.map((demo, index) => (
                  <button
                    key={demo.id}
                    type="button"
                    aria-label={`0${index + 1} · ${demo.title}`}
                    aria-current={index === active ? "step" : undefined}
                    onClick={() => goToChapter(index)}
                  />
                ))}
              </div>
              {playback(active)}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function startVideo(video: HTMLVideoElement, onFailure?: () => void) {
  if (!video.getAttribute("src") || video.error) video.src = video.dataset.src!;
  video.play().catch((error) => {
    if (!(error instanceof DOMException && error.name === "AbortError"))
      onFailure?.();
  });
}
