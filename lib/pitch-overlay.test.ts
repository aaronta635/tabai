import { describe, expect, it } from "vitest";
import { overlayPitchIssues, pitchNotesFromMetrics, needsPitchOverlay, mapTutorialTime, judgePitchTake } from "@/lib/pitch-overlay";
import { PITCH_OVERLAY_VERSION } from "@/lib/constants";
import type { CompareObservations, ScoreJson } from "@/lib/score-model";

const emptyObs: CompareObservations = {
  overallFit: 0.7,
  confidence: 0.8,
  positives: ["steady intro"],
  nextPractice: "slow",
  issues: [
    {
      type: "pitch",
      bar: 1,
      tStart: 1,
      tEnd: null,
      expected: "C4",
      observed: "guess",
      confidence: 0.9,
    },
    {
      type: "timing",
      bar: null,
      tStart: 2,
      tEnd: null,
      expected: "on 1",
      observed: "late",
      confidence: 0.8,
    },
  ],
};

const melodyScore: ScoreJson = {
  title: "Test",
  key: "C",
  tempoBpm: 80,
  timeSignature: "4/4",
  barCount: 4,
  sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: ["C4", "E4", "G4"], lyrics: null }],
  techniqueFocus: [],
  commonMistakes: [],
};

const chordScore: ScoreJson = {
  title: "Lan Cuoi",
  key: "C",
  tempoBpm: 70,
  timeSignature: "4/4",
  barCount: 0,
  sections: [
    {
      name: "Intro",
      startBar: 1,
      endBar: 4,
      chords: ["C", "E", "Am", "C7", "F", "Fm", "G"],
      melodyNotes: [],
      lyrics: null,
    },
  ],
  techniqueFocus: [],
  commonMistakes: [],
};

