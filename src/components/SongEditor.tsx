import { useEffect, useMemo, useState } from "react";
import { db, deleteSong, newId, saveSong, setListsContaining, updateSettings } from "../lib/db";
import { appendNote, applyText, cleanLabels, moveNote, removeNoteAt, setNoteLabel } from "../lib/noteEdit";
import { displayPitch, formatNotes, pitchToMidi } from "../lib/notes";
import { player } from "../lib/player";
import { requestPersistentStorage } from "../lib/safety";
import { speak } from "../lib/speech";
import type { Note, Song } from "../lib/types";
import { usePlayback } from "../usePlayback";
import { useSettings } from "../useSettings";
import { NoteChips } from "./NoteChips";
import { PianoKeyboard } from "./PianoKeyboard";

interface Props {
  /** Undefined = new song. */
  songId?: string;
  onDone: () => void;
}

export function SongEditor({ songId, onDone }: Props) {
  const settings = useSettings();
  const { isPlaying, toggle, playNote } = usePlayback();

  const [original, setOriginal] = useState<Song | null>(null);
  const [loaded, setLoaded] = useState(!songId);
  const [title, setTitle] = useState("");
  const [sayAs, setSayAs] = useState("");
  // The note list is the source of truth. The text field mirrors it, and
  // typing in the text field re-parses into it.
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [textErrors, setTextErrors] = useState<string[]>([]);
  const [assumed, setAssumed] = useState<string[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [triedSave, setTriedSave] = useState(false);

  useEffect(() => {
    if (!songId) return;
    void db.songs.get(songId).then((s) => {
      if (s) {
        setOriginal(s);
        setTitle(s.title);
        setSayAs(s.sayAs ?? "");
        setNotes(s.notes);
        setText(formatNotes(s.notes));
      }
      setLoaded(true);
    });
  }, [songId]);

  const onText = (t: string) => {
    const r = applyText(t, notes);
    setText(t);
    setNotes(r.notes);
    setTextErrors(r.errors);
    setAssumed(r.assumed);
    setSelected(null);
  };

  /** Changes from the keyboard or chips: rewrite the text from the notes. */
  const setFromUI = (next: Note[]) => {
    setNotes(next);
    setText(formatNotes(next));
    setTextErrors([]);
    setAssumed([]);
  };

  const active = useMemo(() => new Set(notes.map((n) => pitchToMidi(n.pitch))), [notes]);

  const titleMissing = !title.trim();
  const notesMissing = notes.length === 0;
  const canSave = !titleMissing && !notesMissing && textErrors.length === 0;
  const spoken = sayAs.trim() || title.trim();

  const save = async () => {
    setTriedSave(true);
    if (!canSave) return;
    const now = Date.now();
    const { sayAs: _old, ...base } = original ?? { id: newId(), createdAt: now };
    const song: Song = { ...base, title: title.trim(), notes: cleanLabels(notes), updatedAt: now };
    if (sayAs.trim()) song.sayAs = sayAs.trim();
    await saveSong(song);
    void requestPersistentStorage();
    onDone();
  };

  const remove = async () => {
    if (!original) return;
    const lists = await setListsContaining(original.id);
    const inLists = lists.length
      ? `\n\nIt will also be removed from ${lists.length === 1 ? "this set list" : "these set lists"}: ${lists.map((l) => l.name).join(", ")}.`
      : "";
    if (!window.confirm(`Delete “${original.title}”? This can't be undone.${inLists}`)) return;
    await deleteSong(original.id);
    onDone();
  };

  const testVoice = () => {
    player.stop();
    void speak(spoken, { voiceURI: settings.voiceURI, rate: settings.speechRate });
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

        <div className="field">
          <label htmlFor="say-as">Say it like (optional)</label>
          <div className="input-row">
            <input
              id="say-as"
              value={sayAs}
              onChange={(e) => setSayAs(e.target.value)}
              placeholder={title.trim() ? `How to pronounce “${title.trim()}”` : "e.g. OO-bee KAH-ree-tahs"}
            />
            <button type="button" onClick={testVoice} disabled={!spoken} aria-label="Test how the title is spoken">
              🔊 Test
            </button>
          </div>
          <span className="hint">Only if the voice mispronounces the title. Spell it the way it sounds.</span>
        </div>

        <div className="field">
          <label htmlFor="notes-text">Starting notes, in the order they should play</label>
          <input
            id="notes-text"
            value={text}
            onChange={(e) => onText(e.target.value)}
            placeholder="Type, e.g. Bb2 F3 D4 Bb4, or tap the keyboard"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
          <span className="hint">Middle C = C4. Use b for flat, # for sharp.</span>
          {textErrors.map((e) => (
            <span key={e} className="error">
              {e}
            </span>
          ))}
          {assumed.length > 0 && (
            <span className="hint warn">
              No octave given for {assumed.map(displayPitch).join(", ")}, so octave 4 was assumed.
            </span>
          )}
          {triedSave && notesMissing && textErrors.length === 0 && (
            <span className="error">Add at least one note.</span>
          )}
        </div>

        <div className="field">
          <div className="keyboard-bar">
            <span className="hint">Tap a key to hear it and add it.</span>
            <div className="seg" role="group" aria-label="Black keys as">
              {(["flat", "sharp"] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  aria-pressed={settings.blackKeySpelling === sp}
                  onClick={() => void updateSettings({ blackKeySpelling: sp })}
                >
                  {sp === "flat" ? "♭" : "♯"}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={notesMissing}
              onClick={() => (setFromUI(removeNoteAt(notes, notes.length - 1)), setSelected(null))}
              aria-label="Remove last note"
            >
              ⌫
            </button>
          </div>
          <PianoKeyboard
            active={active}
            spelling={settings.blackKeySpelling}
            onKey={(pitch) => {
              playNote(pitch);
              setFromUI(appendNote(notes, pitch));
              setSelected(null);
            }}
          />
        </div>

        <NoteChips
          notes={notes}
          selected={selected}
          onSelect={setSelected}
          onMove={(from, to) => setFromUI(moveNote(notes, from, to))}
          onRemove={(i) => setFromUI(removeNoteAt(notes, i))}
          onLabel={(i, label) => setFromUI(setNoteLabel(notes, i, label))}
          onPlay={playNote}
        />

        <button
          type="button"
          className="preview"
          disabled={notesMissing}
          onClick={() => toggle("preview", { title: title.trim() || "Untitled", sayAs: sayAs.trim() || undefined, notes })}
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
