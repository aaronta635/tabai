"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MediaLoadRetry } from "@/components/student/media-load-retry";

export function PieceSheetImage({ src, className }: { src: string; className?: string }) {
  const t = useTranslations("student");
  const [failed, setFailed] = useState(false);
  const [retryGen, setRetryGen] = useState(0);

  useEffect(() => {
    setFailed(false);
    setRetryGen(0);
  }, [src]);

  const handleRetry = () => {
    setFailed(false);
    setRetryGen((value) => value + 1);
  };

  if (failed) {
    return <MediaLoadRetry message={t("mediaLoadFailed")} retryLabel={t("mediaLoadRetry")} onRetry={handleRetry} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={`${src}:${retryGen}`} src={src} alt="" className={className} onError={() => setFailed(true)} />
  );
}