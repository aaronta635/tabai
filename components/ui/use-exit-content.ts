"use client";

import { useEffect, useState } from "react";

/** Keep the closing surface visible while its caller releases focus and interaction. */
export function useExitContent<T>(content: T | null) {
  const [previous, setPrevious] = useState(content);
  useEffect(() => {
    if (content !== null || !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
      setPrevious(content);
      return;
    }
    const timer = window.setTimeout(() => setPrevious(null), 210);
    return () => window.clearTimeout(timer);
  }, [content]);
  return content ?? previous;
}
