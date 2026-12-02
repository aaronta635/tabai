import { alignWithShift, pitchDistance } from "@/lib/align";
import { PITCH_OVERLAY_VERSION } from "@/lib/constants";
import { bestChord, chordsInText, firstChordInText, pcName, pitchClass } from "@/lib/chord-tones";
import { notePositionLabel, type LocaleLabel } from "@/lib/fretboard";
import { tempoMismatch, tempoObservedLabel, tempoTargetLabel } from "@/lib/tempo-cue";
import { isPitchErrorCode, pitchErrorCodeFromMetrics } from "@/lib/pitch-error";
import {
  formatClock,
  midiFromNote,
  type CompareIssue,
  type CompareObservations,
  type FactEvidence,
  type ScoreJson,
  type TutorialCue,
} from "@/lib/score-model";

export type HeardPitchNote = {
  tStart: number;
  tEnd: number | null;
  midi: number;
  name?: string;
  string?: number;
  fret?: number;
  visible?: boolean;
  confidence?: number;
};

export function pitchNotesFromMetrics(metrics: unknown): HeardPitchNote[] {
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return [];
  const notes = (metrics as { pitch_notes?: unknown }).pitch_notes;
  if (!Array.isArray(notes)) return [];
  return notes.filter((row): row is HeardPitchNote => {
    if (!row || typeof row !== "object") return false;
    const note = row as HeardPitchNote;
    return typeof note.tStart === "number" && typeof note.midi === "number";
  });
}

export function pitchErrorFromMetrics(metrics: unknown): string | null {
  if (pitchErrorCodeFromMetrics(metrics)) return null;
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return null;
  const error = (metrics as { pitch_error?: unknown }).pitch_error;
  return typeof error === "string" && error.trim() ? error : null;
}

/** Re-analyze when the flag is on and this take never wrote this overlay version. */
export function needsPitchOverlay(metrics: unknown) {
  if (process.env.BASIC_PITCH !== "1") return false;
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return true;
  const row = metrics as {
    pitch_notes?: unknown;
    pitch_error?: unknown;
    pitch_error_code?: unknown;
    pitch_overlay_version?: unknown;
  };
  if (isPitchErrorCode(row.pitch_error_code) && row.pitch_error_code === "not_installed") return true;
  if (typeof row.pitch_error === "string" && /not installed/i.test(row.pitch_error)) return true;
  if (!Array.isArray(row.pitch_notes)) return true;
  return row.pitch_overlay_version !== PITCH_OVERLAY_VERSION;
}

function duration(note: HeardPitchNote) {
  if (note.tEnd == null || note.tEnd <= note.tStart) return 0.12;
  return note.tEnd - note.tStart;
}

function usableNotes(heard: HeardPitchNote[]) {
  return heard
    .filter((note) => duration(note) >= 0.08 && note.midi >= 40)
    .sort((a, b) => a.tStart - b.tStart);
}

/** Chord strums stack several pitches at once. A lick is one note after another. */
export function isMostlyMelody(notes: HeardPitchNote[]) {
  const usable = usableNotes(notes);
  if (usable.length < 3) return false;
  let stacked = 0;
  for (let i = 0; i < usable.length; i++) {
    const t = usable[i].tStart;
    const pc = pitchClass(usable[i].midi);
    const peer = usable.some(
      (other, j) =>
        j !== i && Math.abs(other.tStart - t) < 0.09 && pitchClass(other.midi) !== pc,
    );
    if (peer) stacked += 1;
  }
  return stacked / usable.length < 0.4;
}

function expectedMelody(score: ScoreJson | null) {
  if (!score) return [];
  return score.sections.flatMap((section) =>
    section.melodyNotes
      .map((name) => ({ name, midi: midiFromNote(name) }))
      .filter((row): row is { name: string; midi: number } => row.midi != null),
  );
}

function sectionChords(score: ScoreJson | null) {
  if (!score) return [];
  return score.sections.flatMap((section) => section.chords);
}

const PRESENCE_WINDOW = 0.28;
const TUNING_CENTS_BAR = 25;
const CLIPPING_WEAK = 0.02;
const FACT_CONFIDENCE_MIN = 0.75;
const MAX_FACT_BARS = 2;

