import { signal } from '@preact/signals';
import { backupFileName, buildBackup } from './backup';
import { collections, regionScores, seen, statuses, trips } from './store';

/** The app reminds about a backup when the last one is this old. */
export const BACKUP_EVERY_DAYS = 30;
const LAST_KEY = 'traveleo.lastBackupAt';
const DAY_MS = 86_400_000;

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

/** When the last backup was saved (ISO time), or null if never on this phone. */
export const lastBackupAt = signal<string | null>(readLast());

export function markBackedUp(now = new Date()): void {
  const value = now.toISOString();
  lastBackupAt.value = value;
  try {
    localStorage.setItem(LAST_KEY, value);
  } catch {
    // Private mode: the reminder just keeps showing.
  }
}

/** Whole days since the last backup, or null when there has been none. */
export function daysSince(last: string | null, now = new Date()): number | null {
  if (!last) return null;
  const t = Date.parse(last);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / DAY_MS));
}

/** A backup is due when there is something to lose and none was saved in the last 30 days. */
export function backupDue(last: string | null, hasData: boolean, now = new Date()): boolean {
  if (!hasData) return false;
  const days = daysSince(last, now);
  return days === null || days >= BACKUP_EVERY_DAYS;
}

export function hasData(): boolean {
  return trips.value.length > 0 || Object.keys(statuses.value).length > 0 || collections.value.length > 0;
}

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Saves all data as one JSON file. On iPhone this opens the share sheet, where "Zapisz w Plikach" can put
 * the file on iCloud Drive; elsewhere the file downloads. Must run straight from a tap.
 */
export async function saveBackup(): Promise<SaveResult> {
  const text = buildBackup({
    statuses: Object.values(statuses.value),
    trips: trips.value,
    collections: collections.value,
    seen: Object.values(seen.value),
    regionScores: Object.values(regionScores.value),
  });
  const file = new File([text], backupFileName(), { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Kopia Traveleo' });
      markBackedUp();
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // Sharing refused: fall back to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  markBackedUp();
  return 'downloaded';
}

/** "dziś", "wczoraj", "5 dni temu". */
export function agoText(days: number): string {
  if (days === 0) return 'dziś';
  if (days === 1) return 'wczoraj';
  return `${days} dni temu`;
}
