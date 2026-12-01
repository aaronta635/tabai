import { describe, expect, it } from "vitest";
import { applyTempoEstimate, resolveTempoBpm } from "@/lib/tempo-estimate";

describe("resolveTempoBpm", () => {
  it("picks half-time when librosa doubles a slow take against the score target", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 52, beatBpm: 129, referenceBpm: 100 });
    expect(bpm).toBeGreaterThanOrEqual(48);
    expect(bpm).toBeLessThanOrEqual(56);
  });

  it("keeps a fast take near 170 when the target is 100", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 168, beatBpm: 172, referenceBpm: 100 });
    expect(bpm).toBeGreaterThanOrEqual(165);
    expect(bpm).toBeLessThanOrEqual(175);
  });

  it("stays near 100 bpm for a clean take at the target", () => {
    const bpm = resolveTempoBpm({ onsetBpm: 98, beatBpm: 102, referenceBpm: 100 });
    expect(bpm).toBeGreaterThanOrEqual(96);
    expect(bpm).toBeLessThanOrEqual(104);
  });

  it("without a target, prefers onset when beat is 2× onset", () => {
    expect(resolveTempoBpm({ onsetBpm: 50, beatBpm: 128, referenceBpm: null })).toBe(50);
  });
});

describe("applyTempoEstimate", () => {
  it("rewrites tempo_bpm on worker metrics", () => {
    const next = applyTempoEstimate({ onset_tempo_bpm: 51, beat_tempo_bpm: 129, tempo_bpm: 129 }, 100);
    expect(next.tempo_bpm).toBeGreaterThanOrEqual(48);
    expect(next.tempo_bpm).toBeLessThanOrEqual(56);
  });
});