type LickMismatch = {
  want: HeardPitchNote;
  got: HeardPitchNote | null;
  targetT: number;
  semitone: boolean;
  energy: number;
  onset: number;
  windowCount: number;
};

type LickCompare = {
  shift: number;
  /** Negative semitone count when the take is flat. Never treated as a capo. */
  tuningFlat: number;
  mismatches: LickMismatch[];
  matchedRatio: number;
  alignmentCost: number;
  expectedCount: number;
};

function evidence(partial: Partial<FactEvidence>): FactEvidence {
  return {
    pitchClassEnergy: partial.pitchClassEnergy ?? null,
    alignmentCost: partial.alignmentCost ?? null,
    onsetProbability: partial.onsetProbability ?? null,
  };
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/** A clean miss stays a bar; messy pairing (cost near the lick length) falls under 0.75. */
function missConfidence(row: LickMismatch, alignmentCost: number, expectedCount: number) {
  const density = alignmentCost / Math.max(expectedCount, 1);
  let conf = 0.95 - density * 0.25;
  if (row.semitone) conf += 0.03;
  if (row.windowCount >= 3) conf -= 0.15;
  if (duration(row.want) < 0.1) conf -= 0.08;
  return clamp01(conf);
}

function chordConfidence(rootEnergy: number) {
  return clamp01(1 - rootEnergy / 0.25);
}

function recordingTip(locale: LocaleLabel) {
  return locale === "en"
    ? "Move the phone closer and record in a quiet room."
    : "Đưa điện thoại lại gần và thu ở chỗ yên tĩnh.";
}

function checkHint(tStart: number, locale: LocaleLabel) {
  const clock = formatClock(tStart);
  return locale === "en" ? `Check this part at ${clock}.` : `Nghe lại đoạn ${clock}.`;
}

function recordingIsWeak(input: { clippingRatio?: number | null }) {
  return input.clippingRatio != null && input.clippingRatio >= CLIPPING_WEAK;
}

function gatePitchIssues(issues: CompareIssue[], locale: LocaleLabel, reserved: CompareIssue | null = null) {
  const slots = reserved ? Math.max(MAX_FACT_BARS - 1, 0) : MAX_FACT_BARS;
  const strong = issues
    .filter((issue) => issue.confidence >= FACT_CONFIDENCE_MIN)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, slots);
  const dropped = issues.find((issue) => issue.confidence < FACT_CONFIDENCE_MIN && issue.tStart != null);
  const kept = reserved ? [reserved, ...strong] : strong;
  return {
    kept,
    hint: kept.length === 0 && dropped?.tStart != null ? checkHint(dropped.tStart, locale) : null,
  };
}

function scoreNoteLabel(note: { midi: number; name?: string }, locale: LocaleLabel) {
  return notePositionLabel({ midi: note.midi, name: note.name }, locale);
}

function shiftIssue(heard: HeardPitchNote[], shift: number, alignmentCost: number): CompareIssue {
  return {
    type: "pitch",
    bar: null,
    tStart: heard[0]?.tStart ?? 0,
    tEnd: null,
    expected: "original pitch",
    observed: `+${shift} semitones`,
    confidence: 0.9,
    verdict: null,
    verdictAt: null,
    evidence: evidence({ alignmentCost, pitchClassEnergy: 1, onsetProbability: 1 }),
  };
}

function tuningIssue(heard: HeardPitchNote[], semitonesFlat: number, alignmentCost: number): CompareIssue {
  return {
    type: "wrong_pitch_semitone",
    bar: null,
    tStart: heard[0]?.tStart ?? 0,
    tEnd: null,
    expected: "original pitch",
    observed: `tuned ${Math.abs(semitonesFlat)} semitone flat`,
    confidence: 0.95,
    verdict: null,
    verdictAt: null,
    evidence: evidence({ alignmentCost, pitchClassEnergy: 0, onsetProbability: 1 }),
  };
}

function centsTuneIssue(heard: HeardPitchNote[], locale: LocaleLabel): CompareIssue {
  return {
    type: "wrong_pitch_semitone",
    bar: null,
    tStart: heard[0]?.tStart ?? 0,
    tEnd: null,
    expected: locale === "en" ? "in tune" : "đúng dây",
    observed: locale === "en" ? "tune your guitar" : "chỉnh dây guitar",
    confidence: 0.95,
    verdict: null,
    verdictAt: null,
    evidence: evidence({ pitchClassEnergy: 0, alignmentCost: null, onsetProbability: 1 }),
  };
}

