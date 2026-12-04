import { Feature, FeatureCollection, MultiPolygon, Polygon, Geometry } from 'geojson';

export type Coordinates = [number, number]; // GeoJSON: longitude, latitude.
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
  districts: FeatureCollection<Polygon | MultiPolygon, { id: string; name: string; nameKo: string }>;
  context: FeatureCollection<Geometry, { kind: string; name: string }>;
  photos: Photo[];
}
export function readAsset(url: string, asText: true): Promise<string>;
export function readAsset<T>(url: string): Promise<T>;
export async function readAsset(url: string, asText = false): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (HTTP ${response.status})`);
  return asText ? await response.text() : await response.json();
}
export async function loadCatalog(): Promise<Catalog> {
  const { defaultCity } = await readAsset<{ defaultCity: string }>('data/index.json');
  const root = `data/${encodeURIComponent(defaultCity)}/`;
  const [city, regions, places, sources, districts, context, photos] = await Promise.all([
    readAsset<City>(root + 'city.json'),
    readAsset<FeatureCollection<Polygon | MultiPolygon, Region>>(root + 'regions.geojson'),
    readAsset<AtlasPlace[]>(root + 'places.json'),
    readAsset<Source[]>(root + 'sources.json'),
    readAsset<Catalog['districts']>(root + 'districts.geojson'),
    readAsset<Catalog['context']>(root + 'context.geojson'),
    readAsset<Photo[]>(root + 'photos/credits.json'),
  ]);
  const ordered = [...regions.features].sort(
    (a, b) => city.regionOrder.indexOf(a.properties.id) - city.regionOrder.indexOf(b.properties.id),
  );
  return { root, city, regions: ordered, places, sources, districts, context, photos };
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
