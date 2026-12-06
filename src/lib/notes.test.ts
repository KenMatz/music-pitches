import { describe, expect, it } from "vitest";
import { displayPitch, midiToFrequency, parseNote, parseNoteList, pitchToMidi } from "./notes";

describe("parseNote", () => {
  it.each([
    ["C4", "C4", 60],
    ["A4", "A4", 69],
    ["Bb2", "Bb2", 46],
    ["bb2", "Bb2", 46],
    ["B♭2", "Bb2", 46],
    ["A#3", "A#3", 58],
    ["a♯3", "A#3", 58],
    ["Cb4", "Cb4", 59],
    ["B#3", "B#3", 60],
    ["Ebb4", "Ebb4", 62],
    ["F##3", "F##3", 55],
    ["A0", "A0", 21],
    ["C8", "C8", 108],
  ])("%s -> %s (MIDI %i)", (input, pitch, midi) => {
    const r = parseNote(input);
    expect(r).toEqual({ ok: true, note: { pitch, midi, octaveAssumed: false } });
  });

  it("assumes octave 4 when none is given", () => {
    expect(parseNote("Bb")).toEqual({ ok: true, note: { pitch: "Bb4", midi: 70, octaveAssumed: true } });
    expect(parseNote("b")).toEqual({ ok: true, note: { pitch: "B4", midi: 71, octaveAssumed: true } });
  });

  it.each(["H4", "", "Bb2x", "4C", "C#b4", "G#9", "Ab0"])("rejects %j", (input) => {
    expect(parseNote(input).ok).toBe(false);
  });
});

describe("parseNoteList", () => {
  it("splits on spaces and commas and keeps order", () => {
    const r = parseNoteList(" Bb2, F3  D4,Bb4 ");
    expect(r.errors).toEqual([]);
    expect(r.notes.map((n) => n.pitch)).toEqual(["Bb2", "F3", "D4", "Bb4"]);
  });

  it("reports bad tokens without dropping good ones", () => {
    const r = parseNoteList("C4 X9 E4");
    expect(r.notes.map((n) => n.pitch)).toEqual(["C4", "E4"]);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain("X9");
  });

  it("returns nothing for empty input", () => {
    expect(parseNoteList("   ")).toEqual({ notes: [], errors: [] });
  });
});

describe("pitch math", () => {
  it("A4 is 440 Hz and octaves double", () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(81)).toBeCloseTo(880);
    expect(midiToFrequency(pitchToMidi("C4"))).toBeCloseTo(261.626, 2);
    expect(midiToFrequency(pitchToMidi("Bb2"))).toBeCloseTo(116.541, 2);
  });

  it("pitchToMidi throws on invalid pitch", () => {
    expect(() => pitchToMidi("nope")).toThrow();
  });
});

describe("displayPitch", () => {
  it("uses music symbols", () => {
    expect(displayPitch("Bb2")).toBe("B♭2");
    expect(displayPitch("Bbb2")).toBe("B♭♭2");
    expect(displayPitch("F#4")).toBe("F♯4");
    expect(displayPitch("C4")).toBe("C4");
  });
});
