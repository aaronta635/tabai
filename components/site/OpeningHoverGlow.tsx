"use client";

import { useEffect, useRef } from "react";

const hoverQuery =
  "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";

export function OpeningHoverGlow() {
  const glow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spot = glow.current;
    const opening = spot?.closest<HTMLElement>(".ed-opening");
    if (!spot || !opening) return;

    const preference = matchMedia(hoverQuery);
    let pointer: { x: number; y: number } | undefined;
    let frame = 0;

    const paint = () => {
      frame = 0;
      if (!pointer) return;
      const bounds = opening.getBoundingClientRect();
      const x = pointer.x - bounds.left;
      const y = pointer.y - bounds.top;
      const inside = x >= 0 && x < bounds.width && y >= 0 && y < bounds.height;
      spot.toggleAttribute("data-active", inside);
      if (inside) {
        spot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
    };

    function schedule() {
      if (pointer && !frame) frame = requestAnimationFrame(paint);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !preference.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      schedule();
    }

    const clear = () => {
      pointer = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      spot.removeAttribute("data-active");
    };

    opening.addEventListener("pointermove", move, { passive: true });
    opening.addEventListener("pointerleave", clear);
    window.addEventListener("scroll", schedule, { passive: true });
    preference.addEventListener("change", clear);
    return () => {
      clear();
      opening.removeEventListener("pointermove", move);
      opening.removeEventListener("pointerleave", clear);
      window.removeEventListener("scroll", schedule);
      preference.removeEventListener("change", clear);
    };
  }, []);

  return (
    <div className="ed-opening-hover" aria-hidden="true">
      <div ref={glow} className="ed-opening-glow" />
    </div>
  );
}
