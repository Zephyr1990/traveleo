// Checks that every attraction's Wikipedia title (src/data/places/*.txt) is a real article.
// Usage: node scripts/check-wiki.mjs   (needs network access to *.wikipedia.org; runs in GitHub Actions)
// Reports missing articles and disambiguation pages (exit code 1), and English titles that have a
// Polish article, which the app should link instead.
import { appendFile, readFile, readdir } from 'node:fs/promises';

const DIR = 'src/data/places';
const BATCH = 50; // the API's limit of titles per request
const UA = 'traveleo-data-check/1.0 (personal travel app; checks attraction links)';

const entries = [];
for (const file of (await readdir(DIR)).filter((f) => f.endsWith('.txt')).sort()) {
  const lines = (await readFile(`${DIR}/${file}`, 'utf8')).split('\n');
  lines.forEach((line, i) => {
    const f = line.split('|');
    if (f[0] !== 'A') return;
    const m = /^(pl|en):(.+)$/.exec(f[7] ?? '');
    if (m) entries.push({ file: `${DIR}/${file}`, line: i + 1, name: f[3], lang: m[1], title: m[2] });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET with patience: Wikipedia answers 429 when runners share an IP, so wait as long as it asks. */
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return res.json();
    if (attempt >= 6) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
    const retryAfter = Number(res.headers?.get?.('retry-after')) || 0;
    await sleep(Math.max(retryAfter * 1000, 5000 * 2 ** attempt));
  }
}

async function query(lang, titles) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    prop: 'pageprops|langlinks',
    ppprop: 'disambiguation',
    lllang: 'pl',
    lllimit: 'max',
    titles: titles.join('|'),
  });
  return get(`https://${lang}.wikipedia.org/w/api.php?${params}`);
}

/** title as written -> { page, missing, disambiguation, pl } */
const results = new Map();
for (const lang of ['pl', 'en']) {
  const titles = [...new Set(entries.filter((e) => e.lang === lang).map((e) => e.title))];
  for (let i = 0; i < titles.length; i += BATCH) {
    const chunk = titles.slice(i, i + BATCH);
    const data = await query(lang, chunk);
    const q = data.query ?? {};
    const follow = new Map();
    for (const n of q.normalized ?? []) follow.set(n.from, n.to);
    for (const r of q.redirects ?? []) follow.set(r.from, r.to);
    const pages = new Map((q.pages ?? []).map((p) => [p.title, p]));
    for (const t of chunk) {
      let title = t;
      for (let hops = 0; follow.has(title) && hops < 5; hops++) title = follow.get(title);
      const p = pages.get(title);
      results.set(`${lang}:${t}`, {
        page: title,
        missing: !p || p.missing === true || p.invalid === true,
        disambiguation: p?.pageprops?.disambiguation !== undefined,
        pl: lang === 'en' ? p?.langlinks?.find((l) => l.lang === 'pl')?.title : undefined,
      });
    }
    await sleep(1000);
  }
}

async function api(lang, params) {
  const qs = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params });
  return get(`https://${lang}.wikipedia.org/w/api.php?${qs}`).catch(() => ({}));
}

/** Titles worth trying instead of a broken one: the disambiguation page's own links and search hits. */
async function candidates(e, r) {
  const found = [];
  if (r.disambiguation) {
    const data = await api(e.lang, { prop: 'links', plnamespace: '0', pllimit: 'max', titles: r.page });
    const base = r.page.replace(/ \(.*\)$/, '').toLowerCase();
    for (const l of data.query?.pages?.[0]?.links ?? []) {
      if (l.title.toLowerCase().includes(base)) found.push(`${e.lang}:${l.title}`);
    }
  }
  for (const [lang, term] of [['pl', e.name], ['en', e.title]]) {
    const data = await api(lang, { list: 'search', srsearch: term, srlimit: '5', srprop: '' });
    for (const s of data.query?.search ?? []) found.push(`${lang}:${s.title}`);
    await sleep(1000);
  }
  return [...new Set(found)].slice(0, 20);
}

const problems = [];
const suggestions = [];
for (const e of entries) {
  const r = results.get(`${e.lang}:${e.title}`);
  const where = `${e.file}:${e.line} ${e.name}`;
  let problem;
  if (r.missing) problem = `${where}: no article "${e.lang}:${e.title}"`;
  else if (r.disambiguation) problem = `${where}: "${e.lang}:${e.title}" is a disambiguation page`;
  else if (r.pl) suggestions.push(`${where}: en:${e.title} -> pl:${r.pl}`);
  if (problem) problems.push(`${problem}; try: ${(await candidates(e, r)).join(' | ')}`);
}

console.log(`Checked ${entries.length} attractions (${results.size} titles).`);
for (const p of problems) console.log(`PROBLEM ${p}`);
for (const s of suggestions) console.log(`POLISH ${s}`);

if (process.env.GITHUB_ACTIONS) {
  // One annotation each: GitHub shows only a few annotations per step.
  const esc = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (problems.length) console.log(`::error title=Wikipedia links (${problems.length})::${esc(problems.join('\n'))}`);
  if (suggestions.length) console.log(`::notice title=Polish articles available (${suggestions.length})::${esc(suggestions.join('\n'))}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const md = [`### Wikipedia links: ${entries.length} attractions`, '', ...problems.map((p) => `- ❌ ${p}`), ...suggestions.map((s) => `- 🇵🇱 ${s}`)];
    await appendFile(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n');
  }
}
if (problems.length) process.exit(1);
