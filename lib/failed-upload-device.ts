/** Device family only — never store the full user agent in alerts or the database. */
export function deviceFamilyFromUserAgent(userAgent: string | null | undefined): string {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "unknown";
  const lower = ua.toLowerCase();
  if (lower.includes("iphone") || lower.includes("ipad") || lower.includes("ipod")) return "ios";
  if (lower.includes("android")) return "android";
  if (lower.includes("windows")) return "windows";
  if (lower.includes("macintosh") || lower.includes("mac os")) return "mac";
  if (lower.includes("linux") || lower.includes("cros")) return "linux";
  return "other";
}