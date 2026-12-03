export function serviceWaitElapsedMs(startedAt: Date | string, now = Date.now()) {
  const start = startedAt instanceof Date ? startedAt.getTime() : Date.parse(startedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, now - start);
}

export function serviceWaitTimedOut(startedAt: Date | string, ms: number, now = Date.now()) {
  return serviceWaitElapsedMs(startedAt, now) >= ms;
}

export function remainingServiceWaitMs(startedAt: number, ms: number, now = Date.now()) {
  return Math.max(0, startedAt + ms - now);
}

export async function withServiceWait<T>(work: Promise<T>, label: string, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class ServiceWaitTimeout extends Error {
  readonly serviceWaitTimeout = true as const;

  constructor(label: string, ms: number) {
    super(`${label} timed out after ${ms}ms`);
    this.name = "ServiceWaitTimeout";
  }
}

export function isServiceWaitTimeout(err: unknown): err is ServiceWaitTimeout {
  return (
    err instanceof ServiceWaitTimeout ||
    (typeof err === "object" &&
      err !== null &&
      "serviceWaitTimeout" in err &&
      (err as { serviceWaitTimeout?: boolean }).serviceWaitTimeout === true)
  );
}

export async function fetchWithServiceWait(input: RequestInfo | URL, init: RequestInit, ms: number) {
  if (init.signal) return fetch(input, init);
  const controller = new AbortController();
  const label = typeof input === "string" ? input : input instanceof URL ? input.href : "fetch";
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ServiceWaitTimeout(label, ms);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
