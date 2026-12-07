import type { AtlasPlace, Catalog, Coordinates } from '../catalog';
import type { PrivateIndex } from './private-store';

export interface FilterState {
  query: string;
  category: string;
  regionId: string | null;
  viewportOnly: boolean;
  bounds: [[number, number], [number, number]] | null;
  privateFilter?: 'all' | 'want' | 'visited' | 'starred';
  openNow?: boolean;
}

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');

export function matchesQuery(p: AtlasPlace, c: Catalog, q: string): boolean {
  const query = normalize(q);
  if (!query) return true;

  const region = c.regions.find((feature) => feature.properties.id === p.regionId)?.properties;
  return normalize(
    [
      p.name,
      p.nameKo,
      p.nameEn,
      p.addressKo,
      region?.name,
      region?.nameKo,
      region?.nameEn,
      ...p.tags,
      ...p.categories.map((key) => c.city.categories[key]),
    ].join(' '),
  ).includes(query);
}

const radians = (n: number) => (n * Math.PI) / 180;

function nearby([lng, lat]: Coordinates, [centerLng, centerLat]: Coordinates): boolean {
  const sinLat = Math.sin(radians(lat - centerLat) / 2);
  const sinLng = Math.sin(radians(lng - centerLng) / 2);
  const haversine = sinLat ** 2 + Math.cos(radians(lat)) * Math.cos(radians(centerLat)) * sinLng ** 2;
  const distanceKm = 2 * 6371 * Math.asin(Math.sqrt(haversine));
  return distanceKm <= 1.5;
}

function inBounds(
  [lng, lat]: Coordinates,
  [[south, west], [north, east]]: NonNullable<FilterState['bounds']>,
): boolean {
  return lat >= south && lat <= north && (west <= east ? lng >= west && lng <= east : lng >= west || lng <= east);
}

function localTime(timezone: string) {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = format.formatToParts(new Date());
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const day = get('weekday').toLowerCase();
  return {
    day,
    previousDay: days[(days.indexOf(day) + 6) % 7],
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

function mayBeOpen(hours: AtlasPlace['hours'], time: ReturnType<typeof localTime>): boolean {
  if (!hours || hours === 'unknown') return true;
  const closedToday = hours.closedDays?.includes(time.day) ?? false;
  // Only interpret a single, unqualified daily range. Other notes require human reading.
  const range = /^(\d\d):([0-5]\d)\s*[-–—]\s*(\d\d):([0-5]\d)$/.exec(hours.note.trim());
  if (!range) return !closedToday;
  const [, startHour, startMinute, endHour, endMinute] = range.map(Number);
  if (startHour >= 24 || endHour > 24 || (endHour === 24 && endMinute !== 0)) return !closedToday;
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  if (end === start) return !closedToday;
  if (end > start) return !closedToday && time.minutes >= start && time.minutes < end;
  if (time.minutes < end) return !closedToday && !hours.closedDays?.includes(time.previousDay);
  return !closedToday && time.minutes >= start;
}

function matchingPlaces(c: Catalog, s: FilterState, priv?: PrivateIndex): AtlasPlace[] {
  const time = s.openNow ? localTime(c.city.timezone) : null;
  return c.places.filter((place) => {
    if (s.category && !place.categories.includes(s.category)) return false;
    if (!matchesQuery(place, c, s.query)) return false;
    if (s.viewportOnly && s.bounds && !inBounds(place.coordinates, s.bounds)) return false;
    if (time && !mayBeOpen(place.hours, time)) return false;
    const filter = s.privateFilter;
    return !filter || filter === 'all' || Boolean(priv?.get(place.id)?.[filter]);
  });
}

function regionFilter(c: Catalog, s: FilterState): (place: AtlasPlace) => boolean {
  if (!s.regionId || s.viewportOnly) return () => true;
  const center = c.regions.find((feature) => feature.properties.id === s.regionId)?.properties.center;
  return (p) => p.regionId === s.regionId || (center !== undefined && nearby(p.coordinates, center));
}

export function selectListPlaces(c: Catalog, s: FilterState, priv?: PrivateIndex): AtlasPlace[] {
  return matchingPlaces(c, s, priv).filter(regionFilter(c, s));
}

export function selectMapPlaces(
  c: Catalog,
  s: FilterState,
  zoomTier: 1 | 2 | 3,
  placeId: string | null,
  priv?: PrivateIndex,
): AtlasPlace[] {
  const inRegion = regionFilter(c, s);
  return matchingPlaces(c, s, priv).filter(
    (p) =>
      inRegion(p) ||
      p.id === placeId ||
      p.landmark ||
      (zoomTier === 2 && (p.categories.includes('museum') || p.categories.includes('shopping'))),
  );
}
