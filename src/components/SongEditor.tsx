import { useEffect, useMemo, useState } from "react";
import { db, deleteSong, newId, saveSong } from "../lib/db";
import { displayPitch, formatNotes, parseNoteList } from "../lib/notes";
import type { Note, Song } from "../lib/types";
import { usePlayback } from "../usePlayback";

interface Props {
  /** Undefined = new song. */
  songId?: string;
  onDone: () => void;
}

export function SongEditor({ songId, onDone }: Props) {
  const [original, setOriginal] = useState<Song | null>(null);
  const [loaded, setLoaded] = useState(!songId);
  const [title, setTitle] = useState("");
  const [notesText, setNotesText] = useState("");
  const [triedSave, setTriedSave] = useState(false);
  const { isPlaying, toggle } = usePlayback();

  useEffect(() => {
    if (!songId) return;
    void db.songs.get(songId).then((s) => {
      if (s) {
        setOriginal(s);
        setTitle(s.title);
        setNotesText(formatNotes(s.notes));
      }
      setLoaded(true);
    });
  }, [songId]);

  const parsed = useMemo(() => parseNoteList(notesText), [notesText]);
  const notes: Note[] = useMemo(
    () =>
      parsed.notes.map((p, i) => {
        // Keep part labels by position (labels are edited in M2).
        const label = original?.notes[i]?.label;
        return label ? { pitch: p.pitch, label } : { pitch: p.pitch };
      }),
    [parsed, original],
  );
  const assumed = parsed.notes.filter((n) => n.octaveAssumed);

  const titleMissing = !title.trim();
  const notesMissing = notes.length === 0;
  const canSave = !titleMissing && !notesMissing && parsed.errors.length === 0;

  const draft = { title: title.trim() || "Untitled", sayAs: original?.sayAs, notes };

  const save = async () => {
    setTriedSave(true);
    if (!canSave) return;
    const now = Date.now();
    const song: Song = {
      ...(original ?? { id: newId(), createdAt: now }),
      title: title.trim(),
      notes,
      updatedAt: now,
    };
    await saveSong(song);
    onDone();
  };

  const remove = async () => {
    if (!original) return;
    if (!window.confirm(`Delete “${original.title}”? This can't be undone.`)) return;
    await deleteSong(original.id);
    onDone();
  };

  if (!loaded) return null;
  if (songId && !original) {
    return (
      <div className="page">
        <p className="empty">That song no longer exists.</p>
        <button onClick={onDone}>Back</button>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="bar">
        <button onClick={onDone}>Cancel</button>
        <h1>{original ? "Edit song" : "New song"}</h1>
        <button className="primary" onClick={() => void save()} disabled={triedSave && !canSave}>
          Save
        </button>
      </header>

      <form
        className="editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="field">
          <span>Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Shenandoah"
            autoFocus={!original}
            autoCapitalize="words"
          />
          {triedSave && titleMissing && <span className="error">Enter a title.</span>}
        </label>

        <label className="field">
          <span>Starting notes, in the order they should play</span>
          <input
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="e.g. Bb2 F3 D4 Bb4"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
          />
          <span className="hint">Separate notes with spaces. Middle C = C4. Use b for flat, # for sharp.</span>
          {parsed.errors.map((e) => (
            <span key={e} className="error">
              {e}
            </span>
          ))}
          {assumed.length > 0 && (
            <span className="hint warn">
              No octave given for {assumed.map((n) => displayPitch(n.pitch)).join(", ")} — assumed octave 4.
            </span>
          )}
          {triedSave && notesMissing && parsed.errors.length === 0 && (
            <span className="error">Enter at least one note.</span>
          )}
        </label>

        {notes.length > 0 && (
          <ol className="chips" aria-label="Notes">
            {notes.map((n, i) => (
              <li key={i} className="chip">
                {displayPitch(n.pitch)}
                {n.label && <small>{n.label}</small>}
              </li>
            ))}
          </ol>
        )}

        <button
          type="button"
          className="preview"
          disabled={notes.length === 0}
          onClick={() => toggle("preview", draft)}
        >
          {isPlaying("preview") ? "■ Stop" : "▶ Preview"}
        </button>

        {original && (
          <button type="button" className="danger" onClick={() => void remove()}>
            Delete song
          </button>
        )}
      </form>
    </div>
  );
}
