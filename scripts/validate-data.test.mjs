import test from "node:test";
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkDist } from "./check-dist.mjs";
import { validateData } from "./validate-data.mjs";

const newYearEvent = {
  id: "test-event",
  cityId: "seoul",
  name: "测试活动",
  nameKo: "테스트",
  placeId: "gyeongbokgung",
  regionId: "jongno",
  verifiedAt: "2026-12-04",
  year: 2026,
  status: "confirmed",
  sourceIds: ["gyeongbokgung-guide"],
  sessions: [
    { start: "2026-12-31T23:00:00+09:00", end: "2027-01-01T01:00:00+09:00" },
  ],
};
const withEvent = (changes) => (events) =>
  events.push({ ...newYearEvent, ...changes });
const cases = [
  [
    "duplicate place ID",
    "places.json",
    (a) => (a[1].id = a[0].id),
    /duplicate place/,
  ],
  ["missing Korean name", "places.json", (a) => delete a[0].nameKo, /nameKo/],
  [
    "latitude/longitude reversed",
    "places.json",
    (a) => a[0].coordinates.reverse(),
    /WGS84/,
  ],
  [
    "unknown region ID",
    "places.json",
    (a) => (a[0].regionId = "missing"),
    /unknown region/,
  ],
  [
    "unknown source ID",
    "places.json",
    (a) => a[0].sourceIds.push("missing"),
    /unknown source/,
  ],
  [
    "invalid date",
    "places.json",
    (a) => (a[0].verifiedAt = "2026-02-31"),
    /invalid date/,
  ],
  [
    "invalid scheme",
    "sources.json",
    (a) => (a[0].url = "ftp://example.org/"),
    /HTTPS/,
  ],
  [
    "broken polygon",
    "regions.geojson",
    (a) => a.features[0].geometry.coordinates[0].pop(),
    /unclosed ring/,
  ],
  [
    "reversed travel period",
    "city.json",
    (a) => (a.tripEnd = "2025-01-01"),
    /trip ends/,
  ],
  [
    "missing style for region used by place",
    "city.json",
    (a) => delete a.regionStyles.jongno,
    /regionStyles/,
  ],
  [
    "nested private data",
    "places.json",
    (a) => (a[0].i18n = { en: { privateNote: "secret" } }),
    /forbidden private key/,
  ],
  [
    "invalid transit duration",
    "places.json",
    (a) =>
      (a[0].transit = [
        { station: "站", stationKo: "역", line: "2", walkMinutes: 0 },
      ]),
    /walkMinutes/,
  ],
  [
    "invalid closing day",
    "places.json",
    (a) =>
      (a[0].hours = {
        note: "10:00–20:00",
        verifiedAt: "2026-12-04",
        closedDays: ["someday"],
      }),
    /closedDays/,
  ],
  [
    "inverted price range",
    "places.json",
    (a) => (a[0].priceKrw = { min: 10, max: 9, per: "item" }),
    /priceKrw/,
  ],
  [
    "invalid payment flag",
    "places.json",
    (a) => (a[0].payment = { foreignCard: "yes", cashOnly: false }),
    /foreignCard/,
  ],
  [
    "invalid reservation",
    "places.json",
    (a) => (a[0].reservation = "maybe"),
    /reservation/,
  ],
  [
    "numeric Kakao ID",
    "places.json",
    (a) => (a[0].kakaoPlaceId = 42),
    /kakaoPlaceId/,
  ],
  [
    "invalid English experiences",
    "places.json",
    (a) => (a[0].i18n = { en: { experiences: "Test" } }),
    /i18n.en.experiences/,
  ],
  [
    "unlinked FX source",
    "city.json",
    (a) =>
      (a.currency.fx = {
        USD: 0.001,
        CNY: 0.005,
        asOf: "2026-12-04",
        sourceId: "missing",
      }),
    /currency source/,
  ],
  [
    "wrong event timezone offset",
    "events.json",
    withEvent({
      sessions: [
        { ...newYearEvent.sessions[0], start: "2026-12-31T23:00:00Z" },
      ],
    }),
    /ISO 8601/,
  ],
  [
    "wrong local event year",
    "events.json",
    withEvent({ year: 2027 }),
    /event year/,
  ],
  [
    "mismatched event place and region",
    "events.json",
    withEvent({ regionId: "anam" }),
    /place and region disagree/,
  ],
  [
    "invalid exception calendar date",
    "events.json",
    withEvent({ exceptions: [{ date: "2027-02-29", note: "停办" }] }),
    /invalid date/,
  ],
  [
    "unknown stop ID",
    "routes.json",
    (a) => (a[0].stops[0].placeId = "missing"),
    /unknown route stop/,
  ],
  ["too few route stops", "routes.json", (a) => a[0].stops.pop(), /3–5 stops/],
];
for (const [name, file, mutate, expected] of cases) {
  test(name, async (t) => {
    const dir = await mkdtemp(path.join(tmpdir(), "travelatlas-validate-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await cp(new URL("../data/", import.meta.url), dir, { recursive: true });
    const filename = path.join(dir, "seoul", file);
    const data = JSON.parse(await readFile(filename, "utf8"));
    mutate(data);
    await writeFile(filename, JSON.stringify(data));
    await assert.rejects(validateData(dir), expected);
  });
}

test("cross-year sessions and documented public notes pass", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "travelatlas-validate-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(new URL("../data/", import.meta.url), dir, { recursive: true });
  await writeFile(
    path.join(dir, "seoul", "events.json"),
    JSON.stringify([
      { ...newYearEvent, exceptions: [{ date: "2027-01-01", note: "停办" }] },
    ]),
  );
  await validateData(dir);
});

for (const [name, file, content, expected] of [
  [
    "private directory",
    "static/private-export/contents.txt",
    "",
    /private-export/,
  ],
  ["backup filename", "data/seoul/photos/a.backup.json", "{}", /backup/],
  ["export filename", "travelatlas-backup-seoul.json", "{}", /backup/],
  [
    "private object",
    "data/seoul/places.json",
    '[{"lodging":{}}]',
    /forbidden private key.*lodging/,
  ],
  [
    "private GeoJSON field",
    "data/seoul/context.geojson",
    '{"properties":{"records":[]}}',
    /forbidden private key.*records/,
  ],
  [
    "local backup disguised as route note",
    "data/seoul/routes.json",
    '[{"note":"secret"}]',
    /forbidden private key.*note/,
  ],
  [
    "public guide prose",
    "data/seoul/guides/anam.md",
    "public notes about accommodation",
    null,
  ],
]) {
  test(`dist scan: ${name}`, async (t) => {
    const dir = await mkdtemp(path.join(tmpdir(), "travelatlas-dist-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(path.join(dir, "data"));
    await writeFile(
      path.join(dir, "data", "index.json"),
      '{"defaultCity":"seoul"}',
    );
    const target = path.join(dir, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
    if (expected) await assert.rejects(checkDist(dir), expected);
    else await checkDist(dir);
  });
}
