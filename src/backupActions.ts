import { useLiveQuery } from "dexie-react-hooks";
import { backupFileName, buildBackup } from "./lib/backup";
import { db, updateSettings } from "./lib/db";

/**
 * The current backup, kept ready as a File so sharing can start straight
 * from the tap. Safari only allows navigator.share() during a user gesture,
 * and awaiting a database read first can use that up.
 */
export function useBackupFile(): { file: File; songCount: number } | undefined {
  return useLiveQuery(async () => {
    const [songs, setLists] = await Promise.all([db.songs.toArray(), db.setLists.toArray()]);
    const json = JSON.stringify(buildBackup({ songs, setLists }), null, 2);
    return { file: new File([json], backupFileName(), { type: "application/json" }), songCount: songs.length };
  }, []);
}

/** Phones and tablets get the share sheet; desktops get a plain download. */
function wantsShareSheet(file: File): boolean {
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return coarse && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Save the backup: share sheet on mobile (Files, Drive, email, AirDrop…),
 * download elsewhere. Call directly from a tap handler. Resolves to false
 * if the user cancelled the share sheet (no backup recorded).
 */
export async function saveBackup(file: File): Promise<boolean> {
  if (wantsShareSheet(file)) {
    try {
      await navigator.share({ files: [file], title: "Music Pitches backup" });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false;
      download(file); // share failed for another reason: fall back
    }
  } else {
    download(file);
  }
  await updateSettings({ lastBackupAt: Date.now(), backupReminderSnoozedUntil: undefined });
  return true;
}
