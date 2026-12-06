// Data-safety helpers (DESIGN.md §5.8): backup reminders, persistent
// storage, and the iOS "Add to Home Screen" hint.

import type { AppSettings } from "./types";

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Remind when the last backup is older than this and there are changes. */
export const BACKUP_REMINDER_AGE_MS = 14 * DAY_MS;
/** "Later" hides the reminder for this long. */
export const BACKUP_SNOOZE_MS = 3 * DAY_MS;

/**
 * Show the reminder when there are changes since the last backup and the
 * last backup is old (or there has never been one), unless snoozed.
 */
export function shouldRemindBackup(
  s: Pick<AppSettings, "lastBackupAt" | "lastChangeAt" | "backupReminderSnoozedUntil">,
  songCount: number,
  now = Date.now(),
): boolean {
  if (songCount === 0 || s.lastChangeAt === undefined) return false;
  if (s.backupReminderSnoozedUntil !== undefined && now < s.backupReminderSnoozedUntil) return false;
  if (s.lastBackupAt === undefined) return true;
  return s.lastChangeAt > s.lastBackupAt && now - s.lastBackupAt > BACKUP_REMINDER_AGE_MS;
}

/** Ask the browser not to evict our data. Safe to call repeatedly. */
export async function requestPersistentStorage(): Promise<boolean> {
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!storage?.persist) return false;
  try {
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

export interface PlatformInfo {
  userAgent: string;
  maxTouchPoints: number;
  /** navigator.standalone (iOS) or display-mode: standalone. */
  standalone: boolean;
}

export function currentPlatform(): PlatformInfo {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true,
  };
}

export function isIOS(p: PlatformInfo): boolean {
  // iPadOS reports itself as a Mac; touch support gives it away.
  return /iPhone|iPad|iPod/.test(p.userAgent) || (/Macintosh/.test(p.userAgent) && p.maxTouchPoints > 1);
}

/**
 * Show the install hint in iOS Safari only: installed apps are exempt from
 * Safari's 7-day storage eviction. Other iOS browsers can't install.
 */
export function shouldShowInstallHint(p: PlatformInfo, dismissed: boolean | undefined): boolean {
  if (dismissed || p.standalone || !isIOS(p)) return false;
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(p.userAgent);
  return !otherBrowser;
}
