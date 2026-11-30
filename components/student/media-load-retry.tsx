"use client";

import { useRouter } from "next/navigation";

export function MediaLoadRetry({ message, retryLabel }: { message: string; retryLabel: string }) {
  const router = useRouter();
  return (
    <p className="text-sm text-ink-soft" role="status">
      {message}{" "}
      <button type="button" className="tap-target font-ui text-ink underline underline-offset-2" onClick={() => router.refresh()}>
        {retryLabel}
      </button>
    </p>
  );
}