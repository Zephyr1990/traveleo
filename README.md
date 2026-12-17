# Traveleo

Osobista mapa podróży na iPhone'a: aplikacja webowa (PWA), którą dodajesz do ekranu głównego jak zwykłą aplikację.
Zbudowana tak samo jak Caloreo: Vite + Preact, dane tylko na telefonie (IndexedDB), hosting na GitHub Pages.

## Co potrafi

- **Mapa świata** z przybliżaniem palcami. Przybliż kraj pod celownikiem, a otworzy się jego karta; możesz też po prostu dotknąć kraju.
  Kolory: odwiedzone (pomarańczowe), „chcę jechać” (żółte), pinezki „Moje miasta” z Twoich podróży.
- **Karta kraju**: obrys kraju z flagą w delikatnym gradiencie, 3 największe miasta z ludnością, ocena „czy pojechać” 1-10
  (możesz ją zmienić na własną), koszty życia względem Polski, typowe dania, Twoje podróże do tego kraju.
- **Przed wyjazdem**: 16 informacji (gniazdka, ruch, waluta z kursem NBP, napiwki, język, woda, numer alarmowy, dokument wjazdu,
  roaming, EKUZ, najlepsze miesiące, temperatury, różnica czasu, lot z Polski, ostrzeżenia MSZ, szczepienia).
- **Paszport**: podróże jako pieczątki (kraj, region wpisany dowolnie, daty). Region jest szukany na mapie i staje się pinezką.
- **Statystyki** w stylu tablicy odlotów: kraje i procent świata, kontynenty, kilometry, najdalszy punkt, następne cele.
- **Kolekcje** (UE, Schengen, Morze Śródziemne, Moje dziesiątki, Nordyckie, Kontynenty, własne) i **26 plakietek**.
- **Podróż w czasie**: mapa zapełniająca się rok po roku, z zapisem do wideo.
- **Odkrywaj**: wyszukiwarka kierunków (ocena, miesiąc, czas lotu, bez wizy, wtyczka i ruch jak w PL, EKUZ, ciepło, nieodwiedzone).
- **Kopia zapasowa**: zapis i wczytanie wszystkich danych jako plik JSON (Statystyki → koło zębate).

## Instalacja na iPhonie

1. Otwórz w Safari: <https://zephyr1990.github.io/traveleo/>
2. Stuknij **Udostępnij** → **Do ekranu początkowego** → **Dodaj**.
3. Uruchamiaj z ikony na ekranie głównym. Aplikacja aktualizuje się sama przy kolejnym uruchomieniu.

## Jednorazowa konfiguracja GitHub Pages

W repozytorium: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Potem każdy push do `main` sam publikuje nową wersję (workflow `Deploy to GitHub Pages`).

## Skąd są dane

| Dane | Źródło | Licencja |
| --- | --- | --- |
| Kraje, stolice, waluty, języki | [world-countries](https://github.com/mledoze/countries) | ODbL |
| Ludność miast | [GeoNames](https://www.geonames.org/) przez all-the-cities | CC BY 4.0 |
| Mapa | [Natural Earth](https://www.naturalearthdata.com/) przez world-atlas (1:50 mln) | domena publiczna |
| Flagi | [flag-icons](https://github.com/lipis/flag-icons) | MIT |
| Numery alarmowe | emergency-numbers | MIT |
| Kursy walut (na bieżąco) | [API NBP](https://api.nbp.pl/), zapasowo open.er-api.com | |
| Temperatury (na bieżąco, raz na kraj) | [Open-Meteo](https://open-meteo.com/), średnie 2015-2024 | CC BY 4.0 |
| Wyszukiwanie regionów | [OpenStreetMap Nominatim](https://nominatim.org/), zapasowo [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) (GeoNames) | ODbL / CC BY 4.0 |

Ocena „czy pojechać”, koszty życia, dania, wtyczki, napiwki, dokumenty wjazdu, najlepsze miesiące i szczepienia są opisane ręcznie
w `src/data/curated/*.txt` (stan wiedzy 2026). To szacunki, nie dane urzędowe: przy formalnościach aplikacja zawsze linkuje do gov.pl.
Ludność miast to liczba mieszkańców w granicach administracyjnych miasta (bez aglomeracji).

Do zewnętrznych usług trafia tylko: kod waluty (kursy), współrzędne stolicy (temperatury) oraz wpisana nazwa regionu z kodem kraju
(wyszukiwanie pinezki). Podróże i oceny nie opuszczają telefonu.

## Rozwój

```bash
npm install
npm run dev          # serwer deweloperski
npm test             # testy logiki (vitest)
npm run test:e2e     # testy w przeglądarce (Playwright, widok iPhone'a)
npm run build        # wersja produkcyjna w dist/
npm run data         # odświeża src/data/countries.json, mapę i flagi z pakietów npm
node scripts/generate-icons.mjs   # ikony PNG z public/icon.svg
```

Ręczne dane krajów: jeden wiersz na kraj w `src/data/curated/*.txt`, opis kolumn w pierwszym wierszu pliku.
Test `tests/data.test.ts` pilnuje, żeby każdy z 197 krajów miał poprawny wiersz.
