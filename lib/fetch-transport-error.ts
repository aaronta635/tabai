/** True for browser transport failures — not HTTP 4xx/5xx and not our ServiceWaitTimeout. */
export function isFetchTransportFailure(err: unknown) {
  if (
    typeof err === "object" &&
    err !== null &&
    "serviceWaitTimeout" in err &&
    (err as { serviceWaitTimeout?: boolean }).serviceWaitTimeout === true
  ) {
    return false;
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: string }).name === "AbortError"
  ) {
    return true;
  }
  if (err instanceof TypeError) {
    const msg = err.message;
    if (msg === "Load failed") return true;
    if (msg === "Failed to fetch") return true;
    if (msg === "NetworkError when attempting to fetch resource.") return true;
    if (msg === "The network connection was lost.") return true;
  }
  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    if (lower.includes("network connection was lost")) return true;
    if (lower.includes("nsurlerror") && lower.includes("cancel")) return true;
    if (lower.includes("request was cancelled") || lower.includes("request was canceled")) return true;
  }
  return false;
}