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
  currency?: { code: 'KRW'; fx?: { CNY: number; USD?: number; asOf: string; sourceId: string } };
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
}

export function readAsset(url: string, asText: true): Promise<string>;
export function readAsset<T>(url: string): Promise<T>;
export async function readAsset(url: string, asText = false): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  return asText ? await response.text() : await response.json();
}

async function readOptionalList<T>(url: string): Promise<T[]> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error(`${url} (expected JSON array)`);
  return rows;
}

export async function loadCatalog(): Promise<Catalog> {
  const { defaultCity } = await readAsset<{ defaultCity: string }>('data/index.json');
  const root = `data/${encodeURIComponent(defaultCity)}/`;
  const [city, regions, places, sources, photos, events] = await Promise.all([
    readAsset<City>(root + 'city.json'),
    readAsset<FeatureCollection<Polygon | MultiPolygon, Region>>(root + 'regions.geojson'),
    readAsset<AtlasPlace[]>(root + 'places.json'),
    readAsset<Source[]>(root + 'sources.json'),
    readAsset<Photo[]>(root + 'photos/credits.json'),
    readOptionalList<AtlasEvent>(root + 'events.json'),
  ]);
  const ordered = [...regions.features].sort(
    (a, b) => city.regionOrder.indexOf(a.properties.id) - city.regionOrder.indexOf(b.properties.id),
  );
  return { root, city, regions: ordered, places, sources, photos, events };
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

const CATEGORY_PRIORITY = [
  'popup',
  'kpop',
  'museum',
  'exhibition',
  'fashion',
  'boutique',
  'cafe',
  'dessert',
  'food',
  'street-food',
  'beauty',
  'bookstore',
  'mall',
  'shopping',
  'market',
  'design',
  'history',
  'night',
  'campus',
  'entertainment',
  'photography',
  'outdoor',
  'district',
];

export function primaryCategory(categories: string[]): string {
  for (const key of CATEGORY_PRIORITY) {
    if (categories.includes(key)) return key;
  }
  return categories[0] ?? 'indoor';
}

export function isAccentCategory(category: string): boolean {
  return category === 'popup' || category === 'kpop';
}

// Low-saturation Morandi category palette; high-saturation vermilion reserved strictly for popups/events.
export function categoryColor(category: string): string {
  const colors: Record<string, string> = {
    popup: '#e11d48',
    kpop: '#e11d48',
    cafe: '#8c6d5c',
    dessert: '#b07b74',
    fashion: '#52627a',
    boutique: '#52627a',
    shopping: '#5d6e85',
    mall: '#5d6e85',
    market: '#9c785c',
    museum: '#5e7669',
    exhibition: '#5e7669',
    history: '#7c6f5c',
    bookstore: '#627368',
    food: '#b27358',
    'street-food': '#b27358',
    beauty: '#8a6d85',
    design: '#6b6d85',
    lifestyle: '#7d746d',
    outdoor: '#5b7d72',
    district: '#64748b',
    night: '#4c5f80',
    photography: '#687685',
    campus: '#55737f',
    entertainment: '#7a6585',
  };
  return colors[category] ?? '#64748b';
}

// Crisp 24x24 linear icon SVG inner markup (stroke-width 1.85, Apple/Monocle linear aesthetic).
export const CATEGORY_SVG_PATHS: Record<string, string[]> = {
  // Coffee cup with gentle steam
  cafe: [
    'M5 10h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5v-5Z',
    'M16 11h2a2.5 2.5 0 0 1 0 5h-2',
    'M8 6.5c0-1 .8-1.5.8-2.5',
    'M12 6.5c0-1 .8-1.5.8-2.5',
  ],
  // Croissant / pastry
  dessert: [
    'M4 15.5C4 11 7.6 8 12 8s8 3 8 7.5c0 1.4-1.1 2.5-2.5 2.5h-11C5.1 18 4 16.9 4 15.5Z',
    'M9 8.5 7.5 17.5',
    'M15 8.5 16.5 17.5',
    'M12 5v3',
  ],
  // Apparel hanger / fashion
  fashion: [
    'M12 6a1.75 1.75 0 1 0-1.75-1.75',
    'M12 6v2.2L4.2 14.4A1.5 1.5 0 0 0 5.1 17h13.8a1.5 1.5 0 0 0 .9-2.6L12 8.2Z',
  ],
  boutique: ['M6 8h12l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5L6 8Z', 'M9 8V6a3 3 0 0 1 6 0v2'],
  shopping: ['M6 8h12l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5L6 8Z', 'M9 8V6a3 3 0 0 1 6 0v2'],
  mall: ['M6 8h12l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5L6 8Z', 'M9 8V6a3 3 0 0 1 6 0v2'],
  market: [
    'M4 10h16l-1.2 9a1.5 1.5 0 0 1-1.5 1.3H6.7A1.5 1.5 0 0 1 5.2 19L4 10Z',
    'M3 10l2-5h14l2 5',
    'M9 10v3',
    'M15 10v3',
  ],
  // Classical museum facade
  museum: ['M3 10h18L12 4 3 10Z', 'M5 10v9', 'M9.5 10v9', 'M14.5 10v9', 'M19 10v9', 'M3 19h18'],
  // Framed exhibition artwork
  exhibition: ['M4 5h16v14H4V5Z', 'M7.5 15l3.2-3.8 2.8 3 2-2.2 2 3'],
  // Fork & knife (food)
  food: ['M7 4v6.5a2.5 2.5 0 0 0 5 0V4', 'M9.5 4v16', 'M17 4v16', 'M17 4c2 1.2 2.5 3.6 2.5 6.5H17'],
  'street-food': ['M7 4v6.5a2.5 2.5 0 0 0 5 0V4', 'M9.5 4v16', 'M17 4v16', 'M17 4c2 1.2 2.5 3.6 2.5 6.5H17'],
  // Perfume flacon (fragrance / beauty)
  beauty: [
    'M9.5 4h5v3h-5V4Z',
    'M10.5 7h3v2.5h-3V7Z',
    'M6.5 11.5A2 2 0 0 1 8.5 9.5h7a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-6.5Z',
  ],
  // Four-point sparkle star (popup / limited event)
  popup: ['M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z'],
  kpop: ['M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z'],
  // Open book
  bookstore: [
    'M12 6.5C10.2 5.2 7.5 4.8 4.5 5.3v12.8c3-.5 5.7-.1 7.5 1.2',
    'M12 6.5c1.8-1.3 4.5-1.7 7.5-1.2v12.8c-3-.5-5.7-.1-7.5 1.2',
    'M12 6.5v12.8',
  ],
  // Pine tree (park / outdoor)
  outdoor: ['M12 4 6.5 12h3.2L6 17.5h12L14.3 12h3.2L12 4Z', 'M12 17.5V21'],
  district: ['M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2V6Z', 'M9 4v14', 'M15 6v14'],
  // Historic gate / landmark
  history: ['M4 8h16', 'M6 5h12', 'M7 8v11', 'M17 8v11', 'M4 19h16'],
  // Crescent moon (night)
  night: ['M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9Z'],
  // Design compass / geometric
  design: ['M12 4 4 19h16L12 4Z', 'M12 10v5'],
  photography: [
    'M4 8.5A2 2 0 0 1 6 6.5h2l1.4-2h5.2l1.4 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z',
    'M12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  ],
  campus: ['M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z', 'M6.5 11.5v4.5c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4.5'],
  entertainment: [
    'M9 17.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    'M19 15.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    'M9 17.5V7l10-2v10.5',
  ],
};

const FALLBACK_SVG_PATHS = [
  'M12 20s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z',
  'M12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
];

export function categorySvgPaths(category: string): string[] {
  return CATEGORY_SVG_PATHS[category] ?? FALLBACK_SVG_PATHS;
}

export function createCategorySvg(category: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('cat-svg');
  for (const d of categorySvgPaths(category)) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export function categoryIcon(category: string): string {
  const icons: Record<string, string> = {
    history: 'building-columns',
    campus: 'graduation-cap',
    bookstore: 'book',
    cafe: 'bookmark',
    dessert: 'heart',
    design: 'palette',
    fashion: 'shopping-bag',
    museum: 'building-columns',
    photography: 'camera',
    outdoor: 'compass',
    shopping: 'shopping-bag',
    food: 'tag',
    indoor: 'home',
    market: 'shop',
    kpop: 'sparkles',
    popup: 'sparkles',
    exhibition: 'image',
    boutique: 'shopping-bag',
    beauty: 'star',
    night: 'moon',
    mall: 'building',
  };
  return icons[category] ?? 'map-marker';
}
