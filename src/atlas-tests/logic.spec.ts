import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadBackdrop, loadCatalog, type AtlasEvent, type AtlasPlace, type Catalog } from '../src/atlas/catalog.ts';
import { eventsIn } from '../src/atlas/logic/events.ts';
import { matchesQuery, selectListPlaces, selectMapPlaces, type FilterState } from '../src/atlas/logic/filter.ts';
import { driverCardText, kakaoLink, kakaoRouteLink, naverLink } from '../src/atlas/logic/links.ts';
import { approx, formatKrw } from '../src/atlas/logic/money.ts';
import { createPrivateStore, type PrivateBackup } from '../src/atlas/logic/private-store.ts';
import { parseHash, shareUrl, toHash, type UrlState } from '../src/atlas/logic/url-state.ts';

function readSeoul<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../../data/seoul/${name}`, import.meta.url), 'utf8'));
}

const root = 'data/seoul/';
const catalog: Catalog = {
  root,
  city: readSeoul('city.json'),
  regions: readSeoul<{ features: Catalog['regions'] }>('regions.geojson').features,
  places: readSeoul('places.json'),
  events: [],
  routes: [],
  sources: [],
  photos: [],
};
const state: FilterState = { query: '', category: '', regionId: null, viewportOnly: false, bounds: null };
const palace = catalog.places.find((place) => place.id === 'gyeongbokgung')!;
const ids = (places: AtlasPlace[]) => places.map((place) => place.id);

test('critical catalog requests skip both backdrop files and tolerate missing optional lists', async ({ mock }) => {
  const seen: string[] = [];
  mock.method(globalThis, 'fetch', async (url: string) => {
    seen.push(url);
    if (url === 'data/index.json') return Response.json({ defaultCity: 'seoul' });
    if (url === root + 'events.json' || url === root + 'routes.json') return new Response('', { status: 404 });
    return Response.json(readSeoul(url.slice(root.length)));
  });
  const loaded = await loadCatalog();
  assert.deepEqual(
    loaded.regions.map((feature) => feature.properties.id),
    catalog.city.regionOrder,
  );
  assert.deepEqual(loaded.events, []);
  assert.deepEqual(loaded.routes, []);
  assert.equal(loaded.places.length, catalog.places.length);
  assert.deepEqual(
    seen.sort(),
    [
      'data/index.json',
      ...[
        'city.json',
        'events.json',
        'photos/credits.json',
        'places.json',
        'regions.geojson',
        'routes.json',
        'sources.json',
      ].map((name) => root + name),
    ].sort(),
  );
});

test('backdrop requests degrade individually on parse or fetch failure', async ({ mock }) => {
  const districts = readSeoul('districts.geojson');
  const fetch = mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === root + 'districts.geojson') return Response.json(districts);
    return new Response('broken JSON');
  });
  assert.deepEqual(await loadBackdrop(root), { districts, context: null });
  fetch.mock.mockImplementation(async () => {
    throw new Error('offline');
  });
  assert.deepEqual(await loadBackdrop(root), { districts: null, context: null });
});

test('hash state round-trips stable paths, Unicode and empty filters', () => {
  const states: UrlState[] = [
    { route: { kind: 'home' } },
    { route: { kind: 'region', id: 'anam' }, query: '', category: '', lang: 'en' },
    { route: { kind: 'place', id: 'gyeongbokgung' }, query: '한국 & 咖啡 + ? # 😀', category: 'cafe', lang: 'zh' },
  ];
  for (const item of states) assert.deepEqual(parseHash(toHash(item)), item);
  assert.equal(
    shareUrl('https://example.test/TravelAtlas/?mode=map#/r/anam', states[0]),
    'https://example.test/TravelAtlas/?mode=map#/',
  );
});

test('invalid hash shapes, language, path escapes and encoding fall back to home', () => {
  for (const hash of ['', '/p/a', '#/p/', '#/p/a/b', '#/r/%2F', '#/?q=%E2%98', '#/?lang=ko', '#ab?lang=en']) {
    assert.deepEqual(parseHash(hash), { route: { kind: 'home' } });
  }
});

test('search understands Korean, English, Chinese, and normalized spacing', () => {
  for (const query of ['  GYEONGBOKGUNG   Palace ', '경복궁', '景福宫', '历史文化']) {
    assert.equal(matchesQuery(palace, catalog, query), true, query);
  }
  assert.equal(matchesQuery(palace, catalog, '未收录'), false);
});

test('every list result appears in the map result under the same filters', () => {
  const priv = new Map([[palace.id, { placeId: palace.id, want: true, updatedAt: '2026-12-04T00:00:00Z' }]]);
  for (const query of ['', 'seoul', '宫']) {
    for (const category of ['', 'history', 'cafe']) {
      for (const regionId of [null, ...catalog.city.regionOrder]) {
        for (const viewportOnly of [false, true]) {
          for (const privateFilter of ['all', 'want', 'visited', 'starred'] as const) {
            const s: FilterState = {
              ...state,
              query,
              category,
              regionId,
              viewportOnly,
              privateFilter,
              bounds: [
                [37.57, 126.97],
                [37.58, 126.99],
              ],
            };
            for (const zoom of [1, 2, 3] as const) {
              const mapIds = new Set(ids(selectMapPlaces(catalog, s, zoom, palace.id, priv)));
              assert.ok(ids(selectListPlaces(catalog, s, priv)).every((id) => mapIds.has(id)));
            }
          }
        }
      }
    }
  }
  assert.deepEqual(ids(selectListPlaces(catalog, { ...state, privateFilter: 'want' }, priv)), [palace.id]);
});

test('nearby regions share map and list results and viewport bounds use latitude first', () => {
  const center = catalog.regions.find((region) => region.properties.id === 'jongno')!.properties.center;
  const near: AtlasPlace = { ...palace, id: 'near', regionId: 'seongsu', coordinates: center };
  const far: AtlasPlace = { ...near, id: 'far', coordinates: [center[0] + 0.03, center[1]] };
  const data = { ...catalog, places: [near, far] };
  const region = { ...state, regionId: 'jongno' };
  assert.deepEqual(ids(selectListPlaces(data, region)), ['near']);
  assert.deepEqual(ids(selectMapPlaces(data, region, 1, null)), ['near', 'far']);
  assert.deepEqual(
    ids(
      selectListPlaces(data, {
        ...region,
        viewportOnly: true,
        bounds: [
          [center[1], center[0]],
          [center[1], center[0]],
        ],
      }),
    ),
    ['near'],
  );
});

test('open-now retains unknown hours and checks overnight periods in Seoul', ({ mock }) => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-04T16:00:00Z') });
  const opens = { ...palace, id: 'overnight', hours: { note: '22:00–03:00', verifiedAt: '2026-12-04' } };
  const closes = { ...opens, id: 'closed', hours: { ...opens.hours, closedDays: ['fri'] } };
  const uncertain: AtlasPlace = { ...palace, hours: 'unknown' };
  const data = { ...catalog, places: [opens, closes, uncertain] };
  assert.deepEqual(ids(selectListPlaces(data, { ...state, openNow: true })), [opens.id, uncertain.id]);
});

test('map links prefer verified IDs and preserve Korean text and coordinate order on fallback', () => {
  const named = { ...palace, nameKo: '궁, 남문' };
  const encoded = encodeURIComponent(named.nameKo);
  const [lng, lat] = named.coordinates;
  assert.equal(naverLink(named), `https://map.naver.com/p/search/${encoded}`);
  assert.equal(kakaoLink(named), `https://map.kakao.com/link/map/${encoded},${lat},${lng}`);
  assert.equal(kakaoRouteLink(named), `https://map.kakao.com/link/to/${encoded},${lat},${lng}`);
  assert.equal(naverLink({ ...named, naverPlaceId: '42' }), 'https://map.naver.com/p/entry/place/42');
  assert.equal(kakaoLink({ ...named, kakaoPlaceId: '42' }), 'https://place.map.kakao.com/42');
  assert.deepEqual(driverCardText(named), { title: named.nameKo, address: named.addressKo, phrase: '여기로 가주세요' });
});