function issuesFromLick(
  compared: LickCompare,
  heard: HeardPitchNote[],
  locale: LocaleLabel,
): CompareIssue[] {
  if (compared.tuningFlat < 0) return [tuningIssue(heard, compared.tuningFlat, compared.alignmentCost)];
  if (compared.shift > 0 && compared.shift <= 7) return [shiftIssue(heard, compared.shift, compared.alignmentCost)];
  return compared.mismatches.map((row) => ({
    type: row.semitone ? "wrong_pitch_semitone" : "melody_note_missing",
    bar: null,
    tStart: row.got?.tStart ?? row.targetT,
    tEnd: row.got?.tEnd ?? null,
    expected: scoreNoteLabel(row.want, locale),
    observed: row.semitone && row.got ? scoreNoteLabel(row.got, locale) : "missing",
    confidence: missConfidence(row, compared.alignmentCost, compared.expectedCount),
    verdict: null,
    verdictAt: null,
    evidence: evidence({
      pitchClassEnergy: row.energy,
      alignmentCost: compared.alignmentCost,
      onsetProbability: row.onset,
    }),
  }));
}

function gapTime(index: number, heard: HeardPitchNote[], assigned: Map<number, number>) {
  let prev: number | null = null;
  let next: number | null = null;
  for (const [expectedIndex, heardIndex] of assigned) {
    const t = heard[heardIndex]?.tStart;
    if (t == null) continue;
    if (expectedIndex < index && (prev == null || t > prev)) prev = t;
    if (expectedIndex > index && (next == null || t < next)) next = t;
  }
  if (prev != null && next != null) return (prev + next) / 2;
  return prev ?? next ?? heard[0]?.tStart ?? 0;
}

function rankMismatches(rows: LickMismatch[]) {
  return [...rows]
    .sort((a, b) => {
      const byDuration = duration(b.want) - duration(a.want);
      if (Math.abs(byDuration) > 0.05) return byDuration;
      const distance = (row: LickMismatch) => (row.got ? pitchDistance(row.want.midi, row.got.midi) : 6);
      return distance(b) - distance(a);
    })
    .slice(0, 8);
}

/** True when the reference sequence carries real onsets (tutorial pitch), not score melody placeholders. */
function sequenceHasTiming(notes: HeardPitchNote[]) {
  const usable = usableNotes(notes);
  if (usable.length < 2) return false;
  const starts = usable.map((note) => note.tStart);
  return Math.max(...starts) - Math.min(...starts) >= 0.3;
}

const QUICK_REPEAT_REF_GAP = 0.4;
const QUICK_REPEAT_ONSET = 0.12;

function referenceAnchors(
  reference: HeardPitchNote[],
  heard: HeardPitchNote[],
  assigned: Map<number, number>,
) {
  const anchors: { refT: number; heardT: number }[] = [];
  for (const [expectedIndex, heardIndex] of assigned) {
    const ref = reference[expectedIndex];
    const h = heard[heardIndex];
    if (!ref || !h) continue;
    anchors.push({ refT: ref.tStart, heardT: h.tStart });
  }
  return anchors.sort((a, b) => a.refT - b.refT);
}

/** Map a reference onset onto the take clock using DTW anchor pairs; falls back to span stretch. */
function mapReferenceTime(
  t: number,
  reference: HeardPitchNote[],
  heard: HeardPitchNote[],
  assigned: Map<number, number>,
) {
  const anchors = referenceAnchors(reference, heard, assigned);
  if (anchors.length >= 2) {
    if (t <= anchors[0].refT) {
      const a = anchors[0];
      const b = anchors[1];
      const slope = (b.heardT - a.heardT) / Math.max(b.refT - a.refT, 0.01);
      return a.heardT + (t - a.refT) * slope;
    }
    const last = anchors[anchors.length - 1];
    const prev = anchors[anchors.length - 2];
    if (t >= last.refT) {
      const slope = (last.heardT - prev.heardT) / Math.max(last.refT - prev.refT, 0.01);
      return last.heardT + (t - last.refT) * slope;
    }
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i];
      const b = anchors[i + 1];
      if (t >= a.refT && t <= b.refT) {
        const u = (t - a.refT) / Math.max(b.refT - a.refT, 0.01);
        return a.heardT + u * (b.heardT - a.heardT);
      }
    }
  }
  if (anchors.length === 1) {
    return anchors[0].heardT + (t - anchors[0].refT);
  }
  return mapTutorialTime(t, reference, heard);
}

