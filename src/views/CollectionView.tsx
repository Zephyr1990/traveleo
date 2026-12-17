import { useState } from 'preact/hooks';
import { Icon } from '../components/Icon';
import { TabBar } from '../components/TabBar';
import { CONTINENTS, COUNTRIES, country, flagUrl, searchCountries } from '../lib/countries';
import { hrefs, navigate } from '../lib/router';
import { collections, deleteCollection, saveCollection, visited } from '../lib/store';
import { Ring, useCollections } from './CollectionsView';

export function CollectionView({ id }: { id: string }) {
  const c = useCollections().find((x) => x.id === id);
  if (!c) {
    return (
      <div class="screen paper-2">
        <div class="empty">
          Nie ma takiej kolekcji.
          <a class="btn outline" href={hrefs.collections()}>
            Kolekcje
          </a>
        </div>
        <TabBar active="stats" />
      </div>
    );
  }
  const v = visited.value;
  async function remove() {
    if (!window.confirm(`Usunąć kolekcję „${c!.name}”?`)) return;
    await deleteCollection(c!.id);
    navigate(hrefs.collections());
  }
  return (
    <div class="screen paper-2">
      <header class="navy-head double">
        <a class="pill" href={hrefs.collections()}>
          <Icon name="back" size={20} stroke={2} />
          Kolekcje
        </a>
        <div class="head-row" style={{ alignItems: 'center' }}>
          <div class="head-title">
            <span class="kicker">Kolekcja</span>
            <h1 class="display" style={{ fontSize: '32px' }}>
              {c.name}
            </h1>
            <span class="head-sub">{c.hint}</span>
          </div>
          <div style={{ background: 'var(--card)', borderRadius: '50%', padding: '4px', color: 'var(--ink)' }}>
            <Ring got={c.got} all={c.all} ink={c.ink} />
          </div>
        </div>
        {c.custom && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <a class="pill" href={hrefs.collectionEdit(c.id)} style={{ paddingLeft: '14px' }}>
              Edytuj
            </a>
            <button class="pill" type="button" onClick={() => void remove()} style={{ paddingLeft: '14px' }}>
              Usuń
            </button>
          </div>
        )}
      </header>
      <div class="check-list">
        {c.kind === 'continents'
          ? CONTINENTS.map((k) => {
              const all = COUNTRIES.filter((x) => x.continent === k.id);
              const got = all.filter((x) => v.has(x.iso)).length;
              return (
                <div key={k.id} class="check-row">
                  <span style={{ fontWeight: 600 }}>{k.name}</span>
                  <span class="note-muted">
                    {got}/{all.length}
                  </span>
                  <span class={got > 0 ? 'tick on' : 'tick'}>{got > 0 && <Icon name="check" size={16} stroke={3} />}</span>
                </div>
              );
            })
          : c.items.length === 0
            ? [
                <div key="empty" class="empty">
                  {c.id === 'tens' ? 'Żaden kraj nie ma jeszcze oceny 10.' : 'Kolekcja jest pusta. Dodaj do niej kraje w edycji.'}
                </div>,
              ]
            : COUNTRIES.filter((x) => c.items.includes(x.iso)).map((x) => (
                <a key={x.iso} class="check-row" href={hrefs.country(x.iso)}>
                  <img src={flagUrl(x.iso)} alt="" loading="lazy" />
                  <span style={{ fontWeight: 600 }}>{x.name}</span>
                  <span class={v.has(x.iso) ? 'tick on' : 'tick'} aria-label={v.has(x.iso) ? 'odwiedzony' : 'jeszcze nie'}>
                    {v.has(x.iso) && <Icon name="check" size={16} stroke={3} />}
                  </span>
                </a>
              ))}
      </div>
      <TabBar active="stats" />
    </div>
  );
}

export function CollectionEditView({ id }: { id: string | null }) {
  const existing = id ? collections.value.find((c) => c.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(existing?.isos ?? []));
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  if (id && !existing) {
    return (
      <div class="screen paper-2">
        <div class="empty">Nie ma takiej kolekcji.</div>
        <TabBar active="stats" />
      </div>
    );
  }

  function toggle(iso: string) {
    const next = new Set(picked);
    if (next.has(iso)) next.delete(iso);
    else next.add(iso);
    setPicked(next);
  }

  async function save(e: Event) {
    e.preventDefault();
    if (!name.trim()) return setError('Nadaj kolekcji nazwę.');
    if (picked.size === 0) return setError('Wybierz co najmniej jeden kraj.');
    const saved = await saveCollection({ id, name, isos: [...picked] });
    navigate(hrefs.collection(saved.id));
  }

  const list = searchCountries(query);
  const chosen = [...picked].map((iso) => country(iso)?.name).filter(Boolean);

  return (
    <form class="screen paper-2" onSubmit={save} noValidate>
      <header class="navy-head double">
        <a class="pill" href={existing ? hrefs.collection(existing.id) : hrefs.collections()}>
          <Icon name="back" size={20} stroke={2} />
          {existing ? existing.name : 'Kolekcje'}
        </a>
        <div class="head-title">
          <span class="kicker">Własna kolekcja</span>
          <h1 class="display">{existing ? 'Edytuj' : 'Nowa kolekcja'}</h1>
        </div>
        <div class="field">
          <label for="col-name" style={{ color: 'var(--pale)' }}>
            NAZWA
          </label>
          <input id="col-name" class="input" value={name} placeholder="np. Bałkany, Wyspy Kanaryjskie" onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </div>
        <div class="search-box">
          <Icon name="search" size={20} stroke={2} />
          <input class="input" type="search" placeholder="Szukaj kraju" aria-label="Szukaj kraju" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
        </div>
        <span class="head-sub">
          Wybrane: {picked.size}
          {chosen.length ? ` (${chosen.slice(0, 4).join(', ')}${chosen.length > 4 ? '…' : ''})` : ''}
        </span>
      </header>
      <div class="check-list">
        {list.map((x) => (
          <button key={x.iso} type="button" class="check-row" aria-pressed={picked.has(x.iso)} onClick={() => toggle(x.iso)}>
            <img src={flagUrl(x.iso)} alt="" loading="lazy" />
            <span style={{ fontWeight: 600 }}>{x.name}</span>
            <span class={picked.has(x.iso) ? 'tick on' : 'tick'}>{picked.has(x.iso) && <Icon name="check" size={16} stroke={3} />}</span>
          </button>
        ))}
      </div>
      <div style={{ position: 'sticky', bottom: 'calc(var(--tabbar-h) + 8px)', padding: '12px 14px 0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {error && (
          <span class="form-error" role="alert" style={{ background: 'var(--card)', padding: '8px 12px', borderRadius: '10px' }}>
            {error}
          </span>
        )}
        <button class="btn primary big" type="submit">
          Zapisz kolekcję
        </button>
      </div>
      <TabBar active="stats" />
    </form>
  );
}
