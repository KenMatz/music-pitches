import { backupFileName, exportAll } from "./lib/backup";
import { db, updateSettings } from "./lib/db";

/** Download a backup file and record the backup time. Returns the song count. */
export async function exportBackupFile(): Promise<number> {
  const file = await exportAll(db);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await updateSettings({ lastBackupAt: Date.now(), backupReminderSnoozedUntil: undefined });
  return file.songs.length;
}
