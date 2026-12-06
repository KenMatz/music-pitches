import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Library, type LibraryTab } from "./components/Library";
import { Performance } from "./components/Performance";
import { SetListEditor } from "./components/SetListEditor";
import { SettingsScreen } from "./components/SettingsScreen";
import { SongEditor } from "./components/SongEditor";
import { createSetList, db } from "./lib/db";
import { player } from "./lib/player";

type View =
  | { name: "library"; tab: LibraryTab }
  | { name: "edit"; songId?: string }
  | { name: "settings" }
  | { name: "setlist"; id: string }
  | { name: "perform"; id: string };

export function App() {
  const [view, setView] = useState<View>({ name: "library", tab: "songs" });
  const [tab, setTab] = useState<LibraryTab>("songs");
  const songCount = useLiveQuery(() => db.songs.count(), []) ?? 0;

  const go = (v: View, { stop = true } = {}) => {
    if (stop) player.stop();
    if (v.name === "library") setTab(v.tab);
    setView(v);
    window.scrollTo(0, 0);
  };
  const home = () => go({ name: "library", tab });

  switch (view.name) {
    case "library":
      return (
        <Library
          tab={view.tab}
          onTab={(t) => go({ name: "library", tab: t })}
          onAdd={() => go({ name: "edit" })}
          onEdit={(id) => go({ name: "edit", songId: id })}
          onSettings={() => go({ name: "settings" })}
          onNewSetList={() => void createSetList("New set list").then((id) => go({ name: "setlist", id }))}
          onOpenSetList={(id) => go({ name: "setlist", id })}
        />
      );
    case "edit":
      return <SongEditor songId={view.songId} onDone={home} />;
    case "settings":
      return <SettingsScreen songCount={songCount} onDone={home} />;
    case "setlist":
      return (
        <SetListEditor
          setListId={view.id}
          onBack={() => go({ name: "library", tab: "setlists" })}
          // Keep the sound-check tone playing into performance mode.
          onPerform={() => go({ name: "perform", id: view.id }, { stop: false })}
        />
      );
    case "perform":
      return <Performance setListId={view.id} onExit={() => go({ name: "setlist", id: view.id })} />;
  }
}
