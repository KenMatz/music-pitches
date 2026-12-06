import { useLiveQuery } from "dexie-react-hooks";
import { db, sortByName } from "../lib/db";
import { resolveSongs } from "../lib/setlist";

interface Props {
  onOpen: (id: string) => void;
}

/** The "Set lists" tab of the main screen. */
export function SetLists({ onOpen }: Props) {
  const lists = useLiveQuery(() => db.setLists.toArray().then(sortByName), []);
  const songs = useLiveQuery(() => db.songs.toArray(), []);

  if (!lists || !songs) return null;
  if (lists.length === 0) {
    return (
      <div className="empty">
        <p>No set lists yet.</p>
        <p>A set list is a concert program: songs in performance order. Make one, then open it in performance mode.</p>
      </div>
    );
  }
  return (
    <ul className="songs">
      {lists.map((l) => {
        const n = resolveSongs(l, songs).length;
        return (
          <li key={l.id} className="song">
            <button className="song-play" onClick={() => onOpen(l.id)} aria-label={`Open set list ${l.name}`}>
              <span className="song-icon" aria-hidden>
                ☰
              </span>
              <span className="song-text">
                <span className="song-title">{l.name}</span>
                <span className="song-notes">
                  {n} song{n === 1 ? "" : "s"}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