function previousSamePitchRefGap(reference: HeardPitchNote[], index: number) {
  const pc = pitchClass(reference[index].midi);
  for (let j = index - 1; j >= 0; j--) {
    if (pitchClass(reference[j].midi) === pc) {
      return reference[index].tStart - reference[j].tStart;
    }
  }
  return Number.POSITIVE_INFINITY;
}

function onsetTolerance(refGap: number) {
  return refGap < QUICK_REPEAT_REF_GAP ? QUICK_REPEAT_ONSET : PRESENCE_WINDOW;
}

function presenceCenters(
  want: HeardPitchNote,
  targetT: number,
  mappedT: number | null,
) {
  const centers = [targetT];
  if (mappedT != null && Math.abs(mappedT - targetT) > 0.05) centers.push(mappedT);
  return centers;
}

function inPresenceWindow(noteT: number, centers: number[]) {
  return centers.some((center) => Math.abs(noteT - center) <= PRESENCE_WINDOW);
}

/**
 * Pitch is present when an onset is in the windows, or at the mapped slot.
 * A claimed onset counts only when it re-attacks at the mapped slot; quick repeated
 * pitches in the score never reuse a held note from the prior repeat.
 */
function expectedIndexForHeard(assigned: Map<number, number>, heardIndex: number) {
  for (const [expectedIndex, index] of assigned) {
    if (index === heardIndex) return expectedIndex;
  }
  return null;
}

function sustainFromEarlierRepeat(
  expected: HeardPitchNote[],
  expectedIndex: number,
  heardIndex: number | undefined,
  refGap: number,
  assigned: Map<number, number>,
  want: HeardPitchNote,
) {
  if (refGap >= QUICK_REPEAT_REF_GAP) return false;
  const pairedExpected = expectedIndexForHeard(assigned, heardIndex ?? -1);
  if (pairedExpected == null) return false;
  if (pairedExpected >= expectedIndex) return false;
  return pitchClass(expected[pairedExpected].midi) === pitchClass(want.midi);
}

function expectedPitchPresent(
  heard: HeardPitchNote[],
  want: HeardPitchNote,
  expected: HeardPitchNote[],
  expectedIndex: number,
  centers: number[],
  targetT: number,
  mappedT: number | null,
  refGap: number,
  claimed: Set<number>,
  heardIndex: number | undefined,
  assigned: Map<number, number>,
) {
  const slotTol = mappedT != null ? onsetTolerance(refGap) : PRESENCE_WINDOW;
  for (let index = 0; index < heard.length; index++) {
    const note = heard[index];
    if (pitchDistance(note.midi, want.midi) !== 0) continue;
    const inWindow = inPresenceWindow(note.tStart, centers);
    const onSlot = mappedT != null && Math.abs(note.tStart - mappedT) <= slotTol;
    if (!inWindow && !onSlot) continue;
    if (claimed.has(index) && index !== heardIndex) {
      if (sustainFromEarlierRepeat(expected, expectedIndex, index, refGap, assigned, want)) continue;
      if (!onSlot) continue;
    }
    return true;
  }
  return false;
}

