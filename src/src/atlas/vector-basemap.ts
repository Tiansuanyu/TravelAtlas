import type { Map as GlMap, MapSourceDataEvent, StyleSpecification } from 'maplibre-gl';

export const MONOCLE_PALETTE = {
  land: '#f4f6f8',
  water: '#bfe0fa',
  park: '#d7ebd8',
  wood: '#dceddd',
  buildingFill: '#eaeef3',
  buildingOutline: '#dde3ec',
  highwayInner: '#f6e8c3',
  highwayCasing: '#e6d5aa',
  majorInner: '#ffffff',
  majorCasing: '#dce3ec',
  minorInner: '#ffffff',
  minorCasing: '#e4e9f0',
  rail: '#cfd8e3',
  waterLabel: '#4a7da8',
  placeLabel: '#5b677a',
  roadMajorLabel: '#566275',
  roadMinorLabel: '#768294',
  halo: 'rgba(255, 255, 255, 0.92)',
};

export const MONOCLE_DARK_PALETTE = {
  land: '#161b22',
  water: '#102942',
  park: '#182b24',
  wood: '#162620',
  buildingFill: '#1f2733',
  buildingOutline: '#293342',
  highwayInner: '#4e4129',
  highwayCasing: '#302718',
  majorInner: '#2b3544',
  majorCasing: '#1b222c',
  minorInner: '#222b37',
  minorCasing: '#181f29',
  rail: '#384457',
  waterLabel: '#60a5fa',
  placeLabel: '#cbd5e1',
  roadMajorLabel: '#cbd5e1',
  roadMinorLabel: '#94a3b8',
  halo: 'rgba(17, 21, 27, 0.92)',
};

interface TileJsonSpec {
  tiles: string[];
  minzoom?: number;
  maxzoom?: number;
  bounds?: [number, number, number, number];
}

export function createMonocleStyle(tileJson: TileJsonSpec, dark = false): StyleSpecification {
  const palette = dark ? MONOCLE_DARK_PALETTE : MONOCLE_PALETTE;
  const koOrLocal: unknown[] = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
  const zhOrKo: unknown[] = ['coalesce', ['get', 'name:zh'], ['get', 'name:ko'], ['get', 'name']];

  return {
    version: 8,
    name: dark ? 'TravelAtlas Monocle Dark' : 'TravelAtlas Monocle',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      openmaptiles: {
        type: 'vector',
        tiles: tileJson.tiles,
        minzoom: tileJson.minzoom ?? 0,
        maxzoom: tileJson.maxzoom ?? 14,
        ...(tileJson.bounds ? { bounds: tileJson.bounds } : {}),
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': palette.land },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        filter: ['match', ['geometry-type'], ['MultiPolygon', 'Polygon'], true, false],
        paint: { 'fill-color': palette.park },
      },
      {
        id: 'landcover_wood',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        minzoom: 10,
        filter: [
          'all',
          ['match', ['geometry-type'], ['MultiPolygon', 'Polygon'], true, false],
          ['match', ['get', 'class'], ['wood', 'grass'], true, false],
        ],
        paint: {
          'fill-color': palette.wood,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.4, 13, 0.85],
        },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: [
          'all',
          ['match', ['geometry-type'], ['MultiPolygon', 'Polygon'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        paint: { 'fill-color': palette.water, 'fill-antialias': true },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        paint: {
          'line-color': palette.water,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 15, 3.2],
        },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.2,
        paint: {
          'fill-color': palette.buildingFill,
          'fill-outline-color': palette.buildingOutline,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.2, 0, 14.5, 0.88],
          'fill-antialias': true,
        },
      },
      {
        id: 'railway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 11.5,
        filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: {
          'line-color': palette.rail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 2],
          'line-dasharray': [4, 4],
          'line-opacity': 0.72,
        },
      },
      {
        id: 'highway_minor_casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 13,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['match', ['get', 'class'], ['minor', 'service'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.minorCasing,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.2, 0.88],
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 2, 17, 10],
        },
      },
      {
        id: 'highway_minor_inner',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 13,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['match', ['get', 'class'], ['minor', 'service'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.minorInner,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.2, 0.96],
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 1.1, 17, 8],
        },
      },
      {
        id: 'highway_major_casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.majorCasing,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 11, 2.8, 16, 15],
        },
      },
      {
        id: 'highway_major_inner',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 10,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.majorInner,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 11, 1.8, 16, 12.6],
        },
      },
      {
        id: 'highway_motorway_casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['==', ['get', 'class'], 'motorway'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.highwayCasing,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 10, 3, 16, 17],
        },
      },
      {
        id: 'highway_motorway_inner',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['==', ['get', 'class'], 'motorway'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.highwayInner,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 10, 2, 16, 14.5],
        },
      },
      {
        id: 'water_name_line_label',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 11,
        filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 460,
          'text-field': zhOrKo as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11.5, 15, 13],
          'text-letter-spacing': 0.14,
        },
        paint: {
          'text-color': palette.waterLabel,
          'text-halo-color': palette.halo,
          'text-halo-width': 1.4,
        },
      },
      {
        id: 'place_neighborhood',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 12,
        maxzoom: 15.6,
        filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood'], true, false],
        layout: {
          'text-field': zhOrKo as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 14.5, 12.5],
          'text-letter-spacing': 0.06,
          'text-padding': 20,
          'text-max-width': 8,
        },
        paint: {
          'text-color': palette.placeLabel,
          'text-halo-color': palette.halo,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'highway_name_major',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 13,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false],
        ],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 380,
          'text-field': koOrLocal as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10.5, 16, 12],
          'text-rotation-alignment': 'map',
          'text-padding': 14,
        },
        paint: {
          'text-color': palette.roadMajorLabel,
          'text-halo-color': palette.halo,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'highway_name_minor',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 15.2,
        filter: [
          'all',
          ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
          ['==', ['get', 'class'], 'minor'],
        ],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 440,
          'text-field': koOrLocal as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15.2, 10, 17, 11.5],
          'text-rotation-alignment': 'map',
          'text-padding': 18,
        },
        paint: {
          'text-color': palette.roadMinorLabel,
          'text-halo-color': palette.halo,
          'text-halo-width': 1.5,
        },
      },
    ],
  };
}

