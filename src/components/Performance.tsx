import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db } from "../lib/db";
import { displayPitch } from "../lib/notes";
import { player } from "../lib/player";
import { clampIndex, keyToAction, resolveSongs } from "../lib/setlist";
import { keepScreenOn, type WakeStatus } from "../lib/wakeLock";
import { usePlayback } from "../usePlayback";
import { useSettings } from "../useSettings";

interface Props {
  setListId: string;
  onExit: () => void;
}

const HOLD_TO_EXIT_MS = 800;
const perfKey = (i: number) => `perform-${i}`;

/** Full-screen performance mode (DESIGN.md §5.7). */
export function Performance({ setListId, onExit }: Props) {
  const list = useLiveQuery(() => db.setLists.get(setListId).then((l) => l ?? null), [setListId]);
  const allSongs = useLiveQuery(() => db.songs.toArray(), []);
  const songs = useMemo(() => (list && allSongs ? resolveSongs(list, allSongs) : []), [list, allSongs]);
  const settings = useSettings();
  const { isPlaying, toggle, playNote } = usePlayback();

  const [index, setIndex] = useState(0);
  const [wake, setWake] = useState<WakeStatus | null>(null);
  const [soundCheck, setSoundCheck] = useState(true);
  const [guardMsg, setGuardMsg] = useState(false);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const i = clampIndex(index, songs.length);
  const song = songs[i];
  const playing = isPlaying(perfKey(i));

  // Screen stays on while this screen is open.
  useEffect(() => keepScreenOn(setWake), []);

  // Stop playback when leaving.
  useEffect(() => () => player.stop(), []);

  // Auto-advance after a song plays to the end (not when stopped).
  const startedIndex = useRef<number | null>(null);
  useEffect(
    () =>
      player.onFinish(() => {
        if (settings.autoAdvance && startedIndex.current !== null) {
          const from = startedIndex.current;
          setIndex(() => Math.min(from + 1, songs.length - 1));
        }
        startedIndex.current = null;
      }),
    [settings.autoAdvance, songs.length],
  );

  // Touch guard: the system Back gesture/button stays in performance mode.
  useEffect(() => {
    history.pushState({ pitchesPerform: true }, "");
    const onPop = () => {
      history.pushState({ pitchesPerform: true }, "");
      setGuardMsg(true);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (history.state?.pitchesPerform) history.back();
    };
  }, []);

  useEffect(() => {
    if (!guardMsg) return;
    const t = setTimeout(() => setGuardMsg(false), 3000);
    return () => clearTimeout(t);
  }, [guardMsg]);

  const go = useCallback(
    (to: number) => {
      player.stop();
      startedIndex.current = null;
      setIndex(clampIndex(to, songs.length));
    },
    [songs.length],
  );

  const playCurrent = useCallback(() => {
    if (!song) return;
    setSoundCheck(false);
    startedIndex.current = isPlaying(perfKey(i)) ? null : i;
    toggle(perfKey(i), song);
  }, [song, i, isPlaying, toggle]);

  const confirmExit = useCallback(() => {
    if (window.confirm("Leave performance mode?")) onExit();
  }, [onExit]);

  // Keyboard and Bluetooth pedal shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const action = keyToAction(e.key);
      if (!action) return;
      e.preventDefault();
      // A focused button would also "click" on Space/Enter and undo the toggle.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (action === "toggle") playCurrent();
      else if (action === "next") go(i + 1);
      else if (action === "prev") go(i - 1);
      else confirmExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playCurrent, go, i, confirmExit]);

  const startHold = () => {
    setHolding(true);
    holdTimer.current = setTimeout(() => {
      setHolding(false);
      onExit();
    }, HOLD_TO_EXIT_MS);
  };
  const cancelHold = () => {
    setHolding(false);
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  if (list === undefined || allSongs === undefined) return <div className="perform" />;

  return (
    <div className="perform">
      <header className="perform-bar">
        <button
          className={`hold-exit${holding ? " holding" : ""}`}
          style={{ ["--hold-ms" as string]: `${HOLD_TO_EXIT_MS}ms` }}
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => e.key === "Enter" && e.stopPropagation()}
          aria-label="Hold to exit performance mode"
        >
          <span>Hold to exit</span>
        </button>
        <span className="perform-title">{list?.name}</span>
        <span className={`wake ${wake === "on" ? "ok" : "warn"}`} role="status">
          {wake === "on" ? "Screen stays on" : wake === null ? "" : "⚠ Screen may sleep"}
        </span>
      </header>

      {guardMsg && (
        <p className="perform-toast" role="status">
          Still in performance mode. Hold “Hold to exit” to leave.
        </p>
      )}

      {soundCheck && (
        <div className="perform-notice" role="status">
          <p>
            <strong>Sound check:</strong> did you hear a short tone? If not, turn up the volume
            {" "}and make sure the phone isn't on silent.
          </p>
          <div className="row">
            <button onClick={() => playNote("C5")}>Play tone again</button>
            <button className="primary" onClick={() => setSoundCheck(false)}>
              Sound is OK
            </button>
          </div>
        </div>
      )}

      {!song ? (
        <p className="empty">This set list has no songs.</p>
      ) : (
        <>
          <button className={`perform-card${playing ? " playing" : ""}`} onClick={playCurrent} aria-label={playing ? `Stop ${song.title}` : `Play ${song.title}`}>
            <span className="perform-count">
              Song {i + 1} of {songs.length}
            </span>
            <span className="perform-song">{song.title}</span>
            <span className="perform-notes">
              {song.notes.map((n, k) => (
                <span key={k} className="perform-note">
                  {displayPitch(n.pitch)}
                  {n.label && <small>{n.label}</small>}
                </span>
              ))}
            </span>
            <span className="perform-hint">{playing ? "■ Tap to stop" : "▶ Tap to play"}</span>
          </button>

          <div className="perform-nav">
            <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous song">
              ◀ Prev
            </button>
            <button onClick={() => go(i + 1)} disabled={i === songs.length - 1} aria-label="Next song">
              Next ▶
            </button>
          </div>

          <div className="perform-upnext">
            {i === songs.length - 1 ? (
              <p>Last song of the set.</p>
            ) : (
              <>
                <p>Up next</p>
                <ol start={i + 2}>
                  {songs.slice(i + 1, i + 4).map((s) => (
                    <li key={s.id}>{s.title}</li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
