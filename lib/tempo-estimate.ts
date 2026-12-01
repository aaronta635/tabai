/** Pick a single tempo (BPM) when onset spacing and librosa beat disagree (e.g. half/double time). */

/**
 * Reconcile onset vs beat only — never octave-shift toward the score target.
 * Octave fixes apply only when the two trackers disagree by ~2×.
 */
export function resolveTempoBpm(input: {
  onsetBpm: number | null;
  beatBpm: number | null;
}): number | null {
  const { onsetBpm, beatBpm } = input;

  if (onsetBpm != null && beatBpm != null && onsetBpm > 0 && beatBpm > 0) {
    const beatOverOnset = beatBpm / onsetBpm;
    if (beatOverOnset >= 1.7) {
      return onsetBpm;
    }
    if (beatOverOnset <= 1 / 1.7) {
      return beatBpm;
    }
    const spread = Math.abs(onsetBpm - beatBpm) / Math.max(onsetBpm, beatBpm);
    return Math.round(((onsetBpm + beatBpm) / 2) * 100) / 100;
  }

  return onsetBpm ?? beatBpm ?? null;
}

/** Merge corrected tempo into analyze.py metrics JSON. */
export function applyTempoEstimate(metrics: Record<string, unknown>): Record<string, unknown> {
  const onset =
    typeof metrics.onset_tempo_bpm === "number"
      ? metrics.onset_tempo_bpm
      : typeof metrics.tempo_bpm === "number"
        ? metrics.tempo_bpm
        : null;
  const beat = typeof metrics.beat_tempo_bpm === "number" ? metrics.beat_tempo_bpm : null;
  const resolved = resolveTempoBpm({ onsetBpm: onset, beatBpm: beat });
  const next = { ...metrics };
  if (resolved != null) next.tempo_bpm = resolved;
  return next;
}