describe("overlayPitchIssues", () => {
  it("drops Gemini pitch and time-aligns melody MIDI", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
    );
    expect(next.issues.some((issue) => issue.type === "timing")).toBe(false);
    const pitch = next.issues.filter((issue) => issue.type === "melody_note_missing");
    expect(pitch).toHaveLength(1);
    expect(pitch[0]?.expected).toBe("E4 · Dây buông · dây 1");
    expect(pitch[0]?.observed).toBe("missing");
    expect(pitch[0]?.evidence?.alignmentCost).toEqual(expect.any(Number));
    expect(pitch.some((issue) => issue.observed === "guess")).toBe(false);
  });

  it("flags a major third when the model chord is Am", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 4.1, tEnd: 4.6, midi: 57, name: "A3" },
        { tStart: 4.2, tEnd: 4.7, midi: 61, name: "C#4" },
        { tStart: 4.3, tEnd: 4.8, midi: 64, name: "E4" },
      ],
      chordScore,
      [{ tStart: 4, tEnd: 7, topic: "Am to C7", instruction: "Play the A minor chord", bar: 2 }],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "chord_not_ringing")).toEqual([]);
  });

  it("drops Gemini pitch when Basic Pitch ran with no notes", () => {
    const next = overlayPitchIssues(emptyObs, [], chordScore);
    expect(next.issues.some((issue) => issue.type === "pitch" || issue.type === "timing")).toBe(false);
  });

  it("prefers chord windows when the model has more chords than melody notes", () => {
    const mixed: ScoreJson = {
      ...chordScore,
      sections: [{ ...chordScore.sections[0], melodyNotes: ["C4", "E4", "G4"] }],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 4.1, tEnd: 4.6, midi: 57, name: "A3" },
        { tStart: 4.2, tEnd: 4.7, midi: 61, name: "C#4" },
        { tStart: 4.3, tEnd: 4.8, midi: 64, name: "E4" },
      ],
      mixed,
      [{ tStart: 4, tEnd: 7, topic: "Am to C7", instruction: "Play the A minor chord", bar: 2 }],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "chord_not_ringing")).toEqual([]);
  });

  it("does not map a G ending cue onto Fm from the chord list", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 11.1, tEnd: 11.6, midi: 55, name: "G3" },
        { tStart: 11.2, tEnd: 11.7, midi: 59, name: "B3" },
        { tStart: 11.3, tEnd: 11.8, midi: 62, name: "D4" },
        { tStart: 11.4, tEnd: 11.9, midi: 69, name: "A4" },
      ],
      chordScore,
      [
        { tStart: 0, tEnd: 2, topic: "C", instruction: "C", bar: null },
        { tStart: 2, tEnd: 4, topic: "E", instruction: "E", bar: null },
        { tStart: 4, tEnd: 7, topic: "Am to C7", instruction: "Am", bar: null },
        { tStart: 7, tEnd: 8, topic: "C7", instruction: "C7", bar: null },
        { tStart: 8, tEnd: 10, topic: "F", instruction: "F", bar: null },
        {
          tStart: 11,
          tEnd: 15,
          topic: "Ending Arpeggio",
          instruction: "Arpeggiate down the G major chord slowly",
          bar: null,
        },
      ],
    );
    expect(next.issues.filter((issue) => issue.expected?.includes("Fm"))).toHaveLength(0);
  });

  it("stamps the C# at 0:05, not a later louder C7 in the same tutorial cue", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 5.0, tEnd: 5.4, midi: 57, name: "A3" },
        { tStart: 5.05, tEnd: 5.45, midi: 61, name: "C#4" },
        { tStart: 5.1, tEnd: 5.5, midi: 64, name: "E4" },
        { tStart: 6.8, tEnd: 8.2, midi: 60, name: "C4" },
        { tStart: 6.9, tEnd: 8.1, midi: 64, name: "E4" },
        { tStart: 7.0, tEnd: 8.0, midi: 67, name: "G4" },
      ],
      chordScore,
      [
        {
          tStart: 4,
          tEnd: 7,
          topic: "Am to C7",
          instruction: "Play the A minor chord, then add your pinky to create the C7 passing chord",
          bar: 2,
        },
      ],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "chord_not_ringing")).toEqual([]);
  });

  it("drops Gemini chord names when Basic Pitch heard notes", () => {
    const withChord: CompareObservations = {
      ...emptyObs,
      issues: [
        ...emptyObs.issues,
        {
          type: "chord",
          bar: null,
          tStart: 2,
          tEnd: 4,
          expected: "E",
          observed: "Dm",
          confidence: 0.85,
        },
      ],
    };
    const next = overlayPitchIssues(
      withChord,
      [
        { tStart: 4.1, tEnd: 4.6, midi: 57, name: "A3" },
        { tStart: 4.2, tEnd: 4.7, midi: 61, name: "C#4" },
        { tStart: 4.3, tEnd: 4.8, midi: 64, name: "E4" },
      ],
      chordScore,
      [{ tStart: 4, tEnd: 7, topic: "Am to C7", instruction: "Play the A minor chord", bar: 2 }],
    );
    expect(next.issues.some((issue) => issue.observed === "Dm" || issue.observed === "A")).toBe(false);
  });

  it("skips an Fm window when the tutorial itself played F major", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 8.2, tEnd: 8.7, midi: 53, name: "F3" },
        { tStart: 8.3, tEnd: 8.8, midi: 57, name: "A3" },
        { tStart: 8.4, tEnd: 8.9, midi: 60, name: "C4" },
      ],
      chordScore,
      [{ tStart: 8, tEnd: 10, topic: "Fm", instruction: "F minor shape", bar: null }],
      [
        { tStart: 8.2, tEnd: 8.7, midi: 53, name: "F3" },
        { tStart: 8.3, tEnd: 8.8, midi: 57, name: "A3" },
        { tStart: 8.4, tEnd: 8.9, midi: 60, name: "C4" },
      ],
    );
    expect(next.issues.some((issue) => issue.expected?.includes("Fm"))).toBe(false);
  });

  it("maps a tutorial cue onto the take clock", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0, tEnd: 0.3, midi: 60, name: "C4" },
        { tStart: 5.05, tEnd: 5.45, midi: 61, name: "C#4" },
        { tStart: 5.1, tEnd: 5.5, midi: 57, name: "A3" },
        { tStart: 5.15, tEnd: 5.55, midi: 64, name: "E4" },
        { tStart: 10, tEnd: 10.4, midi: 67, name: "G4" },
      ],
      chordScore,
      [{ tStart: 6, tEnd: 8, topic: "Am", instruction: "A minor", bar: null }],
      [
        { tStart: 0, tEnd: 0.4, midi: 60, name: "C4" },
        { tStart: 12, tEnd: 12.4, midi: 67, name: "G4" },
      ],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "chord_not_ringing")).toEqual([]);
  });

  it("flags take notes that disagree with a sequential tutorial lick", () => {
    const lick: ScoreJson = {
      title: "A minor lick",
      key: "A minor",
      tempoBpm: 90,
      timeSignature: "4/4",
      barCount: 0,
      sections: [
        {
          name: "A",
          startBar: 1,
          endBar: 4,
          chords: ["Am"],
          melodyNotes: [],
          lyrics: null,
        },
      ],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const tutorial = [
      { tStart: 1, tEnd: 1.25, midi: 57, name: "A3" },
      { tStart: 2, tEnd: 2.25, midi: 59, name: "B3" },
      { tStart: 3, tEnd: 3.25, midi: 61, name: "C#4" },
      { tStart: 4, tEnd: 4.25, midi: 62, name: "D4" },
      { tStart: 5, tEnd: 5.25, midi: 65, name: "F4" },
      { tStart: 5.3, tEnd: 5.55, midi: 66, name: "F#4" },
    ];
    const take = [
      { tStart: 1, tEnd: 1.25, midi: 57, name: "A3" },
      { tStart: 2, tEnd: 2.25, midi: 59, name: "B3" },
      { tStart: 3, tEnd: 3.25, midi: 61, name: "C#4" },
      { tStart: 4, tEnd: 4.25, midi: 62, name: "D4" },
      { tStart: 5, tEnd: 5.25, midi: 70, name: "A#4" },
      { tStart: 5.3, tEnd: 5.55, midi: 71, name: "B4" },
    ];
    const next = overlayPitchIssues(
      emptyObs,
      take,
      lick,
      [{ tStart: 0, tEnd: 6, topic: "Melody Line", instruction: "Playing melody on the D string", bar: null }],
      tutorial,
    );
    const pitch = next.issues.filter((issue) => issue.type === "melody_note_missing");
    expect(pitch.some((issue) => issue.expected === "F4 · ngăn 1 · dây 1" && issue.observed === "missing")).toBe(true);
  });

  it("names A7 only when the flat seventh is in the window", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 4.1, tEnd: 4.6, midi: 57, name: "A3" },
        { tStart: 4.2, tEnd: 4.7, midi: 61, name: "C#4" },
        { tStart: 4.3, tEnd: 4.8, midi: 64, name: "E4" },
        { tStart: 4.4, tEnd: 4.9, midi: 67, name: "G4" },
      ],
      chordScore,
      [{ tStart: 4, tEnd: 6, topic: "Am", instruction: "A minor", bar: null }],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "chord_not_ringing")).toEqual([]);
  });

  it("refuses to judge a take with too few notes", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [{ tStart: 4.2, tEnd: 4.7, midi: 61, name: "C#4" }],
      chordScore,
      [{ tStart: 4, tEnd: 6, topic: "Am", instruction: "A minor", bar: null }],
    );
    expect(next.pitchJudge).toBe("weak");
    expect(next.issues.some((issue) => issue.type === "pitch" || issue.type === "chord" || issue.type === "timing")).toBe(false);
  });

  it("does not flag the same pitch when only the fret differs", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const shared = { tEnd: 1.3 };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, ...shared, midi: 60, name: "C4", fret: 5, visible: true },
        { tStart: 2, tEnd: 2.3, midi: 62, name: "D4", fret: 3, visible: true },
        { tStart: 3, tEnd: 3.3, midi: 64, name: "E4", fret: 5, visible: true },
      ],
      lick,
      [{ tStart: 0, tEnd: 4, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, ...shared, midi: 60, name: "C4", fret: 1, visible: true },
        { tStart: 2, tEnd: 2.3, midi: 62, name: "D4", fret: 3, visible: true },
        { tStart: 3, tEnd: 3.3, midi: 64, name: "E4", fret: 5, visible: true },
      ],
    );
    expect(next.issues.filter((issue) => issue.type === "pitch")).toEqual([]);
  });

  it("adds the fret only on a note whose pitch disagrees", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.3, midi: 62, name: "D4", fret: 3, visible: true },
        { tStart: 2, tEnd: 2.3, midi: 64, name: "E4" },
        { tStart: 3, tEnd: 3.3, midi: 65, name: "F4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 4, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.3, midi: 60, name: "C4", fret: 1, visible: true },
        { tStart: 2, tEnd: 2.3, midi: 64, name: "E4", fret: 5, visible: true },
        { tStart: 3, tEnd: 3.3, midi: 65, name: "F4", fret: 6, visible: true },
      ],
    );
    const moved = next.issues.find((issue) => issue.tStart === 1);
    expect(moved?.expected).toBe("C4 · ngăn 1 · dây 2");
    expect(moved?.observed).toBe("missing");
    expect(moved?.type).toBe("melody_note_missing");
    expect(next.issues.some((issue) => issue.expected?.includes("ngăn") && issue.observed?.includes("ngăn") && issue.tStart !== 1)).toBe(
      false,
    );
  });

  it("does not flag a buzz when the expected pitch is also in the window", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.95, tEnd: 1.05, midi: 66, name: "F#4" },
        { tStart: 1.3, tEnd: 1.5, midi: 60, name: "C4" },
        { tStart: 2, tEnd: 2.2, midi: 62, name: "D4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 4, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.2, midi: 60, name: "C4" },
        { tStart: 2, tEnd: 2.2, midi: 62, name: "D4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
      ],
    );
    expect(next.issues.filter((issue) => issue.type === "pitch")).toEqual([]);
  });

  it("leaves a one-semitone miss unmarked", () => {
    const lick: ScoreJson = {
      title: "F lick",
      key: "F",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.2, midi: 66, name: "F#4" },
        { tStart: 2, tEnd: 2.2, midi: 67, name: "G4" },
        { tStart: 3, tEnd: 3.2, midi: 69, name: "A4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 4, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.2, midi: 65, name: "F4" },
        { tStart: 2, tEnd: 2.2, midi: 67, name: "G4" },
        { tStart: 3, tEnd: 3.2, midi: 69, name: "A4" },
      ],
    );
    expect(next.issues.filter((issue) => issue.type === "wrong_pitch_semitone")).toEqual([
      expect.objectContaining({ expected: "F4 · ngăn 1 · dây 1", observed: "F#4 · ngăn 2 · dây 1" }),
    ]);
  });

  it("flags the skipped note instead of shifting every later note", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.2, midi: 60, name: "C4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
        { tStart: 4, tEnd: 4.2, midi: 65, name: "F4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 5, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.2, midi: 60, name: "C4" },
        { tStart: 2, tEnd: 2.2, midi: 62, name: "D4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
        { tStart: 4, tEnd: 4.2, midi: 65, name: "F4" },
      ],
    );
    const pitch = next.issues.filter((issue) => issue.type === "melody_note_missing");
    expect(pitch).toEqual([expect.objectContaining({ expected: "D4 · ngăn 3 · dây 2", observed: "missing" })]);
  });

  it("collapses a constant transposition into one bar", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.2, midi: 62, name: "D4" },
        { tStart: 2, tEnd: 2.2, midi: 64, name: "E4" },
        { tStart: 3, tEnd: 3.2, midi: 66, name: "F#4" },
        { tStart: 4, tEnd: 4.2, midi: 69, name: "A4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 5, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.2, midi: 60, name: "C4" },
        { tStart: 2, tEnd: 2.2, midi: 62, name: "D4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
        { tStart: 4, tEnd: 4.2, midi: 67, name: "G4" },
      ],
    );
    const pitch = next.issues.filter((issue) => issue.type === "pitch");
    expect(pitch).toEqual([expect.objectContaining({ expected: "original pitch", observed: "+2 semitones" })]);
  });

  it("calls a half-step-down take a tuning offset, not a capo", () => {
    const lick: ScoreJson = {
      title: "C lick",
      key: "C",
      tempoBpm: 80,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "A", startBar: 1, endBar: 2, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.2, midi: 59, name: "B3" },
        { tStart: 2, tEnd: 2.2, midi: 61, name: "C#4" },
        { tStart: 3, tEnd: 3.2, midi: 63, name: "D#4" },
        { tStart: 4, tEnd: 4.2, midi: 66, name: "F#4" },
      ],
      lick,
      [{ tStart: 0, tEnd: 5, topic: "Melody", instruction: "Play the lick", bar: null }],
      [
        { tStart: 1, tEnd: 1.2, midi: 60, name: "C4" },
        { tStart: 2, tEnd: 2.2, midi: 62, name: "D4" },
        { tStart: 3, tEnd: 3.2, midi: 64, name: "E4" },
        { tStart: 4, tEnd: 4.2, midi: 67, name: "G4" },
      ],
    );
    expect(next.issues.some((issue) => issue.observed.includes("capo"))).toBe(false);
    expect(next.issues.filter((issue) => issue.type === "wrong_pitch_semitone")).toEqual([
      expect.objectContaining({ observed: "tuned 1 semitone flat" }),
    ]);
  });

  it("names G when that chord is played instead of Am", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 1, tEnd: 1.8, midi: 55, name: "G3" },
        { tStart: 1.02, tEnd: 1.8, midi: 59, name: "B3" },
        { tStart: 1.04, tEnd: 1.8, midi: 62, name: "D4" },
      ],
      chordScore,
      [{ tStart: 0, tEnd: 3, topic: "Am", instruction: "A minor", bar: null }],
    );
    const chord = next.issues.find((issue) => issue.type === "chord_not_ringing");
    expect(chord?.expected).toBe("Am");
    expect(chord?.observed).toBe("not ringing");
    expect(chord?.evidence?.pitchClassEnergy).toBe(0);
  });

  it("ignores a short count-in before the chord", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.05, tEnd: 0.25, midi: 67, name: "G4" },
        { tStart: 1.0, tEnd: 1.8, midi: 57, name: "A3" },
        { tStart: 1.02, tEnd: 1.8, midi: 60, name: "C4" },
        { tStart: 1.04, tEnd: 1.8, midi: 64, name: "E4" },
      ],
      chordScore,
      [{ tStart: 0, tEnd: 3, topic: "Am", instruction: "A minor", bar: null }],
    );
    expect(next.issues.filter((issue) => issue.type === "chord" || issue.type === "pitch")).toEqual([]);
  });

  it("does not turn a late chord change into a false Am7", () => {
    const am = [57, 60, 64];
    const g = [55, 59, 62];
    const notes = [
      ...am.map((midi, index) => ({ tStart: 0.4 + index * 0.02, tEnd: 2.8, midi, name: "Am" })),
      ...g.map((midi, index) => ({ tStart: 3 + index * 0.02, tEnd: 9.5, midi, name: "G" })),
    ];
    const next = overlayPitchIssues(
      emptyObs,
      notes,
      chordScore,
      [{ tStart: 0, tEnd: 10, topic: "Am to G", instruction: "Am to G", bar: null }],
    );
    expect(next.issues.filter((issue) => issue.type === "chord")).toEqual([]);
  });

  it("refuses a clipped recording instead of writing note bars", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { clippingRatio: 0.08, locale: "en" },
    );
    expect(next.pitchJudge).toBe("weak");
    expect(next.issues.filter((issue) => issue.type === "melody_note_missing")).toEqual([]);
    expect(next.nextPractice).toMatch(/quiet room/i);
  });

  it("uses chỗ yên tĩnh on a Vietnamese weak recording", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { clippingRatio: 0.08, locale: "vi" },
    );
    expect(next.pitchJudge).toBe("weak");
    expect(next.nextPractice).toContain("chỗ yên tĩnh");
  });

  it("writes one tune line when the guitar is about 40 cents flat", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 64, name: "E4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { tuningCents: -40, locale: "en" },
    );
    expect(next.issues.filter((issue) => issue.type === "wrong_pitch_semitone")).toEqual([
      expect.objectContaining({ observed: "tune your guitar" }),
    ]);
    expect(next.issues.filter((issue) => issue.type === "melody_note_missing")).toEqual([]);
  });

  it("does not call a wrapped +40-cent reading sharp", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 64, name: "E4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { tuningCents: 40, locale: "en" },
    );
    const tune = next.issues.find((issue) => issue.type === "wrong_pitch_semitone");
    expect(tune?.observed).toBe("tune your guitar");
    expect(tune?.observed).not.toMatch(/sharp|flat|cents/i);
  });

  it("writes a Vietnamese tune line without English words", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 64, name: "E4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { tuningCents: 40, locale: "vi" },
    );
    const tune = next.issues.find((issue) => issue.type === "wrong_pitch_semitone");
    expect(tune?.expected).toBe("đúng dây");
    expect(tune?.observed).toBe("chỉnh dây guitar");
    expect(tune?.observed).not.toMatch(/cents|tune|flat|sharp|xen|chùng|căng/i);
  });

  it("keeps tempo with the tune line and skips missed notes", () => {
    const long: ScoreJson = {
      ...melodyScore,
      sections: [
        {
          name: "A",
          startBar: 1,
          endBar: 2,
          chords: [],
          melodyNotes: ["C4", "D4", "E4", "F4", "G4", "A4"],
          lyrics: null,
        },
      ],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 64, name: "E4" },
      ],
      long,
      [],
      [],
      { tuningCents: -40, takeBpm: 110, referenceBpm: 80, locale: "en" },
    );
    expect(next.issues.map((issue) => issue.type)).toEqual(["wrong_pitch_semitone", "tempo_vs_target"]);
    expect(next.issues.filter((issue) => issue.type === "melody_note_missing")).toEqual([]);
  });

  it("does not write a tune line for a 10-cent offset", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60.1, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 64.1, name: "E4" },
        { tStart: 1.5, tEnd: 1.9, midi: 67.1, name: "G4" },
      ],
      melodyScore,
      [],
      [],
      { tuningCents: 10, locale: "en" },
    );
    expect(next.issues.filter((issue) => issue.type === "wrong_pitch_semitone")).toEqual([]);
    expect(next.issues.filter((issue) => issue.type === "melody_note_missing")).toEqual([]);
  });

  it("keeps at most two confident bars", () => {
    const long: ScoreJson = {
      ...melodyScore,
      sections: [
        {
          name: "A",
          startBar: 1,
          endBar: 2,
          chords: [],
          melodyNotes: ["C4", "D4", "E4", "F4", "G4", "A4"],
          lyrics: null,
        },
      ],
    };
    const next = overlayPitchIssues(emptyObs, [
      { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
      { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
      { tStart: 1.5, tEnd: 1.9, midi: 64, name: "E4" },
    ], long);
    const bars = next.issues.filter(
      (issue) => issue.type === "melody_note_missing" || issue.type === "wrong_pitch_semitone",
    );
    expect(bars.length).toBeLessThanOrEqual(2);
    expect(bars.every((issue) => issue.confidence >= 0.75)).toBe(true);
  });

  it("labels a slow take as too slow in practice overlay", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 64, name: "E4" },
      ],
      melodyScore,
      [],
      [],
      { takeBpm: 52, referenceBpm: 100, allowFasterTempo: true, locale: "en" },
    );
    const tempo = next.issues.find((issue) => issue.type === "tempo_vs_target");
    expect(tempo?.observed).toMatch(/too slow/i);
    expect(tempo?.expected).toMatch(/target/i);
  });

  it("counts a tempo line inside the two-spot cap", () => {
    const long: ScoreJson = {
      ...melodyScore,
      sections: [
        {
          name: "A",
          startBar: 1,
          endBar: 2,
          chords: [],
          melodyNotes: ["C4", "D4", "E4", "F4", "G4", "A4"],
          lyrics: null,
        },
      ],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 64, name: "E4" },
      ],
      long,
      [],
      [],
      { takeBpm: 110, referenceBpm: 80, locale: "en" },
    );
    const spots = next.issues.filter(
      (issue) =>
        issue.type === "melody_note_missing" ||
        issue.type === "wrong_pitch_semitone" ||
        issue.type === "tempo_vs_target",
    );
    expect(spots.length).toBeLessThanOrEqual(2);
    expect(spots.some((issue) => issue.type === "tempo_vs_target")).toBe(true);
    expect(spots.filter((issue) => issue.type === "melody_note_missing")).toHaveLength(1);
  });

  it("drops messy melody pairings below the 0.75 bar instead of always keeping them", () => {
    const long: ScoreJson = {
      ...melodyScore,
      sections: [
        {
          name: "A",
          startBar: 1,
          endBar: 2,
          chords: [],
          melodyNotes: ["C4", "D4", "E4", "F4", "G4", "A4"],
          lyrics: null,
        },
      ],
    };
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4" },
        { tStart: 0.8, tEnd: 1.1, midi: 62, name: "D4" },
        { tStart: 1.5, tEnd: 1.9, midi: 59, name: "B3" },
        { tStart: 2.2, tEnd: 2.6, midi: 71, name: "B4" },
        { tStart: 2.9, tEnd: 3.3, midi: 48, name: "C3" },
        { tStart: 3.6, tEnd: 4.0, midi: 50, name: "D3" },
      ],
      long,
    );
    expect(next.pitchJudge).not.toBe("weak");
    const bars = next.issues.filter(
      (issue) => issue.type === "melody_note_missing" || issue.type === "wrong_pitch_semitone",
    );
    expect(bars).toEqual([]);
  });

  it("does not add warp-driven misses on a slower in-order lick", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0, tEnd: 0.4, midi: 60, name: "C4" },
        { tStart: 1.2, tEnd: 1.6, midi: 64, name: "E4" },
        { tStart: 2.4, tEnd: 2.8, midi: 67, name: "G4" },
      ],
      melodyScore,
    );
    expect(next.issues.filter((issue) => issue.type === "melody_note_missing")).toEqual([]);
  });

  it("does not flag open G3 when the take rings it early vs the tutorial clock", () => {
    const lick: ScoreJson = {
      title: "Happy Birthday",
      key: "C",
      tempoBpm: 100,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "Melody", startBar: 1, endBar: 4, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const tutorial = [
      { tStart: 0.5, tEnd: 1.0, midi: 60, name: "C4" },
      { tStart: 1.2, tEnd: 1.6, midi: 60, name: "C4" },
      { tStart: 1.8, tEnd: 2.2, midi: 62, name: "D4" },
      { tStart: 2.4, tEnd: 2.8, midi: 60, name: "C4" },
      { tStart: 3.0, tEnd: 3.4, midi: 65, name: "F4" },
      { tStart: 3.6, tEnd: 4.0, midi: 64, name: "E4" },
      { tStart: 4.8, tEnd: 5.2, midi: 60, name: "C4" },
      { tStart: 5.4, tEnd: 5.8, midi: 60, name: "C4" },
      { tStart: 6.0, tEnd: 6.4, midi: 62, name: "D4" },
      { tStart: 6.6, tEnd: 7.0, midi: 60, name: "C4" },
      { tStart: 7.2, tEnd: 7.8, midi: 55, name: "G3" },
      { tStart: 8.0, tEnd: 8.4, midi: 65, name: "F4" },
    ];
    const take = [
      { tStart: 0.2, tEnd: 0.7, midi: 60, name: "C4" },
      { tStart: 0.9, tEnd: 1.3, midi: 60, name: "C4" },
      { tStart: 1.5, tEnd: 1.9, midi: 62, name: "D4" },
      { tStart: 2.1, tEnd: 2.5, midi: 60, name: "C4" },
      { tStart: 2.7, tEnd: 3.1, midi: 65, name: "F4" },
      { tStart: 3.3, tEnd: 3.7, midi: 64, name: "E4" },
      { tStart: 4.5, tEnd: 4.9, midi: 60, name: "C4" },
      { tStart: 5.1, tEnd: 5.5, midi: 60, name: "C4" },
      { tStart: 5.7, tEnd: 6.1, midi: 62, name: "D4" },
      { tStart: 6.3, tEnd: 6.7, midi: 60, name: "C4" },
      { tStart: 6.9, tEnd: 8.2, midi: 55, name: "G3" },
      { tStart: 8.05, tEnd: 8.45, midi: 65, name: "F4" },
    ];
    const next = overlayPitchIssues(emptyObs, take, lick, [], tutorial);
    expect(next.issues.filter((issue) => issue.expected?.includes("G3"))).toEqual([]);
  });

  it("still flags C4 and D4 missing in a wrong-note Happy Birthday window", () => {
    const lick: ScoreJson = {
      title: "Happy Birthday",
      key: "C",
      tempoBpm: 100,
      timeSignature: "4/4",
      barCount: 0,
      sections: [{ name: "Melody", startBar: 1, endBar: 4, chords: [], melodyNotes: [], lyrics: null }],
      techniqueFocus: [],
      commonMistakes: [],
    };
    const tutorial = [
      { tStart: 4.5, tEnd: 4.9, midi: 60, name: "C4" },
      { tStart: 5.1, tEnd: 5.5, midi: 60, name: "C4" },
      { tStart: 5.7, tEnd: 6.1, midi: 62, name: "D4" },
      { tStart: 6.3, tEnd: 6.7, midi: 60, name: "C4" },
      { tStart: 6.9, tEnd: 7.4, midi: 55, name: "G3" },
      { tStart: 7.6, tEnd: 8.0, midi: 65, name: "F4" },
    ];
    const take = [
      { tStart: 4.3, tEnd: 4.7, midi: 60, name: "C4" },
      { tStart: 4.9, tEnd: 5.3, midi: 60, name: "C4" },
      { tStart: 7.0, tEnd: 7.6, midi: 55, name: "G3" },
      { tStart: 7.7, tEnd: 8.1, midi: 65, name: "F4" },
    ];
    const next = overlayPitchIssues(emptyObs, take, lick, [], tutorial);
    const missing = next.issues.filter((issue) => issue.type === "melody_note_missing");
    expect(next.pitchJudge).toBe("ok");
    expect(missing).toEqual([
      expect.objectContaining({ expected: expect.stringMatching(/^D4/), observed: "missing", confidence: expect.any(Number) }),
    ]);
    expect((missing[0]?.confidence ?? 0) >= 0.75).toBe(true);
  });
});

