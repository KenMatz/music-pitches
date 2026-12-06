import { useState } from "react";
import { Library } from "./components/Library";
import { SongEditor } from "./components/SongEditor";
import { player } from "./lib/player";

type View = { name: "library" } | { name: "edit"; songId?: string };

export function App() {
  const [view, setView] = useState<View>({ name: "library" });

  const go = (v: View) => {
    player.stop();
    setView(v);
    window.scrollTo(0, 0);
  };

  return view.name === "library" ? (
    <Library onAdd={() => go({ name: "edit" })} onEdit={(id) => go({ name: "edit", songId: id })} />
  ) : (
    <SongEditor songId={view.songId} onDone={() => go({ name: "library" })} />
  );
}
