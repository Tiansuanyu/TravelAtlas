import test from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { validateData } from "./validate-data.mjs";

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
