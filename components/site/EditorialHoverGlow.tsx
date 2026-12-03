"use client";

import { useEffect, useRef } from "react";

const hoverQuery =
  "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";

type Pointer = { x: number; y: number };

function smoothstep(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function distanceToBox(point: Pointer, box: DOMRect) {
  return Math.hypot(
    Math.max(box.left - point.x, point.x - box.right, 0),
    Math.max(box.top - point.y, point.y - box.bottom, 0),
  );
}

function easeOpacity(current: number, target: number, amount: number) {
  const next = current + (target - current) * amount;
  return Math.abs(next - target) < 0.003 ? target : next;
}

export function EditorialHoverGlow() {
  const glow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spot = glow.current;
    const root = spot?.closest(".para-editorial");
    const opening = root?.querySelector(".ed-opening");
    const stage = root?.querySelector(".ed-story-stage");
    const stageLight = stage?.querySelector<HTMLElement>(".ed-story-glow");
    const track = stage?.closest(".ed-story-track");
    if (!spot || !root || !opening || !stage || !stageLight || !track) return;

    const header = root.closest(".para-site")?.querySelector(".ed-header");
    const preference = matchMedia(hoverQuery);
    const words = root.querySelectorAll<HTMLElement>(".ed-lift-word");
    const demoFrames = stage.querySelectorAll<HTMLElement>(".ed-demo-viewport");
    const spots = [spot, stageLight];
    const ripples = root.querySelectorAll<HTMLElement>(".ed-glow-ripple");
    const chapters = Array.from(
      stage.querySelectorAll<HTMLElement>(".ed-story-chapter"),
    );
    let raisedWords = new Map<HTMLElement, number>();
    let textPositionChanged = false;
    let pointer: Pointer | undefined;
    let x = 0;
    let y = 0;
    let coralOpacity = 0;
    let stageOpacity = 0;
    let rippleEnergy = 0;
    let frame = 0;
    let previousTime = 0;
    let settleTimer: ReturnType<typeof setTimeout>;

    const updateTextLift = (point?: Pointer, stageIntensity = 0) => {
      const next = new Map<HTMLElement, number>();
      if (point) {
        // A word's box stays in place while its visible face lifts.
        for (const word of words) {
          if (word.hasAttribute("data-lift-hidden") || word.closest("[inert]")) {
            continue;
          }
          const strength = stage.contains(word) ? stageIntensity : 1;
          if (!strength) continue;
          const { left, right, top, bottom, height } =
            word.getBoundingClientRect();
          const dx = Math.max(left - point.x, point.x - right, 0);
          const dy = Math.max(top - point.y, point.y - bottom, 0);
          const distance = Math.hypot(
            dx / Math.max(23, height * 0.85),
            dy / Math.max(9, height * 0.23),
          );
          const lift =
            Math.round((1 - smoothstep(distance)) * strength * 100) / 100;
          if (lift) next.set(word, lift);
        }
      }

      for (const word of raisedWords.keys()) {
        if (!next.has(word)) word.style.removeProperty("--ed-word-lift");
      }
      for (const [word, lift] of next) {
        if (raisedWords.get(word) !== lift) {
          word.style.setProperty("--ed-word-lift", String(lift));
        }
      }
      raisedWords = next;
    };

    const setStagePalette = (chapter: HTMLElement | undefined) => {
      const palette = chapter?.dataset.chapter;
      if (palette && palette !== stageLight.dataset.palette) {
        stageLight.dataset.palette = palette;
      }
    };

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    const paint = (time: number) => {
      frame = 0;
      const { top, bottom } = opening.getBoundingClientRect();
      const stageBox = stage.getBoundingClientRect();
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      let coralTarget = 0;
      let stageTarget = 0;

      if (pointer) {
        const belowHeader = smoothstep((pointer.y - headerBottom) / 64);
        coralTarget =
          smoothstep((pointer.y - Math.max(top, headerBottom)) / 64) *
          (1 - smoothstep((pointer.y - bottom + 60) / 260));

        // Let both lights reach the seam. The dark surface clips its own glow.
        stageTarget =
          belowHeader *
          smoothstep((pointer.y - stageBox.top + 34) / 142) *
          (1 - smoothstep((pointer.y - stageBox.bottom + 54) / 80));
        if (stageTarget) {
          if (!track.hasAttribute("data-pinned")) {
            // Stacked chapters on short screens use the colour nearest the pointer.
            let nearest: HTMLElement | undefined;
            let distance = Infinity;
            for (const chapter of chapters) {
              const candidate = distanceToBox(
                pointer,
                chapter.getBoundingClientRect(),
              );
              if (candidate < distance) {
                nearest = chapter;
                distance = candidate;
              }
            }
            setStagePalette(nearest);
          }

          let clearance = 68;
          for (const demo of demoFrames) {
            if (demo.closest("[inert]")) continue;
            clearance = Math.min(
              clearance,
              distanceToBox(pointer, demo.getBoundingClientRect()),
            );
          }
          stageTarget *= smoothstep(clearance / 68);
        }
      }

      if (textPositionChanged) {
        textPositionChanged = false;
        updateTextLift(
          coralTarget || stageTarget ? pointer : undefined,
          stageTarget,
        );
      }

      if (
        !coralOpacity &&
        !stageOpacity &&
        !coralTarget &&
        !stageTarget &&
        !rippleEnergy
      ) {
        previousTime = 0;
        return;
      }

      const elapsed = Math.min(48, previousTime ? time - previousTime : 16);
      previousTime = time;
      const positionEase = 1 - Math.exp(-elapsed / 55);
      const opacityEase = 1 - Math.exp(-elapsed / 85);

      if (pointer) {
        const visible = coralOpacity || stageOpacity;
        x = visible ? x + (pointer.x - x) * positionEase : pointer.x;
        y = visible ? y + (pointer.y - y) * positionEase : pointer.y;
      }

      coralOpacity = easeOpacity(coralOpacity, coralTarget, opacityEase);
      stageOpacity = easeOpacity(stageOpacity, stageTarget, opacityEase);

      spot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      spot.style.opacity = String(coralOpacity);
      stageLight.style.transform = `translate3d(${x - stageBox.left}px, ${y - stageBox.top}px, 0) translate(-50%, -50%)`;
      stageLight.style.opacity = String(stageOpacity);

      const lagX = pointer ? x - pointer.x : 0;
      const lagY = pointer ? y - pointer.y : 0;
      const rippleTarget =
        (coralTarget || stageTarget) && spot.hasAttribute("data-lifting")
          ? Math.min(1, 0.24 + Math.hypot(lagX, lagY) / 100)
          : 0;
      rippleEnergy = easeOpacity(
        rippleEnergy,
        rippleTarget,
        1 - Math.exp(-elapsed / 115),
      );

      const phase = time / 235;
      // Lag leaves a ripple behind the pointer, while the changing shape softens its edge.
      const driftX =
        Math.max(-36, Math.min(36, lagX * 0.34)) +
        Math.sin(phase) * 16 * rippleEnergy;
      const driftY =
        Math.max(-36, Math.min(36, lagY * 0.34)) +
        Math.cos(phase * 0.78) * 18 * rippleEnergy;
      const tilt = Math.sin(phase * 0.62) * 28 * rippleEnergy;
      const swellX = 1 + Math.sin(phase) * 0.15 * rippleEnergy;
      const swellY = 1 + Math.cos(phase) * 0.18 * rippleEnergy;
      const rippleTransform = `translate3d(${driftX}px, ${driftY}px, 0) rotate(${tilt}deg) scale(${swellX}, ${swellY})`;
      for (const ripple of ripples) {
        ripple.style.transform = rippleTransform;
        ripple.style.opacity = String(rippleEnergy);
      }

      if (
        coralOpacity !== coralTarget ||
        rippleEnergy > 0 ||
        rippleTarget > 0 ||
        stageOpacity !== stageTarget ||
        ((coralOpacity || stageOpacity) &&
          pointer &&
          Math.hypot(pointer.x - x, pointer.y - y) > 0.5)
      ) {
        schedule();
      } else {
        previousTime = 0;
      }
    };

    const settle = () => {
      clearTimeout(settleTimer);
      for (const light of spots) light.removeAttribute("data-lifting");
      textPositionChanged = false;
      updateTextLift();
    };

    const dismiss = () => {
      pointer = undefined;
      settle();
      if (coralOpacity || stageOpacity || rippleEnergy) schedule();
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !preference.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      textPositionChanged = true;
      clearTimeout(settleTimer);
      for (const light of spots) light.toggleAttribute("data-lifting", true);
      settleTimer = setTimeout(settle, 180);
      schedule();
    };
    const leave = (event: PointerEvent) => {
      if (!event.relatedTarget) dismiss();
    };
    const viewportChanged = () => {
      if (!pointer) return;
      textPositionChanged = spot.hasAttribute("data-lifting");
      schedule();
    };
    const reset = () => {
      settle();
      cancelAnimationFrame(frame);
      pointer = undefined;
      coralOpacity = 0;
      stageOpacity = 0;
      rippleEnergy = 0;
      frame = 0;
      previousTime = 0;
      for (const light of [...spots, ...ripples]) {
        light.style.removeProperty("opacity");
      }
    };

    const chapterChanged = () => {
      if (track.hasAttribute("data-pinned")) {
        setStagePalette(
          chapters.find((chapter) => chapter.dataset.active === "true"),
        );
      }
      viewportChanged();
    };
    const chapterChanges = new MutationObserver(chapterChanged);
    chapterChanges.observe(track, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-active", "data-pinned"],
    });
    chapterChanged();
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerout", leave, { passive: true });
    window.addEventListener("blur", dismiss);
    window.addEventListener("scroll", viewportChanged, { passive: true });
    window.addEventListener("resize", viewportChanged);
    document.addEventListener("visibilitychange", reset);
    preference.addEventListener("change", reset);
    return () => {
      reset();
      chapterChanges.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("scroll", viewportChanged);
      window.removeEventListener("resize", viewportChanged);
      document.removeEventListener("visibilitychange", reset);
      preference.removeEventListener("change", reset);
    };
  }, []);

  return (
    <div className="ed-opening-hover" aria-hidden="true">
      <div ref={glow} className="ed-pointer-glow ed-opening-glow">
        <span className="ed-glow-ripple" />
      </div>
    </div>
  );
}
