/** Lightweight reachability check for a signed media URL (on demand only, never at page load). */
export async function probeMediaUrl(url: string): Promise<boolean> {
  try {
    const head = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (head.ok) return true;
  } catch {
    /* try range GET */
  }
  try {
    const range = await fetch(url, { headers: { Range: "bytes=0-0" }, cache: "no-store" });
    return range.ok || range.status === 206;
  } catch {
    return false;
  }
}