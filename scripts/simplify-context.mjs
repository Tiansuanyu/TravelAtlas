// Usage: node scripts/simplify-context.mjs [input.geojson] [output.geojson] [toleranceMeters]
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const context = fileURLToPath(
  new URL("../data/seoul/context.geojson", import.meta.url),
);
const [input = context, output = input, tolerance = "185"] =
  process.argv.slice(2);
const toleranceMeters = Number(tolerance);
if (!Number.isFinite(toleranceMeters) || toleranceMeters <= 0) {
  throw new Error("Tolerance must be a positive number of meters");
}

const round = (point) => point.map((value) => Number(value.toFixed(5)));
const metersPerLatitudeDegree = 111_320;
const metersPerLongitudeDegree =
  metersPerLatitudeDegree * Math.cos((37.55 * Math.PI) / 180);

function segmentDistanceSquared(point, start, end) {
  const dx = (end[0] - start[0]) * metersPerLongitudeDegree;
  const dy = (end[1] - start[1]) * metersPerLatitudeDegree;
  const x = (point[0] - start[0]) * metersPerLongitudeDegree;
  const y = (point[1] - start[1]) * metersPerLatitudeDegree;
  const projection =
    dx || dy
      ? Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
      : 0;
  return (x - projection * dx) ** 2 + (y - projection * dy) ** 2;
}

function simplifyLine(points, meters) {
  const squaredTolerance = meters ** 2;
  const last = points.length - 1;
  const keep = new Set([0, last]);
  const pending = [[0, last]];
  while (pending.length) {
    const [start, end] = pending.pop();
    let greatest = squaredTolerance;
    let split = start;
    for (let i = start + 1; i < end; i++) {
      const distance = segmentDistanceSquared(
        points[i],
        points[start],
        points[end],
      );
      if (distance > greatest) {
        greatest = distance;
        split = i;
      }
    }
    if (split !== start) {
      keep.add(split);
      pending.push([start, split], [split, end]);
    }
  }
  const result = points.filter((_, i) => keep.has(i)).map(round);
  return result.length === 2 && String(result[0]) === String(result[1])
    ? points.map(round)
    : result;
}

function signedArea(points) {
  const [x, y] = points[0];
  let area = 0;
  for (let i = 1; i < points.length; i++) {
    const [prevX, prevY] = points[i - 1];
    const [nextX, nextY] = points[i];
    area += (prevX - x) * (nextY - y) - (nextX - x) * (prevY - y);
  }
  return area / 2;
}

function segmentsCross(a, b, c, d) {
  if (
    Math.max(a[0], b[0]) < Math.min(c[0], d[0]) ||
    Math.max(c[0], d[0]) < Math.min(a[0], b[0]) ||
    Math.max(a[1], b[1]) < Math.min(c[1], d[1]) ||
    Math.max(c[1], d[1]) < Math.min(a[1], b[1])
  )
    return false;
  const side = ([x, y], [u, v], [p, q]) =>
    (u - x) * (q - y) - (v - y) * (p - x);
  return (
    side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0
  );
}

function simpleRing(points) {
  const edges = points.length - 1;
  for (let i = 0; i < edges; i++) {
    for (let j = i + 2; j < edges; j++) {
      if (i === 0 && j === edges - 1) continue;
      if (segmentsCross(points[i], points[i + 1], points[j], points[j + 1]))
        return false;
    }
  }
  return true;
}

function simplifyRing(points, meters, overlaps = () => false) {
  // Split the closed ring across two distinct anchors before simplifying.
  let anchor = 1;
  let greatest = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = segmentDistanceSquared(points[i], points[0], points[0]);
    if (distance > greatest) {
      greatest = distance;
      anchor = i;
    }
  }
  const area = signedArea(points);
  for (let distance = meters; distance >= 2; distance /= 2) {
    const result = [
      ...simplifyLine(points.slice(0, anchor + 1), distance).slice(0, -1),
      ...simplifyLine(points.slice(anchor), distance),
    ];
    const ratio = signedArea(result) / area;
    if (
      result.length >= 4 &&
      ratio >= 0.65 &&
      ratio <= 1.35 &&
      simpleRing(result) &&
      !overlaps(result)
    )
      return result;
  }
  const rounded = points.map(round);
  if (
    new Set(rounded.map(String)).size < 3 ||
    Math.sign(signedArea(rounded)) !== Math.sign(signedArea(points))
  ) {
    throw new Error("Five-decimal rounding would collapse a polygon ring");
  }
  return rounded;
}

