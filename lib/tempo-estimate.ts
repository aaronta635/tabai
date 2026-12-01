/** Pick a single tempo (BPM) when onset spacing and librosa beat disagree (e.g. half/double time). */

export function tempoHarmonics(bpm: number): number[] {
  if (!Number.isFinite(bpm) || bpm <= 0) return [];
  const out = new Set<number>();
  for (const factor of [1, 0.5, 2]) {
    const value = bpm * factor;
    if (value >= 30 && value <= 260) out.add(Math.round(value * 100) / 100);
  }
  return [...out];
}

function nearestToReference(candidates: number[], referenceBpm: number): number | null {
  if (candidates.length === 0) return null;
  let best = candidates[0];
  let bestErr = Math.abs(best - referenceBpm) / referenceBpm;
  for (const value of candidates.slice(1)) {
    const err = Math.abs(value - referenceBpm) / referenceBpm;
    if (err < bestErr) {
      best = value;
      bestErr = err;
    }
  }
  return best;
}

/**
 * Prefer onset IOI when librosa beat runs at 2× on a slow take. When both trackers agree,
 * average them. With a score target, only octave-shift when the primary estimate is far off.
 */
export function resolveTempoBpm(input: {
  onsetBpm: number | null;
  beatBpm: number | null;
  referenceBpm: number | null;
}): number | null {
  const { onsetBpm, beatBpm, referenceBpm } = input;

  if (onsetBpm != null && beatBpm != null && onsetBpm > 0 && beatBpm > 0) {
    const beatOverOnset = beatBpm / onsetBpm;
    if (beatOverOnset >= 1.7) {
      return onsetBpm;
    }
    if (beatOverOnset <= 1 / 1.7) {
      return beatBpm;
    }
    const spread = Math.abs(onsetBpm - beatBpm) / Math.max(onsetBpm, beatBpm);
    if (spread <= 0.15) {
      return Math.round(((onsetBpm + beatBpm) / 2) * 100) / 100;
    }
  }

  const primary = onsetBpm ?? beatBpm;
  if (primary == null) return null;

  if (referenceBpm != null && referenceBpm > 0) {
    const harmonics = tempoHarmonics(primary);
    const inBand = harmonics.filter((value) => Math.abs(value - referenceBpm) / referenceBpm <= 0.35);
    if (inBand.length > 0) {
      return nearestToReference(inBand, referenceBpm);
    }
    return nearestToReference(harmonics, referenceBpm);
  }

  return primary;
}

/** Merge corrected tempo into analyze.py metrics JSON. */
export function applyTempoEstimate(
  metrics: Record<string, unknown>,
  referenceBpm: number | null,
): Record<string, unknown> {
  const onset =
    typeof metrics.onset_tempo_bpm === "number"
      ? metrics.onset_tempo_bpm
      : typeof metrics.tempo_bpm === "number"
        ? metrics.tempo_bpm
        : null;
  const beat = typeof metrics.beat_tempo_bpm === "number" ? metrics.beat_tempo_bpm : null;
  const resolved = resolveTempoBpm({ onsetBpm: onset, beatBpm: beat, referenceBpm });
  const next = { ...metrics };
  if (resolved != null) next.tempo_bpm = resolved;
  return next;
}