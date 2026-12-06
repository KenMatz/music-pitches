import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { db, sortByTitle } from "../lib/db";
import { displayPitch } from "../lib/notes";
import { usePlayback } from "../usePlayback";
import { useSettings } from "../useSettings";
import { BackupReminder, InstallHint } from "./Banners";
import { SetLists } from "./SetLists";

export type LibraryTab = "songs" | "setlists";

interface Props {
  tab: LibraryTab;
  onTab: (tab: LibraryTab) => void;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onSettings: () => void;
  onNewSetList: () => void;
  onOpenSetList: (id: string) => void;
}

export function Library({ tab, onTab, onAdd, onEdit, onSettings, onNewSetList, onOpenSetList }: Props) {
  const songs = useLiveQuery(() => db.songs.toArray().then(sortByTitle), []);
  const [query, setQuery] = useState("");
  const { isPlaying, toggle } = usePlayback();
  const settings = useSettings();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!songs || !q) return songs;
    return songs.filter((s) => s.title.toLowerCase().includes(q) || s.sayAs?.toLowerCase().includes(q));
  }, [songs, query]);

  return (
    <div className="page">
      <header className="bar">
        <h1>Pitches</h1>
        <div className="bar-actions">
          <button onClick={onSettings} aria-label="Settings">
            ⚙
          </button>
          {tab === "songs" ? (
            <button className="primary" onClick={onAdd}>
              + Add song
            </button>
          ) : (
            <button className="primary" onClick={onNewSetList}>
              + New set list
            </button>
          )}
        </div>
      </header>

      <InstallHint dismissed={settings.installHintDismissed} />
      {songs && <BackupReminder settings={settings} songCount={songs.length} />}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "songs"} onClick={() => onTab("songs")}>
          Songs
        </button>
        <button role="tab" aria-selected={tab === "setlists"} onClick={() => onTab("setlists")}>
          Set lists
        </button>
      </div>

      {tab === "setlists" ? (
        <SetLists onOpen={onOpenSetList} />
      ) : (
        <>

      {songs && songs.length > 0 && (
        <input
          className="search"
          type="search"
          placeholder="Search songs"
          aria-label="Search songs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {songs === undefined ? null : songs.length === 0 ? (
        <div className="empty">
          <p>No songs yet.</p>
          <p>Add a song with its starting pitches, then tap it to hear the notes and its title.</p>
        </div>
      ) : shown!.length === 0 ? (
        <p className="empty">No songs match “{query}”.</p>
      ) : (
        <ul className="songs">
          {shown!.map((s) => {
            const playing = isPlaying(s.id);
            return (
              <li key={s.id} className={playing ? "song playing" : "song"}>
                <button
                  className="song-play"
                  onClick={() => toggle(s.id, s)}
                  aria-label={playing ? `Stop ${s.title}` : `Play ${s.title}`}
                >
                  <span className="song-icon" aria-hidden>
                    {playing ? "■" : "▶"}
                  </span>
                  <span className="song-text">
                    <span className="song-title">{s.title}</span>
                    <span className="song-notes">{s.notes.map((n) => displayPitch(n.pitch)).join("  ")}</span>
                  </span>
                </button>
                <button className="song-edit" onClick={() => onEdit(s.id)} aria-label={`Edit ${s.title}`}>
                  Edit
                </button>
              </li>
            );
          })}
        </ul>
      )}
        </>
      )}
    </div>
  );
}
