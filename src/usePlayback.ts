import { useCallback, useSyncExternalStore } from "react";
import { player, type Playable, type PlayerState } from "./lib/player";
import { useSettings } from "./useSettings";

// Which item (song id, or "preview") the shared player is playing.
let activeKey: string | null = null;
let snapshot: { state: PlayerState; key: string | null } = { state: "idle", key: null };

function subscribe(onChange: () => void): () => void {
  return player.subscribe((state) => {
    if (state === "idle") activeKey = null;
    snapshot = { state, key: activeKey };
    onChange();
  });
}

const getSnapshot = () => snapshot;

/**
 * Tap-to-play with tap-again-to-stop. `toggle` must be called directly from
 * a click/tap handler so iOS allows audio and speech.
 */
export function usePlayback() {
  const current = useSyncExternalStore(subscribe, getSnapshot);
  const settings = useSettings();

  const toggle = useCallback((key: string, item: Playable) => {
    if (snapshot.key === key && snapshot.state !== "idle") {
      player.stop();
      return;
    }
    activeKey = key;
    player.play(item, settings);
  }, [settings]);

  /** One short note, e.g. a keyboard tap or chip preview. */
  const playNote = useCallback((pitch: string) => player.playNote(pitch, settings), [settings]);

  const stop = useCallback(() => player.stop(), []);

  const isPlaying = useCallback((key: string) => current.key === key && current.state !== "idle", [current]);

  return { state: current.state, playingKey: current.key, isPlaying, toggle, stop, playNote };
}
