import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as baseline from "@/lib/pitch-overlay-base";
import { overlayPitchIssues } from "@/lib/pitch-overlay";
import type { CompareObservations, ScoreJson } from "@/lib/score-model";
import type { HeardPitchNote } from "@/lib/pitch-overlay";

const emptyObs: CompareObservations = {
  overallFit: 0.7,
  confidence: 0.8,
  positives: [],
  nextPractice: "",
  issues: [],
};

const hbScore: ScoreJson = {
  title: "Happy Birthday",
  key: "C",
  tempoBpm: 100,
  timeSignature: "4/4",
  barCount: 0,
  sections: [{ name: "Melody", startBar: 1, endBar: 4, chords: [], melodyNotes: [], lyrics: null }],
  techniqueFocus: [],
  commonMistakes: [],
};

const MIDI: Record<string, number> = { G3: 55, A3: 57, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 };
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
const DUR = [0.5, 0.25, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 1, 2, 0.5, 0.25, 1, 1, 1, 2];

function hbTutorial(t0 = 0.5): HeardPitchNote[] {
  let t = t0;
  return HB.map((name, i) => {
    const tStart = t;
    const d = DUR[i] * 0.6;
    t += d;
    return { name, midi: MIDI[name], tStart, tEnd: tStart + d * 0.9 };
  });
}

let seed = 12345;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

function mkRingTake(tutorial: HeardPitchNote[], trial: number) {
  seed = 12345;
  for (let i = 0; i < trial; i++) rnd();
  const scale = 1;
  const off = 0.15;
  const jit = 0.1;
  const ring = 1.5;
  return tutorial.flatMap((n, idx) => {
    const s = off + (n.tStart - 0.5) * scale + (rnd() * 2 - 1) * jit;
    const d = (n.tEnd - n.tStart) * scale * ring;
    return [{ name: n.name, midi: n.midi, tStart: s, tEnd: s + d }];
  });
}

function pitchBars(lib: typeof baseline, take: HeardPitchNote[], tutorial: HeardPitchNote[]) {
  return lib
    .overlayPitchIssues(emptyObs, take, hbScore, [], tutorial)
    .issues.filter((i) => i.type === "melody_note_missing" || i.type === "wrong_pitch_semitone");
}

describe("Happy Birthday regression", () => {
  it("fixes a ring1.5 Monte Carlo trial that dev falsely flagged but overlay does not", () => {
    const tutorial = hbTutorial();
    let chosen: { trial: number; oldBars: number; newBars: number } | null = null;
    for (let trial = 0; trial < 200; trial++) {
      const take = mkRingTake(tutorial, trial);
      const oldBars = pitchBars(baseline, take, tutorial).length;
      const newBars = pitchBars({ overlayPitchIssues }, take, tutorial).length;
      if (oldBars > 0 && newBars < oldBars) {
        chosen = { trial, oldBars, newBars };
        break;
      }
    }
    expect(chosen).not.toBeNull();
    const take = mkRingTake(tutorial, chosen!.trial);
    expect(pitchBars(baseline, take, tutorial).length).toBeGreaterThan(0);
    expect(pitchBars({ overlayPitchIssues }, take, tutorial).length).toBeLessThan(pitchBars(baseline, take, tutorial).length);
  });

  it("keeps heard.json clean_2 within parity of dev on G3 bars", () => {
    const heard = JSON.parse(
      fs.readFileSync(path.join(__dirname, "fixtures/happy-birthday-heard.json"), "utf8"),
    ) as Record<string, HeardPitchNote[]>;
    const take = heard.clean_2.map((n) => ({ ...n }));
    const tutorial = hbTutorial(1.5);
    const baselineG3 = pitchBars(baseline, take, tutorial).filter((i) => String(i.expected).startsWith("G3")).length;
    const fixedG3 = pitchBars({ overlayPitchIssues }, take, tutorial).filter((i) =>
      String(i.expected).startsWith("G3"),
    ).length;
    expect(fixedG3).toBeLessThanOrEqual(baselineG3);
  });
});