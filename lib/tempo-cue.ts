export const TEMPO_FAST_RATIO = 0.12;

export type TempoLocale = "vi" | "en";

export function tempoNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

export type TempoDirection = "fast" | "slow";

export function tempoMismatch(
  referenceBpm: number | null,
  takeBpm: number | null,
): TempoDirection | null {
  if (referenceBpm == null || takeBpm == null) return null;
  const ratio = (takeBpm - referenceBpm) / referenceBpm;
  if (ratio > TEMPO_FAST_RATIO) return "fast";
  if (ratio < -TEMPO_FAST_RATIO) return "slow";
  return null;
}

export function tempoTargetLabel(referenceBpm: number, locale: TempoLocale) {
  const piece = Math.round(referenceBpm);
  if (locale === "en") return `target · ${piece} bpm`;
  return `mục tiêu · ${piece} bpm`;
}

export function tempoObservedLabel(takeBpm: number, direction: TempoDirection, locale: TempoLocale) {
  const take = Math.round(takeBpm);
  if (locale === "en") {
    return direction === "fast" ? `too fast · ${take} bpm` : `too slow · ${take} bpm`;
  }
  return direction === "fast" ? `quá nhanh · ${take} bpm` : `quá chậm · ${take} bpm`;
}

/**
 * Draft letter line. Slow students are only asked to speed up when the piece allows it.
 */
export function tempoCue(
  referenceBpm: number | null,
  takeBpm: number | null,
  locale: TempoLocale = "vi",
  options: { allowFaster?: boolean } = {},
) {
  if (referenceBpm == null || takeBpm == null) return null;
  const direction = tempoMismatch(referenceBpm, takeBpm);
  const piece = Math.round(referenceBpm);
  const take = Math.round(takeBpm);
  if (direction === "fast") {
    return locale === "en"
      ? `Tempo: the take is about ${take} bpm and the target is about ${piece} bpm. Tell the student to slow down.`
      : `Tempo: take khoảng ${take} bpm, mục tiêu khoảng ${piece} bpm. Viết "đánh chậm lại".`;
  }
  if (direction === "slow" && options.allowFaster) {
    return locale === "en"
      ? `Tempo: the take is about ${take} bpm and the target is about ${piece} bpm. Tell the student to play faster.`
      : `Tempo: take khoảng ${take} bpm, mục tiêu khoảng ${piece} bpm. Viết "đánh nhanh hơn".`;
  }
  return null;
}

/** Practice pitch overlay: show both fast and slow tempo misses. */
export function tempoPracticeCue(
  referenceBpm: number | null,
  takeBpm: number | null,
  locale: TempoLocale = "vi",
): string | null {
  const direction = tempoMismatch(referenceBpm, takeBpm);
  if (!direction) return null;
  const piece = Math.round(referenceBpm ?? 0);
  const take = Math.round(takeBpm ?? 0);
  if (direction === "fast") {
    return locale === "en"
      ? `Tempo: about ${take} bpm vs target ${piece} bpm — play slower.`
      : `Nhịp: khoảng ${take} bpm, mục tiêu ${piece} bpm — đánh chậm lại.`;
  }
  return locale === "en"
    ? `Tempo: about ${take} bpm vs target ${piece} bpm — play faster.`
    : `Nhịp: khoảng ${take} bpm, mục tiêu ${piece} bpm — đánh nhanh hơn.`;
}
