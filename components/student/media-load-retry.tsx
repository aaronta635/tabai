"use client";

import { useRouter } from "next/navigation";

export function MediaLoadRetry({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  /** Clears local error state and remounts media before a server refresh. */
  onRetry?: () => void;
}) {
  const router = useRouter();
  return (
    <p className="text-sm text-ink-soft" role="status">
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