const newYear: AtlasEvent = {
  id: 'new-year-test',
  cityId: 'seoul',
  name: '跨年测试',
  nameKo: '테스트',
  sessions: [{ start: '2026-12-31T23:00:00+09:00', end: '2027-01-01T02:00:00+09:00' }],
  status: 'confirmed',
  year: 2026,
  verifiedAt: '2026-12-04',
  sourceIds: ['test-source'],
};
const seoul = 'Asia/Seoul';

test('event windows follow Seoul calendar days across midnight and the year boundary', () => {
  assert.deepEqual(eventsIn([newYear], 'today', new Date('2026-12-31T15:30:00Z'), seoul), [newYear]);
  assert.deepEqual(eventsIn([newYear], 'today', new Date('2027-01-01T15:30:00Z'), seoul), []);
  assert.deepEqual(
    eventsIn([newYear], 'trip', new Date('2027-01-03'), seoul, { start: '2027-01-01', end: '2027-01-01' }),
    [newYear],
  );
  assert.deepEqual(eventsIn([newYear], { from: '2026-12-30', to: '2026-12-30' }, new Date('2027-01-01'), seoul), []);
  assert.deepEqual(eventsIn([newYear], { from: '2027-02-29', to: '2027-03-01' }, new Date('2027-01-01'), seoul), []);
});

test('event exceptions remove local days and cancelled events', () => {
  const exception = { ...newYear, exceptions: [{ date: '2027-01-01', note: '停办' }] };
  assert.deepEqual(eventsIn([exception], 'today', new Date('2026-12-31T14:30:00Z'), seoul), [exception]);
  assert.deepEqual(
    eventsIn([exception, { ...newYear, status: 'cancelled' }], 'today', new Date('2026-12-31T15:30:00Z'), seoul),
    [],
  );
});

