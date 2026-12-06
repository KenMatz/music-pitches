// Note parsing and pitch math. Scientific pitch notation: middle C = C4 = MIDI 60.

import type { Note } from "./types";

export const DEFAULT_OCTAVE = 4;
/** Accept the range of an 88-key piano: A0 (21) to C8 (108). */
export const MIN_MIDI = 21;
export const MAX_MIDI = 108;

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export interface ParsedNote {
  /** Canonical spelling, keeping the user's choice of flat or sharp: "Bb2". */
  pitch: string;
  midi: number;
  /** True when the user gave no octave and DEFAULT_OCTAVE was assumed. */
  octaveAssumed: boolean;
}

export type ParseResult = { ok: true; note: ParsedNote } | { ok: false; error: string };

// Letter, then up to two accidentals (#, ♯, b, ♭), then an optional octave.
// "bb2" reads as letter B + flat + octave 2.
const NOTE_RE = /^([A-Ga-g])([#♯b♭]{0,2})(-?\d+)?$/;

export function parseNote(token: string): ParseResult {
  const m = NOTE_RE.exec(token.trim());
  if (!m) return { ok: false, error: `"${token}" isn't a note (try Bb3, F#4, C4)` };
  const letter = m[1]!.toUpperCase();
  const accRaw = m[2] ?? "";
  const octaveAssumed = m[3] === undefined;
  const octave = octaveAssumed ? DEFAULT_OCTAVE : Number(m[3]);

  const acc = accRaw.replace(/♯/g, "#").replace(/♭/g, "b");
  if (acc.length === 2 && acc[0] !== acc[1]) {
    return { ok: false, error: `"${token}" mixes sharp and flat` };
  }
  const shift = [...acc].reduce((s, c) => s + (c === "#" ? 1 : -1), 0);
  const midi = (octave + 1) * 12 + LETTER_PC[letter]! + shift;
  if (midi < MIN_MIDI || midi > MAX_MIDI) {
    return { ok: false, error: `"${token}" is outside the piano range (A0–C8)` };
  }
  return { ok: true, note: { pitch: `${letter}${acc}${octave}`, midi, octaveAssumed } };
}

export interface NoteListResult {
  notes: ParsedNote[];
  errors: string[];
}

/** Parse "Bb2 F3, D4 Bb4". Separators: whitespace and commas. */
export function parseNoteList(text: string): NoteListResult {
  const tokens = text.split(/[\s,]+/).filter(Boolean);
  const notes: ParsedNote[] = [];
  const errors: string[] = [];
  for (const t of tokens) {
    const r = parseNote(t);
    if (r.ok) notes.push(r.note);
    else errors.push(r.error);
  }
  return { notes, errors };
}

export function formatNotes(notes: Note[]): string {
  return notes.map((n) => n.pitch).join(" ");
}

export function pitchToMidi(pitch: string): number {
  const r = parseNote(pitch);
  if (!r.ok) throw new Error(r.error);
  return r.note.midi;
}

/** Equal temperament, A4 = 440 Hz (DESIGN.md §5.1). */
export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

/** Show flats and sharps with music symbols: "Bb2" -> "B♭2". */
export function displayPitch(pitch: string): string {
  const symbols: Record<string, string> = { b: "♭", bb: "♭♭", "#": "♯", "##": "♯♯" };
  return pitch.replace(/^([A-G])(bb|b|##|#)/, (_, letter: string, acc: string) => letter + symbols[acc]);
}
