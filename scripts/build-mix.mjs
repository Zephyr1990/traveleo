// Counts attraction types per country (src/data/places/*.txt) into src/data/curated/mix.txt.
// The traveler profile reads this small file instead of loading every places file.
// Run after changing places: node scripts/build-mix.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

export const TYPES = ['miasto', 'zabytek', 'muzeum', 'natura', 'gory', 'plaza'];

export function mixText(dir = 'src/data/places') {
  const lines = [
    '# Liczba atrakcji wg typu: ISO|miasto|zabytek|muzeum|natura|gory|plaza',
    '# Wygenerowane przez scripts/build-mix.mjs z src/data/places, nie edytować ręcznie.',
  ];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
    const counts = Object.fromEntries(TYPES.map((t) => [t, 0]));
    for (const line of readFileSync(`${dir}/${file}`, 'utf8').split('\n')) {
      if (!line.startsWith('A|')) continue;
      const type = line.split('|')[5];
      if (type in counts) counts[type]++;
    }
    lines.push([file.replace('.txt', ''), ...TYPES.map((t) => counts[t])].join('|'));
  }
  return lines.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync('src/data/curated/mix.txt', mixText());
  console.log('src/data/curated/mix.txt written');
}