test('ending soon uses the last active session and ignores sessions already over', () => {
  const later: AtlasEvent = {
    ...newYear,
    sessions: [...newYear.sessions, { start: '2027-01-03T18:00:00+09:00', end: '2027-01-03T20:00:00+09:00' }],
  };
  const now = new Date('2026-12-31T14:30:00Z');
  assert.deepEqual(eventsIn([newYear, later], 'next3days', now, seoul), [newYear, later]);
  assert.deepEqual(eventsIn([newYear, later], 'endingSoon', now, seoul), [newYear]);
  const canceledLastDay = { ...later, exceptions: [{ date: '2027-01-03', note: '停办' }] };
  assert.deepEqual(eventsIn([canceledLastDay], 'endingSoon', now, seoul), [canceledLastDay]);
});

test('KRW uses whole won and optional FX formats rounded approximations', () => {
  assert.equal(formatKrw(12000, 'zh'), '₩12,000');
  assert.equal(formatKrw(12000, 'en'), '₩12,000');
  assert.equal(approx(12000, undefined, 'USD'), '');
  const fx = { USD: 0.00075, CNY: 0.005, asOf: '2026-12-04', sourceId: 'test-source' };
  assert.equal(approx(12000, fx, 'USD'), '≈ $9');
  assert.equal(approx(12000, fx, 'CNY'), '≈ ¥60');
});

function localStorageFixture(t: import('node:test').TestContext) {
  const values = new Map<string, string>();
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const indexed = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
  const local = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (indexed) Object.defineProperty(globalThis, 'indexedDB', indexed);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  });
  return local;
}

test('private records survive reload and combine partial updates in city-specific storage', async (t) => {
  localStorageFixture(t);
  const store = createPrivateStore();
  await Promise.all([
    store.upsert('seoul', { placeId: palace.id, spentKrw: 12000 }),
    store.upsert('seoul', { placeId: palace.id, want: true }),
  ]);
  const reloaded = createPrivateStore();
  const record = (await reloaded.load('seoul')).get(palace.id);
  assert.equal(record?.spentKrw, 12000);
  assert.equal(record?.want, true);
  assert.equal((await reloaded.load('another-city')).size, 0);
  assert.equal((await reloaded.remove('seoul', palace.id)).size, 0);
});

test('invalid backups leave existing records untouched and valid replace round-trips settings', async (t) => {
  localStorageFixture(t);
  const store = createPrivateStore();
  await store.upsert('seoul', { placeId: palace.id, visited: '2026-12-03', note: '原有内容' });
  const records = await store.load('seoul');
  const backup = await store.exportBackup('seoul');
  const invalid = [
    { ...backup, records: [{ ...backup.records[0], visited: '2026-02-31' }] },
    { ...backup, records: [...backup.records, ...backup.records] },
  ];
  for (const value of invalid) {
    assert.deepEqual(await store.importBackup(value, 'replace'), { ok: false, error: 'invalid-backup' });
    assert.deepEqual(await store.load('seoul'), records);
  }
  const settings = { lang: 'en', tripStart: '2026-12-25' } as const;
  const roundTrip = { ...backup, settings };
  await store.remove('seoul', palace.id);
  assert.deepEqual(await store.importBackup(JSON.parse(JSON.stringify(roundTrip)), 'replace'), { ok: true, count: 1 });
  assert.deepEqual(await store.load('seoul'), records);
  assert.deepEqual((await store.exportBackup('seoul')).settings, settings);
});

test('private merge compares instants and quota errors preserve existing data', async (t) => {
  const local = localStorageFixture(t);
  const store = createPrivateStore();
  const baseline: PrivateBackup = {
    app: 'TravelAtlas',
    schema: 1,
    cityId: 'seoul',
    exportedAt: '2026-12-04T00:00:00Z',
    records: [{ placeId: palace.id, updatedAt: '2026-12-04T01:00:00+09:00', note: 'existing' }],
  };
  assert.deepEqual(await store.importBackup(baseline, 'replace'), { ok: true, count: 1 });
  const newer = { ...baseline, records: [{ placeId: palace.id, updatedAt: '2026-12-03T17:00:00Z', note: 'newer' }] };
  assert.deepEqual(await store.importBackup(newer, 'merge'), { ok: true, count: 1 });
  assert.deepEqual(await store.importBackup(baseline, 'merge'), { ok: true, count: 1 });
  assert.equal((await store.load('seoul')).get(palace.id)?.note, 'newer');
  t.mock.method(local, 'setItem', () => {
    throw new DOMException('storage full', 'QuotaExceededError');
  });
  assert.deepEqual(await store.importBackup(baseline, 'replace'), { ok: false, error: 'quota' });
  await assert.rejects(store.upsert('seoul', { placeId: palace.id, note: 'lost' }), /quota/);
  assert.equal((await store.load('seoul')).get(palace.id)?.note, 'newer');
});
