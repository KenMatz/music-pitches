import { useRef, useState } from "react";
import { applyImport, backupFileName, exportAll, validateBackup, type BackupData, type ImportMode } from "../lib/backup";
import { db } from "../lib/db";

interface Props {
  songCount: number;
}

type Status = { kind: "idle" } | { kind: "error"; message: string } | { kind: "done"; message: string };

export function BackupPanel({ songCount }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupData | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const doExport = async () => {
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
    setStatus({ kind: "done", message: `Backed up ${file.songs.length} song${file.songs.length === 1 ? "" : "s"}.` });
  };

  const onFile = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      setStatus({ kind: "error", message: "That file isn't a valid backup (not JSON)." });
      return;
    }
    const v = validateBackup(json);
    if (!v.ok) {
      setStatus({ kind: "error", message: v.error });
      return;
    }
    setStatus({ kind: "idle" });
    setPending(v.data);
  };

  const doImport = async (mode: ImportMode) => {
    if (!pending) return;
    await applyImport(db, pending, mode);
    const n = pending.songs.length;
    setPending(null);
    setStatus({
      kind: "done",
      message: mode === "replace" ? `Restored ${n} song${n === 1 ? "" : "s"}.` : `Merged ${n} song${n === 1 ? "" : "s"}.`,
    });
  };

  return (
    <section className="backup">
      <h2>Backup</h2>
      <p className="hint">Songs are saved only on this device. Keep a backup file somewhere safe.</p>
      <div className="row">
        <button onClick={() => void doExport()} disabled={songCount === 0}>
          Export backup
        </button>
        <button onClick={() => fileInput.current?.click()}>Import backup…</button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>

      {pending && (
        <div className="confirm" role="dialog" aria-label="Import backup">
          <p>
            This backup has <strong>{pending.songs.length}</strong> song{pending.songs.length === 1 ? "" : "s"}.
          </p>
          <div className="row">
            <button className="primary" onClick={() => void doImport("merge")}>
              Merge
            </button>
            <button className="danger" onClick={() => void doImport("replace")}>
              Replace all
            </button>
            <button onClick={() => setPending(null)}>Cancel</button>
          </div>
          <p className="hint">
            Merge adds the backup's songs and keeps yours (the newer copy wins). Replace all deletes your current songs
            first.
          </p>
        </div>
      )}

      {status.kind !== "idle" && (
        <p className={status.kind === "error" ? "error" : "ok"} role="status">
          {status.message}
        </p>
      )}
    </section>
  );
}
