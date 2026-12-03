"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LiftText, LiftWord, liftTextParts } from "@/components/site/LiftText";

type Frame = {
  phrase: number;
  count: number;
  caret: "typing" | "blink" | "rest";
};
const initialFrame: Frame = { phrase: 0, count: Infinity, caret: "rest" };

export function TypingHeadline({
  headline,
  lead,
  endings,
  locale,
}: {
  headline: string;
  lead: string;
  endings: readonly [string, string];
  locale: string;
}) {
  const phrases = useMemo(() => {
    const segmenter =
      typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter(locale, { granularity: "grapheme" })
        : null;
    return endings.map((text) => {
      let offset = 0;
      const parts = liftTextParts(text).map((part) => {
        const letters = segmenter
          ? Array.from(segmenter.segment(part), ({ segment }) => segment)
          : Array.from(part.normalize("NFC"));
        const start = offset;
        offset += letters.length;
        return { part, letters, start };
      });
      return { parts, letters: parts.flatMap(({ letters }) => letters) };
    });
  }, [endings, locale]);
  const heading = useRef<HTMLHeadingElement>(null);
  const [frame, setFrame] = useState(initialFrame);
  const [paused, setPaused] = useState(false);
  const animationLabel =
    locale === "vi"
      ? paused
        ? "Tiếp tục hoạt ảnh tiêu đề"
        : "Tạm dừng hoạt ảnh tiêu đề"
      : paused
        ? "Resume headline animation"
        : "Pause headline animation";

  useEffect(() => {
    const target = heading.current;
    if (!target) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sequence: { delay: number; frame: Frame }[] = [];
    for (const [from, to] of [
      [0, 1],
      [1, 0],
    ]) {
      const first = phrases[from].letters;
      const next = phrases[to].letters;
      for (let count = first.length - 1; count >= 0; count--) {
        sequence.push({
          delay: count === first.length - 1 ? 1600 : 28,
          frame: { phrase: from, count, caret: "typing" },
        });
      }
      for (let count = 1; count <= next.length; count++) {
        sequence.push({
          delay: count === 1 ? 75 : next[count - 1] === " " ? 57 : 38,
          frame: {
            phrase: to,
            count,
            caret: count === next.length ? "blink" : "typing",
          },
        });
      }
    }

    let position = 0;
    let visible = false;
    let timer: ReturnType<typeof setTimeout>;

    function advance() {
      const step = sequence[position];
      timer = setTimeout(() => {
        setFrame(step.frame);
        position = (position + 1) % sequence.length;
        advance();
      }, step.delay);
    }

    function sync() {
      clearTimeout(timer);
      if (motion.matches || paused) {
        position = 0;
        setFrame(initialFrame);
      } else if (visible && !document.hidden) {
        advance();
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(target);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [paused, phrases]);

  return (
    <>
      <h1 id="ed-title" ref={heading}>
        <span className="sr-only">{headline}</span>
        <span className="ed-title-variants" aria-hidden="true">
          <span>
            <LiftText text={lead} />
          </span>
          <span className="ed-title-endings">
            {phrases.map(({ letters, parts }, phrase) => {
              const active = frame.phrase === phrase;
              const count = Math.min(frame.count, letters.length);
              return (
                <span
                  key={endings[phrase]}
                  className="ed-title-typed"
                  data-phrase-active={active}
                  data-visible={active ? count : undefined}
                  data-caret={active ? frame.caret : undefined}
                >
                  <span
                    className="ed-title-glyph"
                    data-cursor={(active && count === 0) || undefined}
                  />
                  {parts.map(({ part, letters: glyphs, start }) => {
                    const characters = glyphs.map((letter, index) => {
                      const position = start + index;
                      return (
                        <span
                          key={position}
                          className="ed-title-glyph"
                          data-untyped={!active || position >= count || undefined}
                          data-cursor={
                            (active && position === count - 1) || undefined
                          }
                        >
                          {letter}
                        </span>
                      );
                    });
                    return part.trim() ? (
                      <LiftWord key={start} hidden={!active || start >= count}>
                        {characters}
                      </LiftWord>
                    ) : characters;
                  })}
                </span>
              );
            })}
          </span>
        </span>
      </h1>
      <button
        type="button"
        className="ed-headline-control"
        onClick={() => setPaused(!paused)}
      >
        {animationLabel}
      </button>
    </>
  );
}
