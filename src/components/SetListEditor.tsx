import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { db, deleteSetList, sortByTitle, updateSetList } from "../lib/db";
import { displayPitch } from "../lib/notes";
import { player } from "../lib/player";
import { moveItem, resolveSongs, toggleSongId } from "../lib/setlist";
import type { Song } from "../lib/types";
import { useSettings } from "../useSettings";

interface Props {
  setListId: string;
  onBack: () => void;
  onPerform: () => void;
}

const rowId = (songId: string) => `row-${songId}`;

/** Edit a set list: name, songs, order. Changes save as you go. */
export function SetListEditor({ setListId, onBack, onPerform }: Props) {
  const list = useLiveQuery(() => db.setLists.get(setListId).then((l) => l ?? null), [setListId]);
  const allSongs = useLiveQuery(() => db.songs.toArray().then(sortByTitle), []);
  const settings = useSettings();
  const [name, setName] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");

  // Take the stored name once loaded; after that the input is the source.
  useEffect(() => {
    if (list && name === null) setName(list.name);
  }, [list, name]);

  const songs = useMemo(() => (list && allSongs ? resolveSongs(list, allSongs) : []), [list, allSongs]);
  const ids = songs.map((s) => s.id);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
  );

  if (list === undefined || allSongs === undefined) return null;
  if (list === null) {
    return (
      <div className="page">
        <p className="empty">That set list no longer exists.</p>
        <button onClick={onBack}>Back</button>
      </div>
    );
  }

  const setIds = (next: string[]) => void updateSetList(list.id, { songIds: next });

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ids.indexOf(String(e.active.id).slice(4));
    const to = ids.indexOf(String(e.over.id).slice(4));
    setIds(moveItem(ids, from, to));
  };

  const remove = async () => {
    if (!window.confirm(`Delete the set list “${list.name}”? The songs stay in your library.`)) return;
    await deleteSetList(list.id);
    onBack();
  };

  const startPerformance = () => {
    // A short soft tone during the tap: a sound check, and on iOS it
    // unlocks audio for the rest of the performance.
    player.playNote("C5", settings, 300);
    onPerform();
  };

  const q = query.trim().toLowerCase();
  const pickable = q ? allSongs.filter((s) => s.title.toLowerCase().includes(q)) : allSongs;

  return (
    <div className="page">
      <header className="bar">
        <button onClick={onBack}>‹ Back</button>
        <h1>Set list</h1>
        <button className="primary" onClick={startPerformance} disabled={songs.length === 0}>
          ▶ Perform
        </button>
      </header>

      <div className="editor">
        <label className="field">
          <span>Name</span>
          <input
            value={name ?? ""}
            placeholder="e.g. Spring Concert 2027"
            onChange={(e) => {
              setName(e.target.value);
              void updateSetList(list.id, { name: e.target.value.trim() || "Untitled set list" });
            }}
          />
        </label>

        <div className="field">
          <span className="field-title">
            Songs in performance order ({songs.length})
          </span>
          {songs.length === 0 ? (
            <p className="hint">No songs yet. Add some from your library.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={ids.map(rowId)} strategy={verticalListSortingStrategy}>
                <ol className="set-rows">
                  {songs.map((s, i) => (
                    <SetRow
                      key={s.id}
                      song={s}
                      index={i}
                      count={songs.length}
                      onUp={() => setIds(moveItem(ids, i, i - 1))}
                      onDown={() => setIds(moveItem(ids, i, i + 1))}
                      onRemove={() => setIds(ids.filter((x) => x !== s.id))}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {!picking ? (
          <button type="button" onClick={() => setPicking(true)} disabled={allSongs.length === 0}>
            + Add songs
          </button>
        ) : (
          <div className="picker">
            <div className="bar">
              <h2>Add songs</h2>
              <button type="button" className="primary" onClick={() => (setPicking(false), setQuery(""))}>
                Done
              </button>
            </div>
            <input type="search" placeholder="Search songs" aria-label="Search songs to add" value={query} onChange={(e) => setQuery(e.target.value)} />
            <ul className="pick-list">
              {pickable.map((s) => {
                const inList = ids.includes(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={inList ? "pick on" : "pick"}
                      aria-pressed={inList}
                      onClick={() => setIds(toggleSongId(ids, s.id))}
                    >
                      <span className="pick-check" aria-hidden>
                        {inList ? "✓" : "+"}
                      </span>
                      {s.title}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="hint">Tap a song to add it to the end; tap again to remove it.</p>
          </div>
        )}

        {allSongs.length === 0 && <p className="hint">Your library is empty. Add songs on the Songs tab first.</p>}

        <button type="button" className="danger" onClick={() => void remove()}>
          Delete set list
        </button>
      </div>
    </div>
  );
}

interface RowProps {
  song: Song;
  index: number;
  count: number;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}

function SetRow({ song, index, count, onUp, onDown, onRemove }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: rowId(song.id),
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`set-row${isDragging ? " dragging" : ""}`}
    >
      <button
        type="button"
        className="drag-handle"
        ref={setActivatorNodeRef}
        aria-label={`Drag to reorder ${song.title}`}
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <span className="set-num">{index + 1}</span>
      <span className="song-text">
        <span className="song-title">{song.title}</span>
        <span className="song-notes">{song.notes.map((n) => displayPitch(n.pitch)).join("  ")}</span>
      </span>
      <span className="set-actions">
        <button type="button" aria-label={`Move ${song.title} up`} disabled={index === 0} onClick={onUp}>
          ▲
        </button>
        <button type="button" aria-label={`Move ${song.title} down`} disabled={index === count - 1} onClick={onDown}>
          ▼
        </button>
        <button type="button" aria-label={`Remove ${song.title} from set list`} onClick={onRemove}>
          ✕
        </button>
      </span>
    </li>
  );
}
