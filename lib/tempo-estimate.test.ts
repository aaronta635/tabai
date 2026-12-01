import { describe, expect, it } from "vitest";
import { tempoMismatch } from "@/lib/tempo-cue";
import { applyTempoEstimate, resolveTempoBpm } from "@/lib/tempo-estimate";

describe("resolveTempoBpm", () => {
  it("picks half-time when librosa doubles a slow take", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 52, beatBpm: 129 });
    expect(bpm).toBeGreaterThanOrEqual(48);
    expect(bpm).toBeLessThanOrEqual(56);
  });

  it("keeps a fast take near 170 when trackers agree", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 168, beatBpm: 172 });
    expect(bpm).toBeGreaterThanOrEqual(169);
    expect(bpm).toBeLessThanOrEqual(171);
  });

  it("stays near 100 bpm for a clean take", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 98, beatBpm: 102 });
    expect(bpm).toBeGreaterThanOrEqual(99);
    expect(bpm).toBeLessThanOrEqual(101);
  });

  it("does not octave-shift moderate disagreement toward a target", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 60, beatBpm: 90 });
    expect(bpm).toBe(75);
    expect(tempoMismatch(100, bpm)).not.toBe("fast");
  });

  it("leaves a single estimate unchanged (no target snap)", () => {
    expect(resolveTempoBpm({ onsetBpm: 50, beatBpm: null })).toBe(50);
    expect(resolveTempoBpm({ onsetBpm: null, beatBpm: 200 })).toBe(200);
    expect(tempoMismatch(100, 50)).toBe("slow");
    expect(tempoMismatch(100, 200)).toBe("fast");
    expect(tempoMismatch(100, 100)).toBeNull();
  });

  it("without beat, prefers onset when beat is 2× onset", () => {
    expect(resolveTempoBpm({ onsetBpm: 50, beatBpm: 128 })).toBe(50);
  });
});

describe("applyTempoEstimate", () => {
  it("rewrites tempo_bpm on worker metrics", () => {
    const next = applyTempoEstimate({ onset_tempo_bpm: 51, beat_tempo_bpm: 129, tempo_bpm: 129 });
    expect(next.tempo_bpm).toBeGreaterThanOrEqual(48);
    expect(next.tempo_bpm).toBeLessThanOrEqual(56);
  });
});