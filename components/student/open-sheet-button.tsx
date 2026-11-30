"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MediaLoadRetry } from "@/components/student/media-load-retry";
import { probeMediaUrl } from "@/lib/media-url-reachable";

export function OpenSheetButton({ sheetUrl, label }: { sheetUrl: string; label: string }) {
  const t = useTranslations("student");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (failed) {
    return <MediaLoadRetry message={t("mediaLoadFailed")} retryLabel={t("mediaLoadRetry")} />;
  }

  return (
    <button
      type="button"
      className="btn btn-quiet tap-target self-center"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const ok = await probeMediaUrl(sheetUrl);
          if (ok) {
            window.open(sheetUrl, "_blank", "noopener,noreferrer");
          } else {
            setFailed(true);
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      {label}
    </button>
  );
}