import { useLayoutEffect, useMemo, useRef } from "react";
import { keyboardKeys, midiToPitch, type Spelling } from "../lib/keyboard";
import { displayPitch } from "../lib/notes";

const WHITE_W = 40; // px
const BLACK_W = 26;

interface Props {
  /** MIDI numbers to highlight (notes already in the song). */
  active: Set<number>;
  spelling: Spelling;
  onKey: (pitch: string) => void;
}

/** Compact, horizontally scrollable 88-key keyboard (DESIGN.md §5.4). */
export function PianoKeyboard({ active, spelling, onKey }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const keys = useMemo(() => keyboardKeys(), []);
  const whiteCount = keys.filter((k) => !k.black).length;

  // Start scrolled so C3 is near the left: covers bass through tenor/soprano.
  useLayoutEffect(() => {
    const c3 = keys.find((k) => k.midi === 48)!;
    if (scroller.current) scroller.current.scrollLeft = c3.whiteIndex * WHITE_W - WHITE_W / 2;
  }, [keys]);

  return (
    <div className="keyboard" ref={scroller}>
      <div className="keyboard-inner" style={{ width: whiteCount * WHITE_W }}>
        {keys.map((k) => {
          const pitch = midiToPitch(k.midi, spelling);
          const left = k.black ? (k.whiteIndex + 1) * WHITE_W - BLACK_W / 2 : k.whiteIndex * WHITE_W;
          const isC = k.midi % 12 === 0;
          return (
            <button
              key={k.midi}
              type="button"
              className={`key ${k.black ? "black" : "white"}${active.has(k.midi) ? " on" : ""}`}
              style={{ left, width: k.black ? BLACK_W : WHITE_W }}
              aria-label={`Add ${displayPitch(pitch)}`}
              data-pitch={pitch}
              onClick={() => onKey(pitch)}
            >
              {isC && <span className="key-label">{pitch}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