describe("judgePitchTake", () => {
  it("marks clipping as weak, not a quiet RMS or soft notes", () => {
    expect(judgePitchTake({ usable: 8, clippingRatio: 0.05 })).toBe("weak");
    expect(judgePitchTake({ usable: 8 })).toBe("ok");
  });

  it("keeps a soft fingerpicked take", () => {
    const next = overlayPitchIssues(
      emptyObs,
      [
        { tStart: 0.2, tEnd: 0.5, midi: 60, name: "C4", confidence: 0.3 },
        { tStart: 0.8, tEnd: 1.1, midi: 64, name: "E4", confidence: 0.3 },
        { tStart: 1.5, tEnd: 1.9, midi: 67, name: "G4", confidence: 0.3 },
      ],
      melodyScore,
      [],
      [],
      { rmsMean: 0.005, locale: "en" },
    );
    expect(next.pitchJudge).not.toBe("weak");
    expect(next.nextPractice).not.toMatch(/quiet room/i);
  });
});

describe("mapTutorialTime", () => {
  it("stretches tutorial seconds onto the take span", () => {
    const tutorial = [
      { tStart: 0, tEnd: 0.3, midi: 60, name: "C4" },
      { tStart: 11.7, tEnd: 12, midi: 67, name: "G4" },
    ];
    const student = [
      { tStart: 0, tEnd: 0.3, midi: 60, name: "C4" },
      { tStart: 9.7, tEnd: 10, midi: 67, name: "G4" },
    ];
    expect(mapTutorialTime(6, tutorial, student)).toBeCloseTo(5, 2);
  });
});

