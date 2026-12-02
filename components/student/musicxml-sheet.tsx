"use client";

import { useEffect, useRef, useState } from "react";
import type * as AlphaTab from "@coderline/alphatab";

export function MusicXmlSheet({ sheetUrl, openSheet }: { sheetUrl: string; openSheet: string }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const scroller = scrollerRef.current;
    if (!host || !scroller || failed) return;

    const request = new AbortController();
    let disposed = false;
    let api: AlphaTab.AlphaTabApi | null = null;

    void Promise.all([import("@coderline/alphatab"), fetch(sheetUrl, { signal: request.signal })])
      .then(async ([alphaTab, response]) => {
        if (!response.ok) throw new Error(`Score request failed (${response.status})`);
        const score = await response.arrayBuffer();
        if (disposed) return;
        const settings = new alphaTab.Settings();
        settings.core.useWorkers = false;
        settings.core.fontDirectory = "/alphatab/font/";
        settings.player.playerMode = alphaTab.PlayerMode.Disabled;
        settings.player.scrollElement = scroller;
        const instance = new alphaTab.AlphaTabApi(host, settings);
        api = instance;
        let sawScore = false;
        instance.scoreLoaded.on(() => {
          sawScore = true;
        });
        instance.error.on(() => {
          if (!disposed && !sawScore) setFailed(true);
        });
        instance.load(score);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });

    return () => {
      disposed = true;
      request.abort();
      api?.destroy();
    };
  }, [failed, sheetUrl]);

  if (failed) {
    return (
      <a href={sheetUrl} target="_blank" rel="noreferrer" className="text-sm underline">
        {openSheet}
      </a>
    );
  }

  return (
    <div ref={scrollerRef} className="synced-sheet max-h-96 w-full overflow-auto rounded-2xl bg-white">
      <div ref={hostRef} />
    </div>
  );
}
