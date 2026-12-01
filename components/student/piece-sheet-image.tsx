"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { attachImageLoadGuard } from "@/components/student/media-load-guard";
import { MediaLoadRetry } from "@/components/student/media-load-retry";
import { MediaLoadSlowHint } from "@/components/student/media-load-slow-hint";

export function PieceSheetImage({ src, className }: { src: string; className?: string }) {
  const t = useTranslations("student");
  const imgRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [retryGen, setRetryGen] = useState(0);
  const selfReloadRef = useRef(false);

  useEffect(() => {
    setFailed(false);
    setSlowHint(false);
    setRetryGen(0);
  }, [src]);

  const guardOptions = {
    shouldIgnoreRetryNoise: () => selfReloadRef.current,
    onLoadStarted: () => {
      selfReloadRef.current = false;
    },
  };

  useEffect(() => {
    if (failed) return;
    const img = imgRef.current;
    if (!img) return;
    return attachImageLoadGuard(
      img,
      {
        onHardFail: () => {
          setSlowHint(false);
          setFailed(true);
        },
        onSlowLoad: () => setSlowHint(true),
        onSlowClear: () => setSlowHint(false),
      },
      undefined,
      guardOptions,
    );
  }, [src, retryGen, failed]);

  const handleRetry = () => {
    selfReloadRef.current = true;
    setFailed(false);
    setSlowHint(false);
    setRetryGen((value) => value + 1);
  };

  if (failed) {
    return <MediaLoadRetry message={t("mediaLoadFailed")} retryLabel={t("mediaLoadRetry")} onRetry={handleRetry} />;
  }

  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={`${src}:${retryGen}`} ref={imgRef} src={src} alt="" className={className} onLoad={() => setSlowHint(false)} />
      {slowHint ? (
        <div className="mt-2">
          <MediaLoadSlowHint message={t("mediaLoadSlow")} retryLabel={t("mediaLoadRetry")} onRetry={handleRetry} />
        </div>
      ) : null}
    </div>
  );
}