"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { attachImageLoadGuard } from "@/components/student/media-load-guard";
import { MediaLoadRetry } from "@/components/student/media-load-retry";

export function PieceSheetImage({ src, className }: { src: string; className?: string }) {
  const t = useTranslations("student");
  const imgRef = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const [retryGen, setRetryGen] = useState(0);

  useEffect(() => {
    setFailed(false);
    setRetryGen(0);
  }, [src]);

  useEffect(() => {
    if (failed) return;
    const img = imgRef.current;
    if (!img) return;
    return attachImageLoadGuard(img, () => setFailed(true));
  }, [src, retryGen, failed]);

  const handleRetry = () => {
    setFailed(false);
    setRetryGen((value) => value + 1);
  };

  if (failed) {
    return <MediaLoadRetry message={t("mediaLoadFailed")} retryLabel={t("mediaLoadRetry")} onRetry={handleRetry} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={`${src}:${retryGen}`} ref={imgRef} src={src} alt="" className={className} />
  );
}