export interface VectorBasemapCallbacks {
  onReady: (ready: boolean) => void;
  onError: (errored: boolean) => void;
}

type ThemePaintProp =
  | 'background-color'
  | 'fill-color'
  | 'fill-outline-color'
  | 'line-color'
  | 'text-color'
  | 'text-halo-color';

function applyPaletteToMap(glMap: GlMap, dark: boolean) {
  const p = dark ? MONOCLE_DARK_PALETTE : MONOCLE_PALETTE;
  const updates: [string, ThemePaintProp, string][] = [
    ['background', 'background-color', p.land],
    ['park', 'fill-color', p.park],
    ['landcover_wood', 'fill-color', p.wood],
    ['water', 'fill-color', p.water],
    ['waterway', 'line-color', p.water],
    ['building', 'fill-color', p.buildingFill],
    ['building', 'fill-outline-color', p.buildingOutline],
    ['railway', 'line-color', p.rail],
    ['highway_minor_casing', 'line-color', p.minorCasing],
    ['highway_minor_inner', 'line-color', p.minorInner],
    ['highway_major_casing', 'line-color', p.majorCasing],
    ['highway_major_inner', 'line-color', p.majorInner],
    ['highway_motorway_casing', 'line-color', p.highwayCasing],
    ['highway_motorway_inner', 'line-color', p.highwayInner],
    ['water_name_line_label', 'text-color', p.waterLabel],
    ['water_name_line_label', 'text-halo-color', p.halo],
    ['place_neighborhood', 'text-color', p.placeLabel],
    ['place_neighborhood', 'text-halo-color', p.halo],
    ['highway_name_major', 'text-color', p.roadMajorLabel],
    ['highway_name_major', 'text-halo-color', p.halo],
    ['highway_name_minor', 'text-color', p.roadMinorLabel],
    ['highway_name_minor', 'text-halo-color', p.halo],
  ];
  for (const [layer, prop, value] of updates) {
    if (glMap.getLayer(layer)) {
      glMap.setPaintProperty(layer, prop, value);
    }
  }
}

