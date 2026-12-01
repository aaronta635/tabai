import { alignWithShift, pitchDistance } from "@/lib/align";
import { PITCH_OVERLAY_VERSION } from "@/lib/constants";
import { bestChord, chordsInText, firstChordInText, pcName, pitchClass } from "@/lib/chord-tones";
import { notePositionLabel, type LocaleLabel } from "@/lib/fretboard";
import { tempoCue } from "@/lib/tempo-cue";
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
const RMS_WEAK = 0.015;
const NOTE_CONFIDENCE_WEAK = 0.35;
const FACT_CONFIDENCE_MIN = 0.75;
const MAX_FACT_BARS = 2;

type LickMismatch = {
  want: HeardPitchNote;
  got: HeardPitchNote | null;
  targetT: number;
  semitone: boolean;
  energy: number;
  onset: number;
};

type LickCompare = {
  shift: number;
  /** Negative semitone count when the take is flat. Never treated as a capo. */
  tuningFlat: number;
  mismatches: LickMismatch[];
  matchedRatio: number;
  alignmentCost: number;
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

function missConfidence(energy: number, onset: number, semitone: boolean) {
  const absent = 1 - Math.min(1, energy);
  if (semitone) return clamp01(0.75 * absent + 0.25 * Math.min(1, Math.max(onset, 0.4)));
  return clamp01(0.85 * absent + 0.1 * onset);
}

function chordConfidence(rootEnergy: number) {
  return clamp01(1 - rootEnergy / 0.25);
}

function medianNoteConfidence(notes: HeardPitchNote[]) {
  const values = notes
    .map((note) => note.confidence)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  const mid = Math.floor(values.length / 2);
  const odd = values.length % 2 === 1 ? values[mid] : null;
  if (odd != null) return odd;
  const lo = values[mid - 1];
  const hi = values[mid];
  if (lo == null || hi == null) return lo ?? hi ?? null;
  return (lo + hi) / 2;
}

function detuneNotes(notes: HeardPitchNote[], cents: number | null | undefined) {
  if (cents == null || !Number.isFinite(cents) || Math.abs(cents) >= TUNING_CENTS_BAR) return notes;
  const shift = cents / 100;
  return notes.map((note) => ({ ...note, midi: note.midi - shift }));
}

function recordingTip(locale: LocaleLabel) {
  return locale === "en"
    ? "Move the phone closer and record in a quiet room."
    : "Đưa điện thoại lại gần và thu ở chỗ yên.";
}

function checkHint(tStart: number, locale: LocaleLabel) {
  const clock = formatClock(tStart);
  return locale === "en" ? `Check this part at ${clock}.` : `Nghe lại đoạn ${clock}.`;
}

function recordingIsWeak(input: {
  clippingRatio?: number | null;
  rmsMean?: number | null;
  noteConfidence?: number | null;
}) {
  if (input.clippingRatio != null && input.clippingRatio >= CLIPPING_WEAK) return true;
  if (input.rmsMean != null && input.rmsMean > 0 && input.rmsMean < RMS_WEAK) return true;
  if (input.noteConfidence != null && input.noteConfidence < NOTE_CONFIDENCE_WEAK) return true;
  return false;
}

function gatePitchIssues(issues: CompareIssue[], locale: LocaleLabel) {
  const scored = issues.map((issue) => ({
    ...issue,
    confidence: issue.confidence,
  }));
  const strong = scored
    .filter((issue) => issue.confidence >= FACT_CONFIDENCE_MIN)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, MAX_FACT_BARS);
  const dropped = scored.find((issue) => issue.confidence < FACT_CONFIDENCE_MIN && issue.tStart != null);
  return {
    kept: strong,
    hint: strong.length === 0 && dropped?.tStart != null ? checkHint(dropped.tStart, locale) : null,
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

function centsTuneIssue(heard: HeardPitchNote[], cents: number, locale: LocaleLabel): CompareIssue {
  const abs = Math.round(Math.abs(cents));
  const flat = cents < 0;
  return {
    type: "wrong_pitch_semitone",
    bar: null,
    tStart: heard[0]?.tStart ?? 0,
    tEnd: null,
    expected: "original pitch",
    observed:
      locale === "en"
        ? `about ${abs} cents ${flat ? "flat" : "sharp"}`
        : `lệch khoảng ${abs} cents ${flat ? "chùng" : "căng"}`,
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
  return compared.mismatches.map(({ want, got, targetT, semitone, energy, onset }) => ({
    type: semitone ? "wrong_pitch_semitone" : "melody_note_missing",
    bar: null,
    tStart: got?.tStart ?? targetT,
    tEnd: got?.tEnd ?? null,
    expected: scoreNoteLabel(want, locale),
    observed: semitone && got ? scoreNoteLabel(got, locale) : "missing",
    confidence: missConfidence(energy, onset, semitone),
    verdict: null,
    verdictAt: null,
    evidence: evidence({
      pitchClassEnergy: energy,
      alignmentCost: compared.alignmentCost,
      onsetProbability: onset,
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

/** Align the expected sequence, then flag a note only when its pitch is absent nearby. */
function compareSequence(expected: HeardPitchNote[], heard: HeardPitchNote[]): LickCompare | null {
  if (expected.length < 3 || heard.length === 0) return null;
  const aligned = alignWithShift(expected, heard);
  if (aligned.shift > 0 && aligned.shift <= 7) {
    return { shift: aligned.shift, tuningFlat: 0, mismatches: [], matchedRatio: 1, alignmentCost: aligned.cost };
  }
  if (aligned.shift < 0) {
    return { shift: 0, tuningFlat: aligned.shift, mismatches: [], matchedRatio: 1, alignmentCost: aligned.cost };
  }
  const assigned = new Map<number, number>();
  for (const step of aligned.steps) {
    if (step.heardIndex == null) continue;
    assigned.set(step.expectedIndex, step.heardIndex);
  }
  const claimed = new Set(assigned.values());
  const mismatches: LickMismatch[] = [];
  let matched = 0;
  for (let i = 0; i < expected.length; i++) {
    const want = expected[i];
    const heardIndex = assigned.get(i);
    const targetT = heardIndex != null ? heard[heardIndex].tStart : gapTime(i, heard, assigned);
    const window = heard.filter((note, index) => {
      if (Math.abs(note.tStart - targetT) > PRESENCE_WINDOW) return false;
      if (claimed.has(index) && index !== heardIndex) return false;
      return true;
    });
    const exact = window.filter((note) => pitchDistance(note.midi, want.midi) === 0);
    if (exact.length > 0) {
      matched += 1;
      continue;
    }
    const near = window.filter((note) => pitchDistance(note.midi, want.midi) === 1);
    const got = near.length > 0 ? loudest(near) : null;
    const weight = window.reduce((sum, note) => sum + duration(note), 0);
    const energy = weight === 0 ? 0 : exact.reduce((sum, note) => sum + duration(note), 0) / weight;
    mismatches.push({
      want,
      got,
      targetT,
      semitone: got != null,
      energy,
      onset: got ? Math.min(1, duration(got)) : 0,
    });
  }
  return {
    shift: 0,
    tuningFlat: 0,
    mismatches: rankMismatches(mismatches),
    matchedRatio: matched / expected.length,
    alignmentCost: aligned.cost,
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
  rmsMean?: number | null;
  noteConfidence?: number | null;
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
  const line = tempoCue(context.referenceBpm ?? null, context.takeBpm ?? null, context.locale === "en" ? "en" : "vi", {
    allowFaster: context.allowFasterTempo === true,
  });
  if (!line) return null;
  return {
    type: "tempo_vs_target",
    bar: null,
    tStart: 0,
    tEnd: null,
    expected: String(Math.round(context.referenceBpm ?? 0)),
    observed: String(Math.round(context.takeBpm ?? 0)),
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
  const noteConfidence = medianNoteConfidence(usable);
  const recordingWeak = recordingIsWeak({
    clippingRatio: context.clippingRatio,
    rmsMean: context.rmsMean,
    noteConfidence,
  });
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
    const tune = centsTuneIssue(usable, cents, locale);
    return {
      ...observations,
      pitchJudge,
      issues: pitchJudge === "weak" ? other : [...other, tune],
    };
  }

  const shifted = detuneNotes(heard, cents);
  const shiftedUsable = usableNotes(shifted);
  const melody = expectedMelody(score);
  const chords = sectionChords(score);
  let matchedRatio: number | null = null;
  let pitchIssues: CompareIssue[] = [];
  if (shiftedUsable.length >= 3) {
    if (tutorialNotes.length >= 3 && isMostlyMelody(tutorialNotes)) {
      const compared = tutorialCompare(shifted, tutorialNotes);
      if (compared) {
        matchedRatio = compared.matchedRatio;
        pitchIssues = issuesFromLick(compared, shiftedUsable, locale);
      }
    } else if (melody.length >= 3 && melody.length >= chords.length) {
      const compared = melodyCompare(shifted, score);
      if (compared) {
        matchedRatio = compared.matchedRatio;
        pitchIssues = issuesFromLick(compared, shiftedUsable, locale);
      }
    } else {
      pitchIssues = chordIssues(shifted, score, cues, tutorialNotes);
    }
  }
  const gated = gatePitchIssues(pitchIssues, locale);
  const pitchJudge = judgePitchTake({
    usable: usable.length,
    pitchError: context.pitchError,
    silenceRatio: context.silenceRatio,
    durationS: context.durationS,
    matchedRatio,
    clippingRatio: context.clippingRatio,
    rmsMean: context.rmsMean,
    noteConfidence,
  });
  const tempo = pitchJudge === "weak" ? null : tempoIssue(context);
  const base = pitchJudge === "weak" ? other : [...other, ...gated.kept];
  return {
    ...observations,
    pitchJudge,
    nextPractice: gated.hint || observations.nextPractice || "",
    issues: tempo ? [...base, tempo] : base,
  };
}
