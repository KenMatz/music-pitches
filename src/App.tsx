import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Library } from "./components/Library";
import { SettingsScreen } from "./components/SettingsScreen";
import { SongEditor } from "./components/SongEditor";
import { db } from "./lib/db";
import { player } from "./lib/player";

type View = { name: "library" } | { name: "edit"; songId?: string } | { name: "settings" };

export function App() {
  const [view, setView] = useState<View>({ name: "library" });
  const songCount = useLiveQuery(() => db.songs.count(), []) ?? 0;

  const go = (v: View) => {
    player.stop();
    setView(v);
    window.scrollTo(0, 0);
  };
  const home = () => go({ name: "library" });

  switch (view.name) {
    case "library":
      return (
        <Library
          onAdd={() => go({ name: "edit" })}
          onEdit={(id) => go({ name: "edit", songId: id })}
          onSettings={() => go({ name: "settings" })}
        />
      );
    case "edit":
      return <SongEditor songId={view.songId} onDone={home} />;
    case "settings":
      return <SettingsScreen songCount={songCount} onDone={home} />;
  }
}
