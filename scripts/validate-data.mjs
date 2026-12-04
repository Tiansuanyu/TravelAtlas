// Validate the exact catalog that the production builder copies into the site.
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const defaultRoot = fileURLToPath(new URL("../data/", import.meta.url));
const json = async (dir, name) =>
  JSON.parse(await readFile(path.join(dir, name), "utf8"));
const text = (v) => typeof v === "string" && v.trim().length > 0;
const id = (v) => typeof v === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const fields = (v, names) =>
  names.forEach((k) =>
    assert(text(v[k]), `missing ${k} in ${v.id ?? "record"}`),
  );
function strings(v, name) {
  assert(
    Array.isArray(v) && v.length && v.every(text),
    `invalid or empty ${name}`,
  );
}
function ids(rows, what) {
  assert(Array.isArray(rows), `invalid ${what} collection`);
  const keys = rows.map((r) => r.id);
  assert(
    keys.every(id) && new Set(keys).size === keys.length,
    `invalid or duplicate ${what} ID`,
  );
  return new Set(keys);
}
function date(v) {
  assert(
    text(v) &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      !isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    `invalid date ${v}`,
  );
}
function url(v) {
  assert(
    text(v) && new URL(v).protocol === "https:",
    `expected HTTPS URL: ${v}`,
  );
}
function position(p, bounds) {
  assert(
    Array.isArray(p) &&
      p.length === 2 &&
      p.every(Number.isFinite) &&
      Math.abs(p[0]) <= 180 &&
      Math.abs(p[1]) <= 90,
    "invalid WGS84 longitude / latitude",
  );
  if (bounds)
    assert(
      p.every((v, k) => v >= bounds[0][k] && v <= bounds[1][k]),
      `point outside city bounds: ${p}`,
    );
}
function geometry(g) {
  const line = (points) => {
    assert(Array.isArray(points) && points.length >= 2, "invalid line");
    points.forEach((p) => position(p));
  };
  const polygon = (rings) => {
    assert(Array.isArray(rings) && rings.length, "empty polygon");
    for (const ring of rings) {
      line(ring);
      assert(
        ring.length >= 4 && new Set(ring.map((p) => p.join(","))).size >= 3,
        "invalid ring",
      );
      assert.deepEqual(ring[0], ring.at(-1), "unclosed ring");
    }
  };
  assert(
    g && Array.isArray(g.coordinates) && g.coordinates.length,
    "missing geometry",
  );
  switch (g.type) {
    case "Point":
      position(g.coordinates);
      break;
    case "LineString":
      line(g.coordinates);
      break;
    case "MultiLineString":
      g.coordinates.forEach(line);
      break;
    case "Polygon":
      polygon(g.coordinates);
      break;
    case "MultiPolygon":
      g.coordinates.forEach(polygon);
      break;
    default:
      throw new Error(`unsupported geometry ${g.type}`);
  }
}
function features(doc, polygonOnly) {
  assert(
    doc.type === "FeatureCollection" &&
      Array.isArray(doc.features) &&
      doc.features.length,
    "invalid feature collection",
  );
  for (const f of doc.features) {
    assert(f.type === "Feature" && f.properties, "missing feature properties");
    if (polygonOnly)
      assert(
        ["Polygon", "MultiPolygon"].includes(f.geometry.type),
        "expected boundary polygon",
      );
    geometry(f.geometry);
  }
  return doc.features.map((f) => f.properties);
}
async function validate(root, name) {
  const dir = path.join(root, name);
  const [c, r, p, s, d, ctx, photos] = await Promise.all(
    [
      "city.json",
      "regions.geojson",
      "places.json",
      "sources.json",
      "districts.geojson",
      "context.geojson",
      "photos/credits.json",
    ].map((f) => json(dir, f)),
  );
  fields(c, [
    "id",
    "name",
    "nameKo",
    "nameEn",
    "country",
    "countryCode",
    "timezone",
    "language",
    "dataVersion",
    "districtCredit",
  ]);
  assert.equal(c.id, name);
  new Intl.DateTimeFormat("en", { timeZone: c.timezone });
  date(c.tripStart);
  date(c.tripEnd);
  assert(c.tripEnd >= c.tripStart, "trip ends before start");
  assert(Array.isArray(c.bounds) && c.bounds.length === 2);
  c.bounds.forEach((v) => position(v));
  assert(
    c.bounds[0].every((v, k) => v < c.bounds[1][k]),
    "invalid city bounds",
  );
  position(c.center, c.bounds);
  assert(Number.isFinite(c.zoom) && c.zoom >= 0 && c.zoom <= 19);
  url(c.tileUrl);
  for (const l of c.landmarks) {
    position(l.coordinates, c.bounds);
    fields(l, ["name", "kind"]);
  }
  const rs = features(r, true),
    regionIds = ids(rs, "region");
  const sourceIds = ids(s, "source");
  ids(p, "place");
  features(ctx, false);
  ids(features(d, true), "district");
  assert.deepEqual(
    [...regionIds].sort(),
    [...c.regionOrder].sort(),
    "regionOrder must enumerate all regions once",
  );
  for (const item of rs) {
    fields(item, ["name", "nameEn", "nameKo", "summary", "guide"]);
    assert.equal(item.kind, "travel");
    strings(item.tags, "region tags");
    position(item.center, c.bounds);
    const style = c.regionStyles[item.id];
    assert(
      style &&
        /^#[a-f0-9]{6}$/i.test(style.color) &&
        /^[a-z-]+$/.test(style.icon),
    );
    assert(/^guides\/[a-z0-9-]+\.md$/.test(item.guide));
    assert(text(await readFile(path.join(dir, item.guide), "utf8")));
    assert((await stat(path.join(dir, "photos", item.id + ".webp"))).size > 0);
  }
  for (const x of s) {
    fields(x, ["id", "title", "platform"]);
    url(x.url);
    date(x.retrievedAt);
    strings(x.supports, "source claims");
  }
  for (const x of p) {
    fields(x, ["name", "nameKo", "summary", "addressKo", "verification"]);
    assert.equal(x.cityId, c.id);
    assert(regionIds.has(x.regionId), `unknown region for ${x.id}`);
    position(x.coordinates, c.bounds);
    date(x.verifiedAt);
    assert(
      [
        "unverified",
        "community_reported",
        "cross_checked",
        "official_verified",
        "stale",
        "conflicting",
      ].includes(x.verification),
    );
    assert.equal(typeof x.landmark, "boolean");
    strings(x.tags, "place tags");
    strings(x.experiences, "experiences");
    strings(x.cautions, "cautions");
    strings(x.categories, "categories");
    assert(
      x.categories.every((k) => Object.hasOwn(c.categories, k)),
      `unknown category: ${x.id}`,
    );
    strings(x.sourceIds, "sources");
    assert(
      x.sourceIds.every((k) => sourceIds.has(k)),
      `unknown source: ${x.id}`,
    );
  }
  assert.deepEqual(
    photos.map((x) => x.regionId).sort(),
    [...regionIds].sort(),
    "missing photo credits",
  );
  for (const x of photos) {
    fields(x, ["author", "title", "license", "changes"]);
    url(x.sourceUrl);
    url(x.licenseUrl);
  }
  console.log(
    `${name}: ${d.features.length} districts, ${rs.length} regions, ${p.length} places, ${s.length} sources`,
  );
}
export async function validateData(root = defaultRoot) {
  const { defaultCity } = await json(root, "index.json");
  const dirs = (await readdir(root, { withFileTypes: true })).filter((entry) =>
    entry.isDirectory(),
  );
  assert(
    dirs.some((x) => x.name === defaultCity),
    "default city not found",
  );
  for (const dir of dirs) await validate(root, dir.name);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await validateData();
