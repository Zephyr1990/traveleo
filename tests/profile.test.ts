import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { COUNTRIES, country } from '../src/lib/countries';
import { ATTRACTION_TYPES, parsePlaces } from '../src/lib/places';
import { computeProfile, MAX_SHIFT, MIN_RATINGS, MIX, myScore, profile, setProfileOn, shiftOf, type Mix, type ProfileInput } from '../src/lib/profile';
import { statuses } from '../src/lib/store';

const sc = (iso: string) => country(iso)!.score;
const input = (own: Record<string, number>, more: Partial<ProfileInput> = {}): ProfileInput => ({
  own,
  regions: [],
  returns: new Set(),
  wish: new Set(),
  seenTypes: null,
  ...more,
});
const changed = (p: ReturnType<typeof computeProfile>) => [...p.shifts.values()].filter((s) => s.delta !== 0);
const agree = (isos: string[]) => Object.fromEntries(isos.map((iso) => [iso, sc(iso)]));

describe('traveler profile model', () => {
  it('waits for five own scores', () => {
    const four = computeProfile(input({ ES: 10, GR: 10, CY: 10, MT: 10 }));
    expect(four.ratings).toBe(4);
    expect(four.active).toBe(false);
    expect(four.shifts.size).toBe(0);
    const withRegion = computeProfile(input({ ES: 10, GR: 10, CY: 10, MT: 10 }, { regions: [{ iso: 'ES', own: 10, app: 10 }] }));
    expect(withRegion.ratings).toBe(MIN_RATINGS);
    expect(withRegion.active).toBe(true);
  });

  it('changes nothing when the user agrees with Claude', () => {
    const p = computeProfile(input(agree(['ES', 'GR', 'PT', 'TH', 'MX', 'MA', 'JP'])));
    expect(p.active).toBe(true);
    expect(changed(p)).toHaveLength(0);
  });

  it('gives the same result for the same scores', () => {
    const own = { ES: 10, GR: 10, PT: 10, TH: 4, MX: 4 };
    const a = computeProfile(input(own));
    const b = computeProfile(input(own));
    expect([...a.shifts.values()]).toEqual([...b.shifts.values()]);
  });

  it('does not let one surprising score move 50 countries', () => {
    const own = { ...agree(['ES', 'GR', 'PT', 'TH']), MA: Math.max(1, sc('MA') - 3) };
    expect(changed(computeProfile(input(own))).length).toBeLessThan(50);
  });

  it('never moves a score by more than 2, never past 1-10, never touches own scores', () => {
    const own = { ES: 10, GR: 10, CY: 10, MT: 10, HR: 10, TH: 1, MX: 1, EG: 1, IN: 1, BR: 1 };
    const p = computeProfile(input(own));
    for (const s of p.shifts.values()) {
      expect(Math.abs(s.delta)).toBeLessThanOrEqual(MAX_SHIFT);
      expect(s.to).toBeGreaterThanOrEqual(1);
      expect(s.to).toBeLessThanOrEqual(10);
      expect(s.to - s.from).toBe(s.delta);
      if (s.delta) expect(s.reason).toMatch(/^Twój profil: .+\.$/);
    }
    for (const iso of Object.keys(own)) expect(p.shifts.has(iso)).toBe(false);
  });

  it('learns a liking for beaches from higher scores for beach countries', () => {
    const own = { MT: 10, CY: 10, GR: 10, HR: 10, CZ: sc('CZ') - 2, HU: sc('HU') - 2, SK: sc('SK') - 2, AT: sc('AT') - 2 };
    const p = computeProfile(input(own));
    const beach = p.weights.find((w) => w.id === 'beach');
    expect(beach?.value).toBeGreaterThan(0);
    const beachShare = (iso: string) => {
      const m = MIX.get(iso)!;
      return m.plaza / Object.values(m).reduce((a, b) => a + b, 0);
    };
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const shifts = [...p.shifts.values()];
    expect(mean(shifts.filter((s) => beachShare(s.iso) >= 0.3).map((s) => s.raw))).toBeGreaterThan(
      mean(shifts.filter((s) => beachShare(s.iso) === 0).map((s) => s.raw)),
    );
    expect(changed(p).some((s) => s.delta > 0 && /plaże/.test(s.reason))).toBe(true);
  });

  it('holds back for countries unlike any the user has scored', () => {
    // Only European scores, all much higher than Claude's: far, different countries barely move.
    const own = { CZ: 10, SK: 10, HU: 10, SI: 10, PL: 10, AT: 10 };
    const p = computeProfile(input(own));
    expect(p.shifts.get('DE')!.raw).toBeGreaterThan(p.shifts.get('MZ')!.raw);
    expect(p.shifts.get('MZ')!.delta).toBe(0);
  });

  it('counts ticked attractions as a small nudge', () => {
    const seenTypes = { miasto: 0, zabytek: 0, muzeum: 0, natura: 0, gory: 12, plaza: 0 } as Mix;
    const p = computeProfile(input(agree(['ES', 'GR', 'PT', 'TH', 'MX']), { seenTypes }));
    const mountains = p.weights.find((w) => w.id === 'mountains');
    expect(mountains?.value).toBeGreaterThan(0);
    expect(mountains!.value).toBeLessThanOrEqual(0.3);
  });

  it('treats a return visit and the wish list as liking, with less weight than a score', () => {
    const base = agree(['ES', 'GR', 'PT', 'TH', 'MX']);
    const plain = computeProfile(input(base));
    const liked = computeProfile(input(base, { returns: new Set(['EG']), wish: new Set(['MA', 'TN', 'JO']) }));
    const raw = (p: ReturnType<typeof computeProfile>, iso: string) => p.shifts.get(iso)?.raw ?? 0;
    expect(raw(liked, 'DZ')).toBeGreaterThan(raw(plain, 'DZ'));
  });
});

describe('attraction mix', () => {
  it('matches the places files (run node scripts/build-mix.mjs after editing them)', () => {
    const dir = 'src/data/places';
    for (const file of readdirSync(dir)) {
      const iso = file.replace('.txt', '');
      const places = parsePlaces(iso, readFileSync(`${dir}/${file}`, 'utf8'));
      const counts = Object.fromEntries(ATTRACTION_TYPES.map((t) => [t, places.attractions.filter((a) => a.type === t).length]));
      expect(MIX.get(iso), iso).toEqual(counts);
    }
    expect(MIX.size).toBe(COUNTRIES.length);
  });
});

describe('scores in the app', () => {
  afterEach(() => {
    statuses.value = {};
    setProfileOn(true);
  });

  const rec = (iso: string, score: number) => ({ iso, status: null, score, updatedAt: '' });

  it('shows the own score, else Claude adjusted by the profile, unless switched off', () => {
    const own = { MT: 10, CY: 10, GR: 10, HR: 10, CZ: sc('CZ') - 2, HU: sc('HU') - 2, SK: sc('SK') - 2, AT: sc('AT') - 2 };
    statuses.value = Object.fromEntries(Object.entries(own).map(([iso, s]) => [iso, rec(iso, s)]));
    expect(profile.value.active).toBe(true);
    const moved = [...profile.value.shifts.values()].find((s) => s.delta !== 0)!;
    const c = country(moved.iso)!;
    expect(myScore(c)).toBe(moved.to);
    expect(shiftOf(c.iso)?.delta).toBe(moved.delta);
    expect(myScore(country('GR')!)).toBe(10);
    setProfileOn(false);
    expect(myScore(c)).toBe(c.score);
    expect(shiftOf(c.iso)).toBeNull();
  });
});
