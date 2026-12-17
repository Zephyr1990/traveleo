import { useState } from 'preact/hooks';
import { agoText, backupDue, daysSince, hasData, lastBackupAt, saveBackup } from '../lib/saveBackup';
import { loaded } from '../lib/store';
import { Icon } from './Icon';

/** Shown over the map once a backup is due: one tap saves the file. */
export function BackupBanner() {
  const [busy, setBusy] = useState(false);
  if (!loaded.value || !backupDue(lastBackupAt.value, hasData())) return null;
  const days = daysSince(lastBackupAt.value);
  async function save() {
    setBusy(true);
    try {
      await saveBackup();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" class="map-hint backup-hint" disabled={busy} onClick={() => void save()}>
      <span style={{ color: 'var(--stamp)', display: 'flex' }}>
        <Icon name="download" size={28} stroke={1.8} />
      </span>
      <span style={{ flex: 1 }}>
        <b>Czas na kopię danych</b>
        <span>{days === null ? 'Dane są tylko na tym telefonie.' : `Ostatnia ${agoText(days)}.`} Stuknij, by zapisać plik.</span>
      </span>
      <span class="backup-cta">Zapisz</span>
    </button>
  );
}

/** Always-visible backup row: when the last copy was made, and one tap to make a new one. */
export function BackupRow() {
  const [busy, setBusy] = useState(false);
  const days = daysSince(lastBackupAt.value);
  const due = backupDue(lastBackupAt.value, hasData());
  async function save() {
    setBusy(true);
    try {
      await saveBackup();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section class={`backup-row${due ? ' due' : ''}`} aria-label="Kopia zapasowa">
      <span>
        <b>Kopia danych</b>
        <span>{days === null ? 'jeszcze nie zapisana' : `ostatnia ${agoText(days)}`}</span>
      </span>
      <button type="button" class="btn primary" disabled={busy} onClick={() => void save()}>
        <Icon name="download" size={18} />
        Zapisz kopię
      </button>
    </section>
  );
}