export class VectorBasemapController {
  private map: GlMap | null = null;
  private initPromise: Promise<void> | null = null;
  private destroyed = false;
  private hasLoadedTiles = false;
  private failed = false;
  private dark = false;
  private tileJson: TileJsonSpec | null = null;
  private pendingView: { lng: number; lat: number; zoom: number } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly sourceUrl: string,
    private readonly callbacks: VectorBasemapCallbacks,
  ) {}

  setTheme(dark: boolean) {
    if (this.dark === dark) return;
    this.dark = dark;
    if (!this.map) return;
    // Update paint properties in place for instant zero-flicker theme switches without reloading vector tiles.
    if (this.map.isStyleLoaded()) {
      applyPaletteToMap(this.map, dark);
    } else {
      this.map.once('styledata', () => {
        if (!this.destroyed && this.map) applyPaletteToMap(this.map, this.dark);
      });
    }
  }

  ensure(lng: number, lat: number, leafletZoom: number) {
    this.pendingView = { lng, lat, zoom: Math.max(0, leafletZoom - 1) };
    if (this.map) {
      this.sync(lng, lat, leafletZoom);
      if (this.failed && !this.hasLoadedTiles) this.callbacks.onError(true);
      return;
    }
    if (this.initPromise || this.destroyed) return;
    this.failed = false;

    this.initPromise = (async () => {
      try {
        // Fetch TileJSON on the main thread first so offline states and browser route blocks
        // degrade cleanly without spinning up WebGL or Web Workers.
        const response = await fetch(this.sourceUrl);
        if (!response.ok) throw new Error(`Vector TileJSON HTTP ${response.status}`);
        const tileJson = (await response.json()) as Partial<TileJsonSpec>;
        if (!Array.isArray(tileJson.tiles) || tileJson.tiles.length === 0) {
          throw new Error('Vector TileJSON missing tiles array');
        }
        if (this.destroyed) return;
        this.tileJson = tileJson as TileJsonSpec;

        const mod = await import('maplibre-gl');
        if (this.destroyed) return;
        mod.setWorkerUrl(new URL('maplibre-gl-worker.mjs', document.baseURI).href);
        const initial = this.pendingView ?? { lng, lat, zoom: Math.max(0, leafletZoom - 1) };
        const glMap = new mod.Map({
          container: this.container,
          style: createMonocleStyle(this.tileJson, this.dark),
          center: [initial.lng, initial.lat],
          zoom: initial.zoom,
          interactive: false,
          attributionControl: false,
          fadeDuration: 120,
          pixelRatio: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2),
          localIdeographFontFamily:
            "'PingFang SC', 'Apple SD Gothic Neo', 'Hiragino Sans GB', 'Noto Sans CJK SC', 'Noto Sans CJK KR', sans-serif",
        });

        glMap.on('error', () => {
          if (!this.hasLoadedTiles) {
            this.failed = true;
            this.callbacks.onReady(false);
            this.callbacks.onError(true);
          }
        });

        glMap.on('sourcedata', (ev: MapSourceDataEvent) => {
          if (ev.sourceId === 'openmaptiles' && ev.isSourceLoaded) {
            this.hasLoadedTiles = true;
            this.failed = false;
            this.callbacks.onError(false);
            this.callbacks.onReady(true);
          }
        });

        glMap.on('load', () => {
          if (this.destroyed) return;
          applyPaletteToMap(glMap, this.dark);
          if (this.pendingView) {
            glMap.jumpTo({
              center: [this.pendingView.lng, this.pendingView.lat],
              zoom: this.pendingView.zoom,
            });
          }
          glMap.resize();
        });

        this.map = glMap;
      } catch {
        this.initPromise = null;
        if (!this.destroyed) {
          this.failed = true;
          this.callbacks.onReady(false);
          this.callbacks.onError(true);
        }
      }
    })();
  }

  sync(lng: number, lat: number, leafletZoom: number) {
    const glZoom = Math.max(0, leafletZoom - 1);
    this.pendingView = { lng, lat, zoom: glZoom };
    if (!this.map) return;
    this.map.jumpTo({ center: [lng, lat], zoom: glZoom });
  }

  animateTo(lng: number, lat: number, leafletZoom: number) {
    const glZoom = Math.max(0, leafletZoom - 1);
    this.pendingView = { lng, lat, zoom: glZoom };
    if (!this.map) return;
    this.map.easeTo({ center: [lng, lat], zoom: glZoom, duration: 240, easing: (t) => 1 - Math.pow(1 - t, 3) });
  }

  resize() {
    this.map?.resize();
  }

  destroy() {
    this.destroyed = true;
    this.map?.remove();
    this.map = null;
  }
}
