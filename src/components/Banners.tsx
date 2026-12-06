import { useMemo, useState } from "react";
import { saveBackup, useBackupFile } from "../backupActions";
import { updateSettings } from "../lib/db";
import { BACKUP_SNOOZE_MS, currentPlatform, shouldRemindBackup, shouldShowInstallHint } from "../lib/safety";
import type { AppSettings } from "../lib/types";

export function BackupReminder({ settings, songCount }: { settings: AppSettings; songCount: number }) {
  const [busy, setBusy] = useState(false);
  const backup = useBackupFile();
  if (!shouldRemindBackup(settings, songCount)) return null;
  const never = settings.lastBackupAt === undefined;
  return (
    <div className="banner" role="status">
      <p>
        <strong>{never ? "Back up your songs" : "Time for a backup"}</strong>
        <br />
        {never
          ? "Songs are saved only on this device. Save a backup file somewhere safe, like your cloud drive."
          : `You've made changes since your last backup on ${new Date(settings.lastBackupAt!).toLocaleDateString()}.`}
      </p>
      <div className="row">
        <button
          className="primary"
          disabled={busy || !backup}
          onClick={() => {
            if (!backup) return;
            setBusy(true);
            void saveBackup(backup.file).finally(() => setBusy(false));
          }}
        >
          Back up now
        </button>
        <button onClick={() => void updateSettings({ backupReminderSnoozedUntil: Date.now() + BACKUP_SNOOZE_MS })}>
          Later
        </button>
      </div>
    </div>
  );
}

export function InstallHint({ dismissed }: { dismissed: boolean | undefined }) {
  const show = useMemo(() => shouldShowInstallHint(currentPlatform(), dismissed), [dismissed]);
  if (!show) return null;
  return (
    <div className="banner" role="status">
      <p>
        <strong>Add Pitches to your Home Screen</strong>
        <br />
        Tap the Share button <span aria-hidden>(□↑)</span>, then <strong>Add to Home Screen</strong>. It then opens like an
        app, works offline, and Safari won't clear your songs.
      </p>
      <div className="row">
        <button onClick={() => void updateSettings({ installHintDismissed: true })}>Got it</button>
      </div>
    </div>
  );
}
