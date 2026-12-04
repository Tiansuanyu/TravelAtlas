// Validate the exact catalog that the production builder copies into the site.
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import { checkPublicFiles } from "./check-dist.mjs";

const defaultRoot = fileURLToPath(new URL("../data/", import.meta.url));
const json = async (dir, name) =>
  JSON.parse(await readFile(path.join(dir, name), "utf8"));
async function optionalJson(dir, name) {
  try {
    return await json(dir, name);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}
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
  const keys = rows.map((r) => r?.id);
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
function object(value, label) {
  assert(
    value && typeof value === "object" && !Array.isArray(value),
    `invalid ${label}`,
  );
}

function option(value, choices, label) {
  assert(choices.includes(value), `invalid ${label}`);
}

function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function optionalText(row, key) {
  if (row[key] !== undefined) fields(row, [key]);
}

function validatePlaceDetails(place) {
  optionalText(place, "nameEn");
  if (place.transit !== undefined) {
    assert(Array.isArray(place.transit), "invalid transit");
    for (const hint of place.transit) {
      object(hint, "transit");
      fields(hint, ["station", "stationKo", "line"]);
      optionalText(hint, "exit");
      if (hint.walkMinutes !== undefined)
        assert(positiveInteger(hint.walkMinutes), "invalid walkMinutes");
    }
  }
  if (place.hours !== undefined && place.hours !== "unknown") {
    object(place.hours, "hours");
    fields(place.hours, ["note"]);
    date(place.hours.verifiedAt);
    if (place.hours.closedDays !== undefined) {
      const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun", "holiday"];
      assert(
        Array.isArray(place.hours.closedDays) &&
          place.hours.closedDays.every((day) => days.includes(day)),
        "invalid closedDays",
      );
    }
  }
  if (place.priceKrw !== undefined && place.priceKrw !== "unknown") {
    object(place.priceKrw, "priceKrw");
    const { min, max, per } = place.priceKrw;
    assert(
      [min, max].every(Number.isSafeInteger) && min >= 0 && max >= min,
      "invalid priceKrw range",
    );
    option(per, ["person", "entry", "item"], "priceKrw unit");
  }
  if (place.payment !== undefined) {
    object(place.payment, "payment");
    const values = [true, false, "unknown"];
    option(place.payment.foreignCard, values, "payment.foreignCard");
    option(place.payment.cashOnly, values, "payment.cashOnly");
    if (place.payment.tmoney !== undefined)
      option(place.payment.tmoney, values, "payment.tmoney");
    assert(
      place.payment.cashOnly !== true ||
        (place.payment.foreignCard !== true && place.payment.tmoney !== true),
      "conflicting payment methods",
    );
  }
  if (place.reservation !== undefined)
    option(
      place.reservation,
      ["none", "recommended", "required", "unknown"],
      "reservation",
    );
  for (const key of ["naverPlaceId", "kakaoPlaceId"]) {
    if (place[key] !== undefined)
      assert(
        typeof place[key] === "string" && /^\d+$/.test(place[key]),
        `invalid ${key}`,
      );
  }
  if (place.i18n !== undefined) {
    object(place.i18n, "i18n");
    if (place.i18n.en !== undefined) {
      object(place.i18n.en, "i18n.en");
      optionalText(place.i18n.en, "summary");
      for (const key of ["experiences", "cautions"]) {
        const values = place.i18n.en[key];
        if (values !== undefined)
          assert(
            Array.isArray(values) && values.every(text),
            `invalid i18n.en.${key}`,
          );
      }
    }
  }
}

function validateCurrency(currency, sourceIds) {
  object(currency, "currency");
  assert.equal(currency.code, "KRW", "invalid currency code");
  if (currency.fx === undefined) return;
  object(currency.fx, "currency.fx");
  const { USD, CNY, asOf, sourceId } = currency.fx;
  assert(
    [USD, CNY].every((rate) => Number.isFinite(rate) && rate > 0),
    "invalid currency rate",
  );
  date(asOf);
  assert(sourceIds.has(sourceId), "unknown currency source");
}

function sessionTimestamp(value) {
  assert(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?\+09:00$/.test(
        value,
      ),
    "session must use an ISO 8601 timestamp with +09:00",
  );
  date(value.slice(0, 10));
  return Date.parse(value);
}

function validateEvents(events, city, places, regionIds, sourceIds) {
  ids(events, "event");
  for (const event of events) {
    fields(event, ["name", "nameKo"]);
    optionalText(event, "nameEn");
    assert.equal(event.cityId, city.id, "unknown event city");
    if (event.placeId !== undefined)
      assert(places.has(event.placeId), "unknown event place");
    if (event.regionId !== undefined)
      assert(regionIds.has(event.regionId), "unknown event region");
    if (event.placeId !== undefined && event.regionId !== undefined)
      assert.equal(
        places.get(event.placeId).regionId,
        event.regionId,
        "event place and region disagree",
      );
    if (event.coordinates !== undefined)
      position(event.coordinates, city.bounds);
    option(
      event.status,
      ["confirmed", "tentative", "cancelled"],
      "event status",
    );
    date(event.verifiedAt);
    strings(event.sourceIds, "event sources");
    assert(
      event.sourceIds.every((key) => sourceIds.has(key)),
      "unknown event source",
    );
    assert(
      Number.isInteger(event.year) && event.year >= 1000 && event.year <= 9999,
      "invalid event year",
    );
    assert(Array.isArray(event.sessions), "invalid event sessions");
    assert(
      event.status !== "confirmed" || event.sessions.length > 0,
      "confirmed event requires sessions",
    );
    let first = Infinity;
    for (const session of event.sessions) {
      object(session, "event session");
      const start = sessionTimestamp(session.start),
        end = sessionTimestamp(session.end);
      assert(start < end, "event session ends before or at start");
      first = Math.min(first, start);
    }
    if (Number.isFinite(first))
      assert.equal(
        new Date(first + 9 * 3600_000).getUTCFullYear(),
        event.year,
        "event year must match first session in Seoul",
      );
    if (event.exceptions !== undefined) {
      assert(Array.isArray(event.exceptions), "invalid event exceptions");
      const dates = new Set();
      for (const exception of event.exceptions) {
        object(exception, "event exception");
        date(exception.date);
        fields(exception, ["note"]);
        assert(!dates.has(exception.date), "duplicate event exception date");
        dates.add(exception.date);
      }
    }
  }
}

function validateRoutes(routes, places, regionIds) {
  ids(routes, "route");
  for (const route of routes) {
    fields(route, ["name"]);
    optionalText(route, "nameEn");
    if (route.bestTime !== undefined)
      option(
        route.bestTime,
        ["morning", "afternoon", "evening", "any"],
        "route bestTime",
      );
    strings(route.regionIds, "route regions");
    assert(
      route.regionIds.every((key) => regionIds.has(key)),
      "unknown route region",
    );
    assert(
      Array.isArray(route.stops) &&
        route.stops.length >= 3 &&
        route.stops.length <= 5,
      "route must have 3–5 stops",
    );
    const stopRegions = new Set();
    for (const stop of route.stops) {
      object(stop, "route stop");
      assert(places.has(stop.placeId), "unknown route stop");
      stopRegions.add(places.get(stop.placeId).regionId);
      if (stop.minutes !== undefined)
        assert(positiveInteger(stop.minutes), "invalid route stop minutes");
      optionalText(stop, "note");
    }
    assert.deepEqual(
      [...route.regionIds].sort(),
      [...stopRegions].sort(),
      "route regionIds must enumerate all stop regions once",
    );
  }
}

async function validate(root, name) {
  const dir = path.join(root, name);
  const [c, r, p, s, d, ctx, photos, events, routes] = await Promise.all([
    ...[
      "city.json",
      "regions.geojson",
      "places.json",
      "sources.json",
      "districts.geojson",
      "context.geojson",
      "photos/credits.json",
    ].map((f) => json(dir, f)),
    optionalJson(dir, "events.json"),
    optionalJson(dir, "routes.json"),
  ]);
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
  if (c.currency !== undefined) validateCurrency(c.currency, sourceIds);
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
      `missing or invalid regionStyles for ${item.id}`,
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
    assert(
      Object.hasOwn(c.regionStyles, x.regionId),
      `missing regionStyles for ${x.id}`,
    );
    validatePlaceDetails(x);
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
  const places = new Map(p.map((place) => [place.id, place]));
  validateEvents(events, c, places, regionIds, sourceIds);
  validateRoutes(routes, places, regionIds);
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
    `${name}: ${d.features.length} districts, ${rs.length} regions, ${p.length} places, ${s.length} sources, ${events.length} events, ${routes.length} routes`,
  );
}
export async function validateData(root = defaultRoot) {
  await checkPublicFiles(root);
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