/** Align the expected sequence, then flag a note only when its pitch is absent nearby. */
function compareSequence(expected: HeardPitchNote[], heard: HeardPitchNote[]): LickCompare | null {
  if (expected.length < 3 || heard.length === 0) return null;
  const aligned = alignWithShift(expected, heard);
  if (aligned.shift > 0 && aligned.shift <= 7) {
    return {
      shift: aligned.shift,
      tuningFlat: 0,
      mismatches: [],
      matchedRatio: 1,
      alignmentCost: aligned.cost,
      expectedCount: expected.length,
    };
  }
  if (aligned.shift < 0) {
    return {
      shift: 0,
      tuningFlat: aligned.shift,
      mismatches: [],
      matchedRatio: 1,
      alignmentCost: aligned.cost,
      expectedCount: expected.length,
    };
  }
  const assigned = new Map<number, number>();
  for (const step of aligned.steps) {
    if (step.heardIndex == null) continue;
    assigned.set(step.expectedIndex, step.heardIndex);
  }
  const claimed = new Set(assigned.values());
  const useReferenceClock = sequenceHasTiming(expected);
  const mismatches: LickMismatch[] = [];
  let matched = 0;
  for (let i = 0; i < expected.length; i++) {
    const want = expected[i];
    const heardIndex = assigned.get(i);
    const targetT = heardIndex != null ? heard[heardIndex].tStart : gapTime(i, heard, assigned);
    const mappedT = useReferenceClock ? mapReferenceTime(want.tStart, expected, heard, assigned) : null;
    const refGap = useReferenceClock ? previousSamePitchRefGap(expected, i) : Number.POSITIVE_INFINITY;
    const centers = presenceCenters(want, targetT, mappedT);
    const window = heard.filter((note, index) => {
      if (!inPresenceWindow(note.tStart, centers)) return false;
      if (claimed.has(index) && index !== heardIndex) return false;
      return true;
    });
    let present = false;
    if (refGap < QUICK_REPEAT_REF_GAP) {
      const tight = heard.filter((note, index) => {
        if (Math.abs(note.tStart - targetT) > PRESENCE_WINDOW) return false;
        if (claimed.has(index) && index !== heardIndex) return false;
        return pitchDistance(note.midi, want.midi) === 0;
      });
      present = tight.length > 0;
    } else {
      present = expectedPitchPresent(
        heard,
        want,
        expected,
        i,
        centers,
        targetT,
        mappedT,
        refGap,
        claimed,
        heardIndex,
        assigned,
      );
    }
    if (present) {
      matched += 1;
      continue;
    }
    const near = window.filter((note) => pitchDistance(note.midi, want.midi) === 1);
    const got = near.length > 0 ? loudest(near) : null;
    const weight = window.reduce((sum, note) => sum + duration(note), 0);
    const exactInWindow = window.filter((note) => pitchDistance(note.midi, want.midi) === 0);
    const energy = weight === 0 ? 0 : exactInWindow.reduce((sum, note) => sum + duration(note), 0) / weight;
    mismatches.push({
      want,
      got,
      targetT,
      semitone: got != null,
      energy,
      onset: got ? Math.min(1, duration(got)) : 0,
      windowCount: window.length,
    });
  }
  return {
    shift: 0,
    tuningFlat: 0,
    mismatches: rankMismatches(mismatches),
    matchedRatio: matched / expected.length,
    alignmentCost: aligned.cost,
    expectedCount: expected.length,
  };
}

function melodyCompare(heard: HeardPitchNote[], score: ScoreJson | null): LickCompare | null {
  const expected = expectedMelody(score);
  const notes = usableNotes(heard);
  if (expected.length < 3 || notes.length === 0) return null;
  return compareSequence(
    expected.map((row) => ({ tStart: 0, tEnd: null, midi: row.midi, name: row.name })),
    notes,
  );
}

function tutorialCompare(heard: HeardPitchNote[], tutorial: HeardPitchNote[]): LickCompare | null {
  const expected = usableNotes(tutorial);
  const notes = usableNotes(heard);
  if (expected.length < 3 || !isMostlyMelody(expected) || notes.length === 0) return null;
  return compareSequence(expected, notes);
}

/** Lick notes whose pitch is missing. A constant key shift returns no per-note pairs. */
export function pitchMismatches(heard: HeardPitchNote[], tutorial: HeardPitchNote[]) {
  const compared = tutorialCompare(heard, tutorial);
  if (!compared || compared.shift !== 0) return [];
  return compared.mismatches.flatMap((row) => (row.got ? [{ want: row.want, got: row.got }] : []));
}

function loudest(notes: HeardPitchNote[]) {
  return notes.reduce((a, b) => (duration(b) > duration(a) ? b : a));
}

