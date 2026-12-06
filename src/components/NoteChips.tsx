import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { displayPitch } from "../lib/notes";
import type { Note } from "../lib/types";

const PART_LABELS = ["Bass", "Baritone", "Lead", "Tenor", "Soprano", "Alto", "Mezzo"];

interface Props {
  notes: Note[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onLabel: (index: number, label: string) => void;
  onPlay: (pitch: string) => void;
}

const chipId = (i: number) => `chip-${i}`;

/** Note chips: tap to select and preview, drag to reorder (DESIGN.md §5.4). */
export function NoteChips({ notes, selected, onSelect, onMove, onRemove, onLabel, onPlay }: Props) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Press and hold to drag on touch screens, so swiping still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    // No keyboard sensor: it would capture Enter/Space. The ◀ ▶ buttons in
    // the chip panel reorder without dragging.
  );

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = Number(String(e.active.id).slice(5));
    const to = Number(String(e.over.id).slice(5));
    onMove(from, to);
    onSelect(to);
  };

  if (notes.length === 0) return null;
  const sel = selected !== null && selected < notes.length ? selected : null;

  return (
    <div className="chips-wrap">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={notes.map((_, i) => chipId(i))} strategy={rectSortingStrategy}>
          <ol className="chips" aria-label="Notes. Tap a note to edit it; press and hold to drag.">
            {notes.map((n, i) => (
              <Chip
                key={chipId(i)}
                id={chipId(i)}
                note={n}
                selected={sel === i}
                onTap={() => {
                  onPlay(n.pitch);
                  onSelect(sel === i ? null : i);
                }}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {sel !== null && (
        <div className="chip-panel" aria-label={`Edit note ${sel + 1}`}>
          <div className="row">
            <button type="button" onClick={() => onPlay(notes[sel]!.pitch)}>
              ▶ Play
            </button>
            <button type="button" aria-label="Move earlier" disabled={sel === 0} onClick={() => (onMove(sel, sel - 1), onSelect(sel - 1))}>
              ◀
            </button>
            <button
              type="button"
              aria-label="Move later"
              disabled={sel === notes.length - 1}
              onClick={() => (onMove(sel, sel + 1), onSelect(sel + 1))}
            >
              ▶
            </button>
            <button type="button" className="danger" onClick={() => (onRemove(sel), onSelect(null))}>
              Delete
            </button>
          </div>
          <label className="field">
            <span>Part label for {displayPitch(notes[sel]!.pitch)} (optional)</span>
            <input
              list="part-labels"
              value={notes[sel]!.label ?? ""}
              placeholder="e.g. Tenor"
              autoCapitalize="words"
              onChange={(e) => onLabel(sel, e.target.value)}
            />
          </label>
          <datalist id="part-labels">
            {PART_LABELS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  );
}

function Chip({ id, note, selected, onTap }: { id: string; note: Note; selected: boolean; onTap: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`chip${selected ? " selected" : ""}${isDragging ? " dragging" : ""}`}
    >
      <button type="button" className="chip-btn" onClick={onTap} {...attributes} {...listeners} aria-pressed={selected}>
        {displayPitch(note.pitch)}
        {note.label && <small>{note.label}</small>}
      </button>
    </li>
  );
}
