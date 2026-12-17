import { useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { backupFileName, BackupError, buildBackup, parseBackup } from '../lib/backup';
import { hrefs } from '../lib/router';
import { collections, replaceAllData, statuses, trips } from '../lib/store';

export function SettingsView() {
  const [message, setMessage] = useState('');

  async function exportBackup() {
    const text = buildBackup({ statuses: Object.values(statuses.value), trips: trips.value, collections: collections.value });
    const file = new File([text], backupFileName(), { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: 'Kopia Traveleo' });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function importBackup(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      const ok = window.confirm(
        `Wczytać kopię? Zastąpi obecne dane: ${data.trips.length} podróży, ${data.statuses.length} oznaczeń krajów, ${data.collections.length} kolekcji.`,
      );
      if (!ok) return;
      await replaceAllData(data);
      setMessage('Kopia wczytana.');
    } catch (err) {
      setMessage(err instanceof BackupError ? err.message : 'Nie udało się wczytać pliku.');
    }
  }

  return (
    <div class="screen paper-2">
      <header class="navy-head double">
        <a class="pill" href={hrefs.stats()}>
          <Icon name="back" size={20} stroke={2} />
          Statystyki
        </a>
        <div class="head-title">
          <span class="kicker">Traveleo</span>
          <h1 class="display">Ustawienia</h1>
        </div>
      </header>

      <section class="settings-card">
        <h2>Kopia zapasowa</h2>
        <p>Dane są tylko na tym telefonie. Zrób kopię, zanim usuniesz aplikację albo zmienisz telefon.</p>
        <button class="btn primary" type="button" onClick={() => void exportBackup()}>
          <Icon name="download" size={20} />
          Zapisz kopię (plik JSON)
        </button>
        <label class="btn outline" style={{ cursor: 'pointer' }}>
          <Icon name="upload" size={20} />
          Wczytaj kopię
          <input type="file" accept="application/json,.json" class="visually-hidden" onChange={(e) => void importBackup(e)} />
        </label>
        {message && (
          <span class="note-ok" role="status">
            {message}
          </span>
        )}
      </section>

      <section class="settings-card">
        <h2>Skąd są dane</h2>
        <ul>
          <li>Kraje, stolice, waluty, języki: world-countries (ODbL).</li>
          <li>Ludność miast: GeoNames przez all-the-cities (CC BY 4.0), dane w granicach miast.</li>
          <li>Mapa: Natural Earth przez world-atlas. Flagi: flag-icons (MIT).</li>
          <li>Numery alarmowe: emergency-numbers (MIT).</li>
          <li>Kursy walut: NBP (na bieżąco), zapasowo open.er-api.com.</li>
          <li>Temperatury: Open-Meteo, średnie z lat 2015-2024.</li>
          <li>Wyszukiwanie regionów: OpenStreetMap (Nominatim), a gdy nie odpowie, Open-Meteo (GeoNames); wysyłana jest tylko wpisana nazwa regionu i kod kraju.</li>
        </ul>
        <p>
          Ocena „czy pojechać”, koszty życia, dania, wtyczki, napiwki, wizy i szczepienia to opis przygotowany w aplikacji (stan wiedzy
          2026). Mogą się zdezaktualizować, dlatego przy formalnościach są linki do{' '}
          <a href="https://www.gov.pl/web/dyplomacja/informacje-dla-podrozujacych" target="_blank" rel="noopener noreferrer">
            gov.pl
          </a>
          .
        </p>
      </section>
      <TabBar active="stats" />
    </div>
  );
}