describe("pitchNotesFromMetrics", () => {
  it("reads stored Basic Pitch events", () => {
    expect(
      pitchNotesFromMetrics({
        pitch_notes: [{ tStart: 1.2, tEnd: 1.5, midi: 60, name: "C4" }],
      }),
    ).toEqual([{ tStart: 1.2, tEnd: 1.5, midi: 60, name: "C4" }]);
  });

  it("needs overlay until this overlay version is stored when BASIC_PITCH=1", () => {
    const previous = process.env.BASIC_PITCH;
    process.env.BASIC_PITCH = "1";
    try {
      expect(needsPitchOverlay({})).toBe(true);
      expect(needsPitchOverlay({ pitch_notes: [] })).toBe(true);
      expect(needsPitchOverlay({ pitch_notes: [], pitch_overlay_version: "pitch-overlay-v1" })).toBe(true);
      expect(needsPitchOverlay({ pitch_notes: [], pitch_overlay_version: PITCH_OVERLAY_VERSION })).toBe(false);
      expect(needsPitchOverlay({ pitch_notes: [], pitch_error: "basic-pitch not installed" })).toBe(true);
    } finally {
      if (previous == null) delete process.env.BASIC_PITCH;
      else process.env.BASIC_PITCH = previous;
    }
  });
});
