import { z } from 'zod';
import type { CustomCollection, RegionScore, SeenRecord, StatusRecord, Trip } from './types';

/**
 * 1: statuses, own scores, trips and custom collections.
 * 2: also seen attractions and own region scores (version 1 files still import).
 */
export const BACKUP_VERSION = 2;

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ISO = z.string().regex(/^[A-Z]{2}$/);

const StatusSchema = z.object({
  iso: ISO,
  status: z.enum(['visited', 'wish']).nullable(),
  score: z.number().int().min(1).max(10).nullable(),
  updatedAt: z.string(),
});

const TripSchema = z.object({
  id: z.string().min(1),
  iso: ISO,
  region: z.string(),
  from: DATE,
  to: DATE.nullable(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const CollectionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  isos: z.array(ISO),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const SeenSchema = z.object({
  key: z.string().min(1),
  at: z.string(),
});

const RegionScoreSchema = z.object({
  key: z.string().min(1),
  score: z.number().int().min(1).max(10),
  updatedAt: z.string(),
});

const BackupSchema = z.object({
  app: z.literal('traveleo'),
  version: z.number(),
  exportedAt: z.string(),
  statuses: z.array(StatusSchema),
  trips: z.array(TripSchema),
  collections: z.array(CollectionSchema),
  seen: z.array(SeenSchema).optional(),
  regionScores: z.array(RegionScoreSchema).optional(),
});

export interface Backup {
  statuses: StatusRecord[];
  trips: Trip[];
  collections: CustomCollection[];
  seen: SeenRecord[];
  regionScores: RegionScore[];
}

export class BackupError extends Error {}

export function buildBackup(data: Backup, now = new Date()): string {
  return JSON.stringify(
    { app: 'traveleo', version: BACKUP_VERSION, exportedAt: now.toISOString(), ...data },
    null,
    1,
  );
}

export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('To nie jest plik kopii Traveleo (niepoprawny JSON).');
  }
  const result = BackupSchema.safeParse(json);
  if (!result.success) throw new BackupError('To nie jest plik kopii Traveleo albo plik jest uszkodzony.');
  if (result.data.version > BACKUP_VERSION) {
    throw new BackupError('Ta kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację.');
  }
  const d = result.data;
  return { statuses: d.statuses, trips: d.trips, collections: d.collections, seen: d.seen ?? [], regionScores: d.regionScores ?? [] };
}

export function backupFileName(now = new Date()): string {
  return `traveleo-${now.toISOString().slice(0, 10)}.json`;
}
