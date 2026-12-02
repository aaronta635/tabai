import { describe, expect, it } from "vitest";
import * as baseline from "@/lib/pitch-overlay-base";
import { overlayPitchIssues } from "@/lib/pitch-overlay";
import type { CompareObservations, ScoreJson } from "@/lib/score-model";
import type { HeardPitchNote } from "@/lib/pitch-overlay";

const obs: CompareObservations = {
  overallFit: 0.7,
  confidence: 0.8,
  positives: [],
  nextPractice: "x",
  issues: [],
};

const score: ScoreJson = {
  title: "HB",
  key: "C",
  tempoBpm: 100,
  timeSignature: "4/4",
  barCount: 0,
  sections: [{ name: "M", startBar: 1, endBar: 4, chords: [], melodyNotes: [], lyrics: null }],
  techniqueFocus: [],
  commonMistakes: [],
};

const N = (name: string, midi: number, s: number, e: number): HeardPitchNote => ({ tStart: s, tEnd: e, midi, name });
const M: Record<string, number> = { G3: 55, A3: 57, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, F2: 41, "A#2": 46 };
const HB = [
  "G3",
  "G3",
  "A3",
  "G3",
  "C4",
  "B3",
  "G3",
  "G3",
  "A3",
  "G3",
  "D4",
  "C4",
  "G3",
  "G3",
  "G4",
  "E4",
  "C4",
  "B3",
  "A3",
  "F4",
  "F4",
  "E4",
  "C4",
  "D4",
  "C4",
] as const;
const dur = [0.5, 0.25, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 2];

function build(spb: number, t0: number) {
  let t = t0;
  return HB.map((name, i) => {
    const s = t;
    const d = dur[i] * spb;
    t += d;
    return N(name, M[name], s, s + d * 0.9);
  });
}

let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const tut = build(0.6, 0.5);

function mkTake(scale: number, off: number, jit: number, ring: number, noise: boolean, skip: number) {
  const out: HeardPitchNote[] = [];
  tut.forEach((n, i) => {
    if (i === skip) return;
    const s = off + (n.tStart - 0.5) * scale + (rnd() * 2 - 1) * jit;
    const d = (n.tEnd - n.tStart) * scale * ring;
    out.push(N(n.name, n.midi, s, s + d));
  });
  if (noise) {
    out.push(N("F2", 41, 0.8 * scale + off, 1.1 * scale + off));
    out.push(N("A#2", 46, out[out.length - 1].tEnd + 0.5, out[out.length - 1].tEnd + 0.8));
  }
  return out;
}

function flagged(lib: { overlayPitchIssues: typeof overlayPitchIssues }, take: HeardPitchNote[]) {
  return lib
    .overlayPitchIssues(obs, take, score, [], tut)
    .issues.filter((i) => i.type === "melody_note_missing" || i.type === "wrong_pitch_semitone");
}

type McRow = { name: string; falseCleanNew: number; falseCleanOld: number; detNew: number; detOld: number; trials: number };

describe("Happy Birthday Monte Carlo (parity with review harness)", () => {
  it("keeps skip detection and drops clean false flags vs dev", () => {
    const cfgs: [string, number, number, number, number, boolean][] = [
      ["tight", 1, 0.1, 0.05, 1.0, false],
      ["ring1.5", 1, 0.15, 0.1, 1.5, false],
      ["slow1.3+noise", 1.3, 0.2, 0.1, 1.3, true],
      ["fast0.8+noise", 0.8, 0.2, 0.1, 1.2, true],
      ["sloppy", 1, 0.3, 0.15, 1.5, true],
    ];
    const rows: McRow[] = [];
    const T = 200;
    for (const [name, scale, off, jit, ring, noise] of cfgs) {
      let fOld = 0;
      let fNew = 0;
      let detOld = 0;
      let detNew = 0;
      let sk = 0;
      for (let t = 0; t < T; t++) {
        const take = mkTake(scale, off, jit, ring, noise, -1);
        fOld += flagged(baseline, take).length > 0 ? 1 : 0;
        fNew += flagged({ overlayPitchIssues }, take).length > 0 ? 1 : 0;
      }
      for (let t = 0; t < T; t++) {
        const k = Math.floor(rnd() * tut.length);
        const take = mkTake(scale, off, jit, ring, noise, k);
        sk++;
        detOld += flagged(baseline, take).some((i) => String(i.expected).startsWith(HB[k])) ? 1 : 0;
        detNew += flagged({ overlayPitchIssues }, take).some((i) => String(i.expected).startsWith(HB[k])) ? 1 : 0;
      }
      rows.push({
        name,
        falseCleanOld: fOld,
        falseCleanNew: fNew,
        detOld,
        detNew,
        trials: T,
      });
      // eslint-disable-next-line no-console -- MC metrics for CI artifacts
      console.log(
        `CFG ${name}: clean false OLD ${fOld}/${T} NEW ${fNew}/${T}; skip detected OLD ${detOld}/${sk} NEW ${detNew}/${sk}`,
      );
    }
    for (const row of rows) {
      expect(row.falseCleanNew).toBeLessThanOrEqual(row.falseCleanOld);
      expect(row.detNew).toBeGreaterThanOrEqual(Math.floor(row.detOld * 0.84));
    }
    const ring = rows.find((r) => r.name === "ring1.5");
    expect(ring?.falseCleanNew ?? 99).toBeLessThanOrEqual(13);
    expect(ring?.falseCleanOld ?? 0).toBeGreaterThanOrEqual(10);
    expect(ring?.detNew ?? 0).toBeGreaterThanOrEqual(160);
  });
});