function expandCueWindows(cues: TutorialCue[]): TutorialCue[] {
  const out: TutorialCue[] = [];
  for (const cue of cues) {
    const fromTopic = chordsInText(cue.topic);
    const chords = fromTopic.length > 0 ? fromTopic : chordsInText(cue.instruction);
    const start = cue.tStart;
    const end = cue.tEnd != null && cue.tEnd > start ? cue.tEnd : start + 2;
    if (chords.length < 2) {
      out.push(chords[0] ? { ...cue, topic: chords[0].symbol } : cue);
      continue;
    }
    const span = end - start;
    for (let i = 0; i < chords.length; i++) {
      out.push({
        ...cue,
        tStart: start + (i / chords.length) * span,
        tEnd: start + ((i + 1) / chords.length) * span,
        topic: chords[i].symbol,
        instruction: chords[i].symbol,
      });
    }
  }
  return out;
}

function noteSpan(notes: HeardPitchNote[]) {
  const usable = usableNotes(notes);
  if (usable.length === 0) return null;
  const start = usable[0].tStart;
  const end = Math.max(...usable.map((note) => note.tEnd ?? note.tStart));
  return { start, end, span: Math.max(end - start, 0.5) };
}

/** Stretch a time on the tutorial clock onto the take clock using heard-note spans. */
export function mapTutorialTime(t: number, tutorial: HeardPitchNote[], student: HeardPitchNote[]) {
  const from = noteSpan(tutorial);
  const to = noteSpan(student);
  if (!from || !to) return t;
  return to.start + ((t - from.start) / from.span) * to.span;
}

function trimCountIn(notes: HeardPitchNote[]) {
  let rest = notes;
  while (rest.length >= 2) {
    const gap = rest[1].tStart - (rest[0].tEnd ?? rest[0].tStart);
    if (gap >= 0.35 && duration(rest[0]) <= 0.3) rest = rest.slice(1);
    else break;
  }
  return rest;
}

function weightsBetween(notes: HeardPitchNote[], start: number, end: number) {
  const inside: HeardPitchNote[] = [];
  const weights = new Map<number, number>();
  for (const note of notes) {
    const noteEnd = note.tEnd ?? note.tStart;
    const overlap = Math.min(noteEnd, end) - Math.max(note.tStart, start);
    if (overlap <= 0) continue;
    inside.push(note);
    const pc = pitchClass(note.midi);
    weights.set(pc, (weights.get(pc) ?? 0) + overlap);
  }
  return { inside, weights };
}

/** Stable chord regions on the take clock. Null when the changes are not clear. */
function detectChordSpans(notes: HeardPitchNote[]) {
  if (notes.length < 4) return null;
  const start = notes[0].tStart;
  const end = Math.max(...notes.map((note) => note.tEnd ?? note.tStart));
  if (end - start < 1.5) return null;
  const win = 0.9;
  const step = 0.2;
  const samples: { t: number; symbol: string | null }[] = [];
  for (let t = start; t < end; t += step) {
    const { weights } = weightsBetween(notes, t, Math.min(end, t + win));
    const chord = bestChord(weights);
    samples.push({ t, symbol: chord ? pcName(chord.root) : null });
  }
  const spans: { tStart: number; tEnd: number }[] = [];
  let current: { symbol: string; tStart: number } | null = null;
  let pendingSymbol = "";
  let pendingStart = 0;
  let pendingCount = 0;
  for (const sample of samples) {
    const symbol = sample.symbol;
    if (!symbol) continue;
    if (current && current.symbol === symbol) {
      pendingCount = 0;
      continue;
    }
    if (pendingCount > 0 && pendingSymbol === symbol) {
      pendingCount += 1;
      if (pendingCount >= 3) {
        if (current) spans.push({ tStart: current.tStart, tEnd: pendingStart });
        current = { symbol: pendingSymbol, tStart: pendingStart };
        pendingCount = 0;
      }
      continue;
    }
    pendingSymbol = symbol;
    pendingStart = sample.t;
    pendingCount = 1;
  }
  if (current) spans.push({ tStart: current.tStart, tEnd: end });
  return spans.length >= 2 ? spans : null;
}

