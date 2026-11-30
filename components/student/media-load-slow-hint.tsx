"use client";

import { useRouter } from "next/navigation";

export function MediaLoadSlowHint({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry?: () => void;
}) {
  const router = useRouter();
  return (
    <p className="text-sm text-ink-soft" aria-live="polite">
      {message}{" "}
      <button
        type="button"
        className="tap-target font-ui text-ink underline underline-offset-2"
        onClick={() => {
          onRetry?.();
          router.refresh();
        }}
      >
        {retryLabel}
      </button>
    </p>
  );
}