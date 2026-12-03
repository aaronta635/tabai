export const FAILED_UPLOAD_REPORT_LIMIT = 12;
export const FAILED_UPLOAD_REPORT_WINDOW_MS = 60_000;

const buckets = new Map<string, number[]>();

export function allowFailedUploadReport(studentId: string, now = Date.now()) {
  const windowStart = now - FAILED_UPLOAD_REPORT_WINDOW_MS;
  const recent = (buckets.get(studentId) ?? []).filter((at) => at > windowStart);
  if (recent.length >= FAILED_UPLOAD_REPORT_LIMIT) {
    buckets.set(studentId, recent);
    return false;
  }
  recent.push(now);
  buckets.set(studentId, recent);
  return true;
}

export function resetFailedUploadReports() {
  buckets.clear();
}