function chordIssues(
  heard: HeardPitchNote[],
  score: ScoreJson | null,
  cues: TutorialCue[],
  tutorialNotes: HeardPitchNote[] = [],
): CompareIssue[] {
  const symbols = sectionChords(score);
  const notes = trimCountIn(usableNotes(heard));
  if (notes.length === 0 || (cues.length === 0 && symbols.length === 0)) return [];

  const t0 = notes[0].tStart;
  const t1 = notes[notes.length - 1].tStart;
  const span = Math.max(t1 - t0, 1);
  const allowBar = (score?.barCount ?? 0) > 0;
  const fromCues = cues.length > 0;
  const mapTime = (t: number) =>
    fromCues && tutorialNotes.length > 0 ? mapTutorialTime(t, tutorialNotes, heard) : t;

  const windows: TutorialCue[] =
    fromCues
      ? expandCueWindows(cues)
      : symbols.map((symbol, index) => ({
          tStart: t0 + (index / Math.max(symbols.length, 1)) * span,
          tEnd: t0 + ((index + 1) / Math.max(symbols.length, 1)) * span,
          topic: symbol,
          instruction: symbol,
          bar: null,
        }));

  const spans = detectChordSpans(notes);
  const useSpans = Boolean(spans && windows.length >= 2 && spans.length === windows.length);
  const limited = windows.slice(0, 8);
  const issues: CompareIssue[] = [];
  for (let i = 0; i < limited.length && issues.length < 8; i++) {
    const cue = limited[i];
    const parsed = firstChordInText(cue.topic) || firstChordInText(cue.instruction);
    if (!parsed) continue;
    const rawStart = cue.tStart;
    const rawEnd = cue.tEnd != null && cue.tEnd > rawStart ? cue.tEnd : (limited[i + 1]?.tStart ?? rawStart + 2);

    const start = useSpans && spans ? spans[i].tStart : mapTime(rawStart);
    const end = useSpans && spans ? spans[i].tEnd : mapTime(rawEnd);
    const { inside, weights } = weightsBetween(notes, start, end);
    if (inside.length === 0) continue;
    let total = 0;
    for (const weight of weights.values()) total += weight;
    const rootEnergy = total === 0 ? 0 : (weights.get(parsed.root) ?? 0) / total;
    if (rootEnergy >= 0.25) continue;
    const stamp = loudest(inside);
    issues.push({
      type: "chord_not_ringing",
      bar: allowBar ? cue.bar : null,
      tStart: stamp.tStart,
      tEnd: stamp.tEnd,
      expected: parsed.symbol,
      observed: "not ringing",
      confidence: chordConfidence(rootEnergy),
      verdict: null,
      verdictAt: null,
      evidence: evidence({ pitchClassEnergy: rootEnergy, alignmentCost: null, onsetProbability: null }),
    });
  }
  return issues;
}

export type PitchOverlayContext = {
  silenceRatio?: number | null;
  durationS?: number | null;
  pitchError?: string | null;
  locale?: LocaleLabel;
  takeBpm?: number | null;
  referenceBpm?: number | null;
  allowFasterTempo?: boolean;
  clippingRatio?: number | null;
  rmsMean?: number | null;
  tuningCents?: number | null;
};

export function judgePitchTake(input: {
  usable: number;
  pitchError?: string | null;
  silenceRatio?: number | null;
  durationS?: number | null;
  matchedRatio?: number | null;
  clippingRatio?: number | null;
}): "ok" | "weak" {
  if (input.pitchError) return "weak";
  if (recordingIsWeak(input)) return "weak";
  if (input.usable < 3) return "weak";
  const duration = input.durationS ?? 0;
  const silence = input.silenceRatio ?? 0;
  if (duration >= 8 && silence >= 0.85 && input.usable / duration < 0.25) return "weak";
  if (input.matchedRatio != null && input.matchedRatio < 0.2) return "weak";
  return "ok";
}

const UNSAFE_FACT = /\b(buzz|mute|strum(?:ming|-direction)?)\b/i;

