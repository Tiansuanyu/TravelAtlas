import type { Feature, FeatureCollection, MultiPolygon, Polygon, Geometry } from 'geojson';

export type Coordinates = [number, number]; // GeoJSON: longitude, latitude.
export type Unknown = 'unknown';
export interface City {
  id: string;
  name: string;
  nameEn: string;
  nameKo: string;
  country: string;
  countryCode: string;
  timezone: string;
  language: string;
  center: Coordinates;
  zoom: number;
  bounds: [Coordinates, Coordinates];
  tripStart: string;
  tripEnd: string;
  dataVersion: string;
  tileUrl: string;
  districtCredit: string;
  landmarks: { name: string; kind: string; coordinates: Coordinates }[];
  regionOrder: string[];
  regionStyles: Record<string, { icon: string; color: string }>;
  categories: Record<string, string>;
  currency?: { code: 'KRW'; fx?: { USD: number; CNY: number; asOf: string; sourceId: string } };
}
export interface Region {
  id: string;
  name: string;
  nameKo: string;
  nameEn: string;
  summary: string;
  tags: string[];
  guide: string;
  center: Coordinates;
  kind: 'travel';
}
export type RegionFeature = Feature<Polygon | MultiPolygon, Region>;
export interface TransitHint {
  station: string;
  stationKo: string;
  line: string;
  exit?: string;
  walkMinutes?: number;
}
export interface OpeningHours {
  note: string;
  closedDays?: string[];
  verifiedAt: string;
}
export interface AtlasPlace {
  id: string;
  cityId: string;
  regionId: string;
  name: string;
  nameKo: string;
  coordinates: Coordinates;
  addressKo: string;
  categories: string[];
  tags: string[];
  summary: string;
  experiences: string[];
  cautions: string[];
  sourceIds: string[];
  verifiedAt: string;
  verification: string;
  landmark: boolean;
  coordinateNote?: string;
  nameEn?: string;
  transit?: TransitHint[];
  hours?: OpeningHours | Unknown;
  priceKrw?: { min: number; max: number; per: 'person' | 'entry' | 'item' } | Unknown;
  payment?: { foreignCard: boolean | Unknown; cashOnly: boolean | Unknown; tmoney?: boolean | Unknown };
  reservation?: 'none' | 'recommended' | 'required' | Unknown;
  naverPlaceId?: string;
  kakaoPlaceId?: string;
  i18n?: { en?: { summary?: string; experiences?: string[]; cautions?: string[] } };
}
export interface AtlasEvent {
  id: string;
  cityId: string;
  placeId?: string;
  regionId?: string;
  name: string;
  nameKo: string;
  nameEn?: string;
  coordinates?: Coordinates;
  sessions: { start: string; end: string }[];
  exceptions?: { date: string; note: string }[];
  status: 'confirmed' | 'tentative' | 'cancelled';
  sourceIds: string[];
  verifiedAt: string;
  year: number;
}
export interface AtlasRoute {
  id: string;
  name: string;
  nameEn?: string;
  regionIds: string[];
  stops: { placeId: string; minutes?: number; note?: string }[];
  bestTime?: 'morning' | 'afternoon' | 'evening' | 'any';
}
export interface Source {
  id: string;
  title: string;
  url: string;
  platform: string;
  retrievedAt: string;
  supports: string[];
}
export interface Photo {
  regionId: string;
  author: string;
  title: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  changes: string;
}
export interface Catalog {
  root: string;
  city: City;
  regions: RegionFeature[];
  places: AtlasPlace[];
  sources: Source[];
  districts?: FeatureCollection<Polygon | MultiPolygon, { id: string; name: string; nameKo: string }>;
  context?: FeatureCollection<Geometry, { kind: string; name: string }>;
  photos: Photo[];
  events: AtlasEvent[];
  routes: AtlasRoute[];
}
export function readAsset(url: string, asText: true): Promise<string>;
export function readAsset<T>(url: string): Promise<T>;
export async function readAsset(url: string, asText = false): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  return asText ? await response.text() : await response.json();
}
async function readOptionalList<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error(`${url} (expected JSON array)`);
  return rows;
}

export async function loadCatalog(): Promise<Catalog> {
  const { defaultCity } = await readAsset<{ defaultCity: string }>('data/index.json');
  const root = `data/${encodeURIComponent(defaultCity)}/`;
  const [city, regions, places, sources, photos, events, routes] = await Promise.all([
    readAsset<City>(root + 'city.json'),
    readAsset<FeatureCollection<Polygon | MultiPolygon, Region>>(root + 'regions.geojson'),
    readAsset<AtlasPlace[]>(root + 'places.json'),
    readAsset<Source[]>(root + 'sources.json'),
    readAsset<Photo[]>(root + 'photos/credits.json'),
    readOptionalList<AtlasEvent>(root + 'events.json'),
    readOptionalList<AtlasRoute>(root + 'routes.json'),
  ]);
  const ordered = [...regions.features].sort(
    (a, b) => city.regionOrder.indexOf(a.properties.id) - city.regionOrder.indexOf(b.properties.id),
  );
  return { root, city, regions: ordered, places, sources, photos, events, routes };
}
async function readBackdrop<T extends { type: 'FeatureCollection'; features: unknown[] }>(
  url: string,
): Promise<T | null> {
  try {
    const value = await readAsset<T>(url);
    return value?.type === 'FeatureCollection' && Array.isArray(value.features) ? value : null;
  } catch {
    return null;
  }
}

export async function loadBackdrop(root: string): Promise<{
  districts: Catalog['districts'] | null;
  context: Catalog['context'] | null;
}> {
  const [districts, context] = await Promise.all([
    readBackdrop<NonNullable<Catalog['districts']>>(root + 'districts.geojson'),
    readBackdrop<NonNullable<Catalog['context']>>(root + 'context.geojson'),
  ]);
  return { districts, context };
}

export function categoryIcon(category: string): string {
  const icons: Record<string, string> = {
    history: 'building-columns',
    campus: 'graduation-cap',
    bookstore: 'book',
    cafe: 'sun',
    dessert: 'heart',
    design: 'palette',
    fashion: 'shopping-bag',
    museum: 'building-columns',
    photography: 'camera',
    outdoor: 'sun',
    shopping: 'shop',
    food: 'shop',
    indoor: 'home',
    market: 'shop',
  };
  return icons[category] ?? 'map-marker';
}
