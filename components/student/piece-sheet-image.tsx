"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MediaLoadRetry } from "@/components/student/media-load-retry";

export function PieceSheetImage({ src, className }: { src: string; className?: string }) {
  const t = useTranslations("student");
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <MediaLoadRetry message={t("mediaLoadFailed")} retryLabel={t("mediaLoadRetry")} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={className} onError={() => setFailed(true)} />
  );
}