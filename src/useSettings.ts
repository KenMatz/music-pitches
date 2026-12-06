import { useLiveQuery } from "dexie-react-hooks";
import { db, getSettings } from "./lib/db";
import { DEFAULT_SETTINGS, type AppSettings } from "./lib/types";

/** Live app settings; defaults until the first read completes. */
export function useSettings(): AppSettings {
  return useLiveQuery(() => getSettings(db), []) ?? DEFAULT_SETTINGS;
}
