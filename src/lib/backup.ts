import { z } from 'zod';
import type { CustomCollection, StatusRecord, Trip } from './types';

/** 1: statuses, own scores, trips and custom collections. */
export const BACKUP_VERSION = 1;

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

const BackupSchema = z.object({
  app: z.literal('traveleo'),
  version: z.number(),
  exportedAt: z.string(),
  statuses: z.array(StatusSchema),
  trips: z.array(TripSchema),
  collections: z.array(CollectionSchema),
});

export interface Backup {
  statuses: StatusRecord[];
  trips: Trip[];
  collections: CustomCollection[];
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
  return { statuses: result.data.statuses, trips: result.data.trips, collections: result.data.collections };
}

export function backupFileName(now = new Date()): string {
  return `traveleo-${now.toISOString().slice(0, 10)}.json`;
}