function bounds(points) {
  return points.reduce(
    ([west, south, east, north], [lng, lat]) => [
      Math.min(west, lng),
      Math.min(south, lat),
      Math.max(east, lng),
      Math.max(north, lat),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}

const regionFile = new URL("../data/seoul/regions.geojson", import.meta.url);
const regions = JSON.parse(await readFile(regionFile, "utf8"));
const neighborhood = 0.008;
const focus = regions.features.map(({ geometry }) => {
  const polygon =
    geometry.type === "MultiPolygon"
      ? geometry.coordinates.flat(2)
      : geometry.coordinates.flat();
  const [west, south, east, north] = bounds(polygon);
  return [
    west - neighborhood,
    south - neighborhood,
    east + neighborhood,
    north + neighborhood,
  ];
});

function boundsOverlap([west, south, east, north], [w, s, e, n]) {
  return west <= e && east >= w && south <= n && north >= s;
}

function nearGuideRegion(line) {
  const extent = bounds(line);
  return focus.some((region) => boundsOverlap(extent, region));
}

function inside([lng, lat], ring) {
  let contained = false;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1];
    const [u, v] = ring[i];
    if (y > lat !== v > lat && lng < x + ((u - x) * (lat - y)) / (v - y))
      contained = !contained;
  }
  return contained;
}

function polygonsTouch(ring, polygon) {
  for (const boundary of polygon) {
    for (let i = 1; i < ring.length; i++) {
      for (let j = 1; j < boundary.length; j++) {
        if (segmentsCross(ring[i - 1], ring[i], boundary[j - 1], boundary[j]))
          return true;
      }
    }
  }
  return (
    inside(polygon[0][0], ring) ||
    (inside(ring[0], polygon[0]) &&
      !polygon.slice(1).some((hole) => inside(ring[0], hole)))
  );
}

function simplifyPolygons(polygons, meters) {
  const entries = polygons.map((polygon) => ({
    polygon: polygon.map((ring) => ring.map(round)),
    extent: bounds(polygon[0]),
  }));
  for (const entry of entries) {
    if (entry.polygon.length !== 1) continue;
    const neighbors = entries.filter(
      (other) => other !== entry && boundsOverlap(entry.extent, other.extent),
    );
    const updated = simplifyRing(entry.polygon[0], meters, (ring) =>
      neighbors.some(({ polygon }) => polygonsTouch(ring, polygon)),
    );
    entry.polygon = [updated];
  }
  return entries.map(({ polygon }) => polygon);
}

const simplifyGeometry = {
  Point: round,
  LineString: simplifyLine,
  MultiLineString: (lines, meters) =>
    lines.map((line) => simplifyLine(line, meters)),
  Polygon: (rings, meters) =>
    rings.length === 1
      ? [simplifyRing(rings[0], meters)]
      : rings.map((ring) => ring.map(round)),
  MultiPolygon: simplifyPolygons,
};
const original = await readFile(input, "utf8");
const doc = JSON.parse(original);
for (const { geometry, properties } of doc.features) {
  const simplify = simplifyGeometry[geometry.type];
  if (!simplify) throw new Error(`Unsupported geometry: ${geometry.type}`);
  const minorStreet =
    properties.kind === "street" && geometry.type === "MultiLineString";
  const coordinates = minorStreet
    ? geometry.coordinates.filter(nearGuideRegion)
    : geometry.coordinates;
  // Keep more detail on urban parks, water, and the local streets explored by the guides.
  const meters = minorStreet
    ? 15
    : ["water", "park"].includes(properties.kind)
      ? toleranceMeters / 4
      : toleranceMeters;
  geometry.coordinates = simplify(coordinates, meters);
}
const result = JSON.stringify(doc) + "\n";
await writeFile(output, result);
console.log(
  `Context: ${Buffer.byteLength(original)} → ${Buffer.byteLength(result)} bytes at ${toleranceMeters} m`,
);
