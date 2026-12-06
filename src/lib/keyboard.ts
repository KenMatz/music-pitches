// Piano keyboard layout for the song editor (DESIGN.md §5.4).

import { MAX_MIDI, MIN_MIDI } from "./notes";

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const BLACK = new Set([1, 3, 6, 8, 10]);

export type Spelling = "flat" | "sharp";

export function isBlackKey(midi: number): boolean {
  return BLACK.has(((midi % 12) + 12) % 12);
}

/** Canonical pitch name for a key, e.g. 58 -> "Bb3" (flat) or "A#3" (sharp). */
export function midiToPitch(midi: number, spelling: Spelling = "flat"): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${(spelling === "flat" ? FLAT_NAMES : SHARP_NAMES)[pc]}${octave}`;
}

export interface KeyInfo {
  midi: number;
  black: boolean;
  /** For black keys: index of the white key to its left. */
  whiteIndex: number;
}

/** Keys from MIN_MIDI (A0) to MAX_MIDI (C8), with white-key positions. */
export function keyboardKeys(lo = MIN_MIDI, hi = MAX_MIDI): KeyInfo[] {
  const keys: KeyInfo[] = [];
  let white = -1;
  for (let m = lo; m <= hi; m++) {
    const black = isBlackKey(m);
    if (!black) white++;
    keys.push({ midi: m, black, whiteIndex: white });
  }
  return keys;
}