function tempoIssue(context: PitchOverlayContext): CompareIssue | null {
  const locale = context.locale === "en" ? "en" : "vi";
  const reference = context.referenceBpm ?? null;
  const take = context.takeBpm ?? null;
  const direction = tempoMismatch(reference, take);
  if (reference == null || take == null || !direction) return null;
  const allowFaster = context.allowFasterTempo === true;
  if (direction === "slow" && !allowFaster) return null;
  return {
    type: "tempo_vs_target",
    bar: null,
    tStart: 0,
    tEnd: null,
    expected: tempoTargetLabel(reference, locale),
    observed: tempoObservedLabel(take, direction, locale),
    confidence: 0.8,
    verdict: null,
    verdictAt: null,
    evidence: evidence({ pitchClassEnergy: null, alignmentCost: null, onsetProbability: null }),
  };
}

function keptGeminiIssues(issues: CompareIssue[]) {
  return issues.filter((issue) => {
    if (
      issue.type === "pitch" ||
      issue.type === "chord" ||
      issue.type === "timing" ||
      issue.type === "technique" ||
      issue.type === "missing"
    ) {
      return false;
    }
    if (issue.type === "tempo_vs_target" || issue.type === "chord_not_ringing" || issue.type === "melody_note_missing") {
      return false;
    }
    if (UNSAFE_FACT.test(issue.expected) || UNSAFE_FACT.test(issue.observed)) return false;
    return true;
  });
}

/**
 * Basic Pitch is the pitch source. Gemini does not write tempo, chord, or melody facts.
 * A missing melody note is a pitch class absent within 280ms. A 1-semitone miss is a teacher bar.
 * Cents of detune are a tune line, not per-note misses. Chord facts only say the expected chord did not ring.
 */
export function overlayPitchIssues(
  observations: CompareObservations,
  heard: HeardPitchNote[],
  score: ScoreJson | null,
  cues: TutorialCue[] = [],
  tutorialNotes: HeardPitchNote[] = [],
  context: PitchOverlayContext = {},
): CompareObservations {
  const locale: LocaleLabel = context.locale === "en" ? "en" : "vi";
  const other = keptGeminiIssues(observations.issues);
  const usable = usableNotes(heard);
  const recordingWeak = recordingIsWeak({ clippingRatio: context.clippingRatio });
  if (recordingWeak) {
    return {
      ...observations,
      pitchJudge: "weak",
      issues: other,
      nextPractice: recordingTip(locale),
    };
  }

  const cents = context.tuningCents;
  if (cents != null && Number.isFinite(cents) && Math.abs(cents) >= TUNING_CENTS_BAR) {
    const pitchJudge = judgePitchTake({
      usable: usable.length,
      pitchError: context.pitchError,
      silenceRatio: context.silenceRatio,
      durationS: context.durationS,
    });
    const tune = centsTuneIssue(usable, locale);
    const tempo = pitchJudge === "weak" ? null : tempoIssue(context);
    return {
      ...observations,
      pitchJudge,
      issues: pitchJudge === "weak" ? other : [...other, tune, ...(tempo ? [tempo] : [])],
    };
  }

  const melody = expectedMelody(score);
  const chords = sectionChords(score);
  let matchedRatio: number | null = null;
  let pitchIssues: CompareIssue[] = [];
  if (usable.length >= 3) {
    if (tutorialNotes.length >= 3 && isMostlyMelody(tutorialNotes)) {
      const compared = tutorialCompare(heard, tutorialNotes);
      if (compared) {
        matchedRatio = compared.matchedRatio;
        pitchIssues = issuesFromLick(compared, usable, locale);
      }
    } else if (melody.length >= 3 && melody.length >= chords.length) {
      const compared = melodyCompare(heard, score);
      if (compared) {
        matchedRatio = compared.matchedRatio;
        pitchIssues = issuesFromLick(compared, usable, locale);
      }
    } else {
      pitchIssues = chordIssues(heard, score, cues, tutorialNotes);
    }
  }
  const pitchJudge = judgePitchTake({
    usable: usable.length,
    pitchError: context.pitchError,
    silenceRatio: context.silenceRatio,
    durationS: context.durationS,
    matchedRatio,
    clippingRatio: context.clippingRatio,
  });
  const tempo = pitchJudge === "weak" ? null : tempoIssue(context);
  const gated = gatePitchIssues(pitchIssues, locale, tempo);
  return {
    ...observations,
    pitchJudge,
    nextPractice: gated.hint || observations.nextPractice || "",
    issues: pitchJudge === "weak" ? other : [...other, ...gated.kept],
  };
}
