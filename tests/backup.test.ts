import { describe, expect, it } from 'vitest';
import { BackupError, buildBackup, parseBackup } from '../src/lib/backup';
import { trip } from './helpers';

describe('backup', () => {
  const data = {
    statuses: [{ iso: 'KR', status: 'wish' as const, score: 9, updatedAt: '2026-01-01' }],
    trips: [trip('ES', '2025-03-12', 'Teneryfa', { lat: 28.29, lon: -16.63 })],
    collections: [{ id: 'c1', name: 'Bałkany', isos: ['HR'], createdAt: '', updatedAt: '' }],
  };

  it('round-trips everything', () => {
    expect(parseBackup(buildBackup(data))).toEqual(data);
  });

  it('rejects other files and newer versions', () => {
    expect(() => parseBackup('nope')).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ app: 'caloreo', version: 1 }))).toThrow(BackupError);
    const newer = JSON.parse(buildBackup(data));
    newer.version = 99;
    expect(() => parseBackup(JSON.stringify(newer))).toThrow(/nowszej/);
  });
});
