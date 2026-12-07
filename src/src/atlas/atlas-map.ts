import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import * as L from 'leaflet';
import { createClusterGroup, createMap, createPlaceMarker } from '../app/shared/map';
import {
  AtlasPlace,
  Catalog,
  Coordinates,
  RegionFeature,
  categoryColor,
  createCategorySvg,
  isAccentCategory,
  primaryCategory,
} from './catalog';
import { MONOCLE_DARK_PALETTE, MONOCLE_PALETTE, VectorBasemapController } from './vector-basemap';

export function latLng([longitude, latitude]: Coordinates): L.LatLngTuple {
  return [latitude, longitude];
}

export interface BackdropData {
  districts: Catalog['districts'] | null;
  context: Catalog['context'] | null;
}

function makeContextStyles(dark: boolean): Record<string, L.PathOptions> {
  const p = dark ? MONOCLE_DARK_PALETTE : MONOCLE_PALETTE;
  return {
    forest: { fillColor: p.wood },
    park: { fillColor: p.park },
    water: { fillColor: p.water },
    street: { color: p.minorInner, weight: 0.9, opacity: 0.78 },
    primary: { color: p.majorInner, weight: 2, opacity: 0.94 },
    highway: { color: p.highwayInner, weight: 2, opacity: 0.92 },
    rail: { color: p.rail, weight: 1, dashArray: '4 4', opacity: 0.65 },
  };
}

const lightDistrictTones = ['#f8f9fb', '#eef2f6', '#f4f6f2', '#f1f3f8'];
const darkDistrictTones = ['#181e27', '#141922', '#171f24', '#1a202b'];

// Concise overview pin labels & well-spaced anchors so pills never collide on desktop or phone.
const overviewPinConfig: Record<string, { label: string; coordinates?: Coordinates }> = {
  jongno: { label: '明洞·光化门', coordinates: [126.9775, 37.574] },
  seongsu: { label: '圣水洞', coordinates: [127.053, 37.5445] },
  hongdae: { label: '弘大·延南', coordinates: [126.92, 37.556] },
  hannam: { label: '汉南洞', coordinates: [126.999, 37.537] },
  gangnam: { label: '狎鸥亭·新沙', coordinates: [127.0355, 37.5225] },
  anam: { label: '高丽大·安岩', coordinates: [127.0315, 37.592] },
};

// Secondary lobe labels for MultiPolygon regions so every key hub on the overview map is clearly named.
const subRegionLabels: Record<string, { label: string; coordinates: Coordinates }[]> = {
  gangnam: [{ label: '汝矣岛', coordinates: [126.9305, 37.526] }],
  anam: [{ label: '东大门', coordinates: [127.0175, 37.566] }],
};

function textNode(text: string, className: string) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

function symbol(icon: string) {
  const element = document.createElement('i');
  element.className = 'pi pi-' + icon;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function supportsHover(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(hover: hover)').matches
    : false;
}

@Component({
  selector: 'atlas-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vector-stage" [class.visible]="vectorVisible()" #vectorHost aria-hidden="true"></div>
    <div id="map" #canvas [class.vector-active]="vectorVisible()" aria-label="交互式城市地图"></div>
    <div class="map-caption">
      {{ zoomTier() === 1 ? '城市全览' : zoomTier() === 2 ? '区域探索' : '街区探索' }}
    </div>
    <button
      type="button"
      class="layers map-tool"
      (click)="layersOpen.set(!layersOpen())"
      [attr.aria-expanded]="layersOpen()">
      <i aria-hidden="true" class="pi pi-clone"></i> 图层
    </button>
    @if (layersOpen()) {
      <section class="layer-menu">
        <strong>地图图层</strong>
        <label
          ><input type="checkbox" [checked]="districtsOn()" (change)="districtsOn.set(!districtsOn())" />
          行政区边界</label
        >
        <label><input type="checkbox" [checked]="regionsOn()" (change)="regionsOn.set(!regionsOn())" /> 旅游区域</label>
        <label
          ><input type="checkbox" [checked]="streetsOn()" (change)="streetsOn.set(!streetsOn())" />
          放大时显示在线街道</label
        >
        <small>{{ data().city.districtCredit }}</small>
      </section>
    }
    <div class="map-controls">
      <button class="map-tool" title="返回城市全览" aria-label="返回城市全览" (click)="reset.emit()">
        <i aria-hidden="true" class="pi pi-expand"></i>
      </button>
      <div class="zoom-buttons">
        <button aria-label="放大地图" [disabled]="zoomValue() >= 18" (click)="zoom(1)">
          <i aria-hidden="true" class="pi pi-plus"></i></button
        ><button aria-label="缩小地图" [disabled]="zoomValue() <= minZoomValue()" (click)="zoom(-1)">
          <i aria-hidden="true" class="pi pi-minus"></i>
        </button>
      </div>
    </div>
    @if (tileError()) {
      <button class="tile-error" (click)="list.emit()">街道底图暂不可用 · 查看攻略列表</button>
    }
    @if (zoomTier() === 1) {
      <div class="map-key">
        <span class="district-key"></span>行政区 <span class="boundary-key"></span>核心商圈
        <span class="poi-key"></span>攻略地点
      </div>
    }
  `,
})
export class AtlasMap implements AfterViewInit {
  readonly data = input.required<Catalog>();
  readonly places = input.required<AtlasPlace[]>();
  readonly backdrop = input<BackdropData | null>(null);
  readonly regionId = input<string | null>(null);
  readonly placeId = input<string | null>(null);
  readonly filtering = input(false);
  readonly active = input(true);
  readonly dark = input(false);

  readonly regionPick = output<string>();
  readonly placePick = output<AtlasPlace>();
  readonly reset = output<void>();
  readonly list = output<void>();
  readonly viewport = output<L.LatLngBounds>();
  readonly tierChange = output<1 | 2 | 3>();

  readonly layersOpen = signal(false);
  readonly districtsOn = signal(true);
  readonly regionsOn = signal(true);
  readonly streetsOn = signal(true);
  readonly tileError = signal(false);
  readonly vectorReady = signal(false);
  readonly zoomValue = signal(12);
  readonly minZoomValue = signal(11);
  readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  readonly vectorHost = viewChild.required<ElementRef<HTMLDivElement>>('vectorHost');

  private readonly ready = signal(false);
  private map?: L.Map;
  private backdropLayer = L.layerGroup();
  private districtsLayer = L.layerGroup();
  private regionsLayer = L.layerGroup();
  private labelsLayer = L.layerGroup();
  private stationsLayer = L.layerGroup();
  private markers = createClusterGroup(15);
  private vectorBasemap?: VectorBasemapController;
  private lastTier: 1 | 2 | 3 | null = null;
  private lastRegionState: { data: Catalog; show: boolean; regionId: string | null } | null = null;
  private lastMarkerState: {
    places: AtlasPlace[];
    show: boolean;
    placeId: string | null;
    small: boolean;
  } | null = null;
  private readonly destroy = inject(DestroyRef);
  private readonly zone = inject(NgZone);

  vectorVisible(): boolean {
    return this.active() && this.streetsOn() && this.zoomTier() >= 2 && this.vectorReady();
  }

  zoomTier(): 1 | 2 | 3 {
    const z = this.zoomValue();
    const overview = Math.max(12, this.minZoomValue());
    return z <= overview ? 1 : z < 15 ? 2 : 3;
  }

  constructor() {
    effect(() => {
      if (!this.ready()) return;
      const isDark = this.dark();
      this.zone.runOutsideAngular(() => this.vectorBasemap?.setTheme(isDark));
      this.renderBackdrop(this.data(), this.backdrop(), isDark);
    });
    effect(() => {
      if (!this.ready()) return;
      this.redraw(
        this.data(),
        this.places(),
        this.regionId(),
        this.placeId(),
        this.zoomTier(),
        this.filtering(),
        this.regionsOn(),
        this.districtsOn(),
        this.streetsOn(),
        this.vectorVisible(),
      );
    });
  }

  private cityBounds(): L.LatLngBounds {
    const { bounds } = this.data().city;
    return L.latLngBounds(latLng(bounds[0]), latLng(bounds[1]));
  }

  private panBounds(): L.LatLngBounds {
    const [[w, s], [e, n]] = this.data().city.bounds;
    // Give extra southern pan room so mobile full-bleed maps can center Seoul cleanly above the bottom sheet.
    return L.latLngBounds([s - 0.16, w - 0.05], [n + 0.06, e + 0.05]);
  }

  private computeHomeView(map: L.Map): { center: L.LatLngExpression; zoom: number } {
    const d = this.data();
    const cityBounds = this.cityBounds();
    const regionBounds = L.latLngBounds(d.regions.map((f) => latLng(f.properties.center)));
    const desktop = typeof window !== 'undefined' && window.innerWidth > 760;
    // Guarantee the viewport stays completely inside Seoul bounds so no blank borders ever appear.
    const coverZoom = desktop ? Math.max(11, map.getBoundsZoom(cityBounds, true)) : 11;
    const pad = desktop ? L.point(440, 80) : L.point(44, 60);
    const fitRegionsZoom = Math.min(d.city.zoom, map.getBoundsZoom(regionBounds, false, pad));
    const zoom = Math.min(18, Math.max(coverZoom, fitRegionsZoom));
    const center = zoom < d.city.zoom ? regionBounds.getCenter() : latLng(d.city.center);
    return { center, zoom };
  }

  private syncMinZoom(map: L.Map): { center: L.LatLngExpression; zoom: number } {
    const view = this.computeHomeView(map);
    this.minZoomValue.set(view.zoom);
    map.setMinZoom(view.zoom);
    if (map.getZoom() < view.zoom) map.setZoom(view.zoom, { animate: false });
    return view;
  }

  ngAfterViewInit() {
    const { city } = this.data();
    this.zone.runOutsideAngular(() => {
      const map = (this.map = createMap([], null, undefined, {
        center: latLng(city.center),
        zoom: city.zoom,
        readOnly: true,
      }));
      map.options.maxZoom = 18;
      map.options.maxBoundsViscosity = 1.0;
      map.options.bounceAtZoomLimits = false;
      map.setMaxBounds(this.panBounds());
      map.setMinZoom(11);
      map.attributionControl.setPrefix(false);
      map.attributionControl.addAttribution(
        '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
      );
      const credit = document.createElement('a');
      credit.textContent = city.districtCredit;
      credit.href = 'MAP-DATA.md';
      credit.target = '_blank';
      credit.rel = 'noopener';
      map.attributionControl.addAttribution(credit.outerHTML);
      L.control.scale({ imperial: false, position: 'bottomleft', maxWidth: 90 }).addTo(map);
      map.createPane('atlasDistricts').style.zIndex = '170';
      map.createPane('atlasBackdrop').style.zIndex = '180';

      this.backdropLayer.addTo(map);
      this.regionsLayer.addTo(map);
      (this.markers.options as L.MarkerClusterGroupOptions).zoomToBoundsOnClick = false;
      this.markers.on('clusterclick', (ev: L.LeafletEvent) => {
        const cluster = (ev as unknown as { layer?: { zoomToBounds: (opts: L.FitBoundsOptions) => void } }).layer;
        if (!cluster) return;
        const desktop = typeof window !== 'undefined' && window.innerWidth > 760;
        const mobileBottom = typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.5) : 380;
        cluster.zoomToBounds({
          paddingTopLeft: desktop ? [430, 84] : [36, 72],
          paddingBottomRight: desktop ? [40, 40] : [36, mobileBottom],
          maxZoom: 16,
          animate: false,
        });
      });
      this.markers.addTo(map);

      this.vectorBasemap = new VectorBasemapController(this.vectorHost().nativeElement, city.tileUrl, {
        onReady: (ok) => this.zone.run(() => this.vectorReady.set(ok)),
        onError: (err) => this.zone.run(() => this.tileError.set(err)),
      });
      this.vectorBasemap.setTheme(this.dark());

      const canvasEl = this.canvas().nativeElement;
      const syncVector = () => {
        if (!this.vectorBasemap) return;
        const c = map.getCenter();
        const z = map.getZoom();
        this.vectorBasemap.sync(c.lng, c.lat, z);
        canvasEl.classList.toggle('pinching-out', this.lastTier !== null && this.lastTier >= 2 && z <= 12.6);
      };

      const move = () => {
        syncVector();
        canvasEl.classList.remove('pinching-out');
        const zoom = map.getZoom();
        const bounds = map.getBounds();
        this.zone.run(() => {
          this.zoomValue.set(zoom);
          const tier = this.zoomTier();
          if (tier !== this.lastTier) {
            this.lastTier = tier;
            this.tierChange.emit(tier);
          }
          this.viewport.emit(bounds);
        });
      };
      map.on('zoomanim', (ev: L.ZoomAnimEvent) => {
        this.vectorBasemap?.animateTo(ev.center.lng, ev.center.lat, ev.zoom);
      });
      map.on('move zoom viewreset', syncVector);
      map.on('zoomend moveend', move);
      this.home();
      const observer = new ResizeObserver(() => {
        const el = this.canvas().nativeElement;
        if (el.clientWidth && el.clientHeight) {
          map.invalidateSize({ pan: false });
          this.vectorBasemap?.resize();
          this.syncMinZoom(map);
          move();
        }
      });
      observer.observe(this.canvas().nativeElement);
      this.destroy.onDestroy(() => {
        observer.disconnect();
        this.vectorBasemap?.destroy();
        map.remove();
      });
      move();
      this.zone.run(() => this.ready.set(true));
    });
  }

  private renderBackdrop(data: Catalog, loaded: BackdropData | null, dark: boolean) {
    this.backdropLayer.clearLayers();
    this.stationsLayer.clearLayers();
    this.districtsLayer.clearLayers();
    this.labelsLayer.clearLayers();

    const canHover = supportsHover();
    const contextStyles = makeContextStyles(dark);
    const districtTones = dark ? darkDistrictTones : lightDistrictTones;
    const context = loaded?.context ?? data.context ?? null;
    if (context) {
      const shapes: Feature<Geometry, { kind: string; name: string }>[] = [];
      for (const feature of context.features) {
        const { kind, name } = feature.properties;
        if (feature.geometry.type === 'Point' && kind === 'station') {
          const point = L.circleMarker(L.latLng(feature.geometry.coordinates[1], feature.geometry.coordinates[0]), {
            radius: 3,
            color: dark ? '#94a3b8' : '#64748b',
            fillColor: dark ? '#161b22' : '#ffffff',
            fillOpacity: 1,
            weight: 1.5,
          });
          if (canHover) point.bindTooltip(textNode(name, 'station-name'));
          else point.bindPopup(textNode(name, 'station-name'), { closeButton: false, offset: [0, -4] });
          this.stationsLayer.addLayer(point);
        } else {
          shapes.push(feature);
        }
      }
      if (shapes.length > 0) {
        L.geoJSON(shapes, {
          interactive: false,
          pane: 'atlasBackdrop',
          style: (feature) => {
            const kind = (feature?.properties as { kind?: string } | undefined)?.kind ?? '';
            const area = kind === 'water' || kind === 'park' || kind === 'forest';
            return { stroke: !area, fill: area, fillOpacity: 1, ...(contextStyles[kind] ?? {}) };
          },
        }).addTo(this.backdropLayer);
      }
    }

    const districts = loaded?.districts ?? data.districts ?? null;
    if (districts) {
      districts.features.forEach((f, idx) => {
        const layer = L.geoJSON(f, {
          interactive: false,
          pane: 'atlasDistricts',
          style: {
            fill: true,
            fillColor: districtTones[idx % districtTones.length],
            fillOpacity: 0.85,
            color: dark ? '#2a3444' : '#cad3df',
            weight: 1.15,
            opacity: 0.95,
          },
        }).addTo(this.districtsLayer);
        const label = L.marker(layer.getBounds().getCenter(), {
          interactive: false,
          keyboard: false,
          zIndexOffset: -150,
          icon: L.divIcon({
            className: 'district-label',
            html: textNode(f.properties.name, 'district-text'),
            iconSize: [64, 18],
            iconAnchor: [32, 9],
          }),
        });
        this.labelsLayer.addLayer(label);
      });
    }

    for (const label of data.city.landmarks) {
      const icon = L.divIcon({
        className: 'geography-label ' + label.kind,
        html: textNode(label.name, 'geography-text'),
        iconSize: [110, 22],
        iconAnchor: [55, 11],
      });
      L.marker(latLng(label.coordinates), { icon, interactive: false, keyboard: false, zIndexOffset: -200 }).addTo(
        this.labelsLayer,
      );
    }
  }

  private toggle(layer: L.Layer, enabled: boolean) {
    if (!this.map) return;
    if (enabled && !this.map.hasLayer(layer)) layer.addTo(this.map);
    if (!enabled && this.map.hasLayer(layer)) this.map.removeLayer(layer);
  }

  private redraw(
    data: Catalog,
    places: AtlasPlace[],
    regionId: string | null,
    placeId: string | null,
    tier: 1 | 2 | 3,
    filtering: boolean,
    showRegions: boolean,
    showDistricts: boolean,
    streets: boolean,
    vectorOn: boolean,
  ) {
    const online = this.active() && tier >= 2 && streets;
    if (online && this.map) {
      const c = this.map.getCenter();
      const z = this.map.getZoom();
      this.zone.runOutsideAngular(() => this.vectorBasemap?.ensure(c.lng, c.lat, z));
    }
    if (!online) this.tileError.set(false);
    // Detach the hidden SVG backdrop while WebGL vector streets are visible so Leaflet
    // does not transform hundreds of invisible SVG paths on every pan/pinch frame.
    this.toggle(this.backdropLayer, !vectorOn);
    this.toggle(this.districtsLayer, showDistricts && tier <= 2);
    this.toggle(this.labelsLayer, showDistricts && tier === 1);
    this.toggle(this.stationsLayer, tier >= 2);

    const canHover = supportsHover();
    const showOverviewRegions = showRegions && tier === 1 && !placeId && !filtering;
    const prevReg = this.lastRegionState;
    if (!prevReg || prevReg.data !== data || prevReg.show !== showOverviewRegions || prevReg.regionId !== regionId) {
      this.lastRegionState = { data, show: showOverviewRegions, regionId };
      this.regionsLayer.clearLayers();
      if (showOverviewRegions) {
        const regionCounts = new Map<string, number>();
        for (const p of data.places) {
          regionCounts.set(p.regionId, (regionCounts.get(p.regionId) ?? 0) + 1);
        }
        for (const f of data.regions) {
          const r = f.properties;
          const style = data.city.regionStyles[r.id] ?? { icon: 'map-marker', color: '#0071e3' };
          const selected = r.id === regionId;
          const dimmed = regionId !== null && !selected;
          const pinCfg = overviewPinConfig[r.id];
          const pinLabel = pinCfg?.label ?? r.name;
          const pinCoords = pinCfg?.coordinates ?? r.center;

          // Soft feathered radial glow instead of hard hand-drawn polygon outlines.
          const glowEl = document.createElement('div');
          glowEl.className = 'region-glow' + (selected ? ' active' : '') + (dimmed ? ' dimmed' : '');
          glowEl.style.setProperty('--region', style.color);
          L.marker(latLng(pinCoords), {
            interactive: false,
            keyboard: false,
            zIndexOffset: -50,
            icon: L.divIcon({ className: 'region-glow-anchor', html: glowEl, iconSize: [1, 1], iconAnchor: [0, 0] }),
          }).addTo(this.regionsLayer);

          const pin = document.createElement('div');
          pin.className = 'region-pin' + (selected ? ' active' : '') + (dimmed ? ' dimmed' : '');
          pin.style.setProperty('--region', style.color);
          const badge = document.createElement('b');
          badge.append(symbol(style.icon));
          const count = textNode(String(regionCounts.get(r.id) ?? 0), 'pin-count');
          pin.append(badge, textNode(pinLabel, 'pin-title'), count);
          const marker = L.marker(latLng(pinCoords), {
            title: r.name,
            alt: r.name,
            zIndexOffset: selected ? 950 : 900,
            icon: L.divIcon({ className: 'region-anchor', html: pin, iconSize: [1, 1], iconAnchor: [0, 0] }),
          });
          marker.on('click', () => this.zone.run(() => this.regionPick.emit(r.id))).addTo(this.regionsLayer);

          for (const sub of subRegionLabels[r.id] ?? []) {
            const subGlow = document.createElement('div');
            subGlow.className = 'region-glow small' + (selected ? ' active' : '') + (dimmed ? ' dimmed' : '');
            subGlow.style.setProperty('--region', style.color);
            L.marker(latLng(sub.coordinates), {
              interactive: false,
              keyboard: false,
              zIndexOffset: -60,
              icon: L.divIcon({
                className: 'region-glow-anchor',
                html: subGlow,
                iconSize: [1, 1],
                iconAnchor: [0, 0],
              }),
            }).addTo(this.regionsLayer);

            const subPin = document.createElement('div');
            subPin.className = 'sub-region-pin' + (dimmed ? ' dimmed' : '');
            subPin.style.setProperty('--region', style.color);
            const dot = document.createElement('i');
            dot.className = 'sub-dot';
            subPin.append(dot, textNode(sub.label, 'sub-title'));
            const subMarker = L.marker(latLng(sub.coordinates), {
              title: `${r.name} · ${sub.label}`,
              alt: sub.label,
              zIndexOffset: 840,
              icon: L.divIcon({ className: 'region-anchor', html: subPin, iconSize: [1, 1], iconAnchor: [0, 0] }),
            });
            subMarker.on('click', () => this.zone.run(() => this.regionPick.emit(r.id))).addTo(this.regionsLayer);
          }
        }
      }
    }

    // Keep the city overview crisp and editorial: show individual POI dots/clusters once a filter,
    // place, or deeper zoom level is active. Skip redundant marker rebuilds when inputs match.
    const showPlacePins = tier >= 2 || filtering || placeId !== null;
    const smallDots = tier === 1 && !filtering;
    const prev = this.lastMarkerState;
    if (
      prev &&
      prev.show === showPlacePins &&
      prev.places === places &&
      prev.placeId === placeId &&
      prev.small === smallDots
    ) {
      return;
    }
    this.lastMarkerState = { places, show: showPlacePins, placeId, small: smallDots };
    this.markers.clearLayers();
    if (!showPlacePins) return;
    this.markers.addLayers(
      places.map((p) => {
        const cat = primaryCategory(p.categories);
        const pinColor = categoryColor(cat);
        const accent = isAccentCategory(cat);
        const badge = document.createElement('span');
        badge.className =
          'place-pin' +
          (smallDots ? ' small' : '') +
          (accent ? ' accent-pin' : '') +
          (placeId === p.id ? ' chosen' : '');
        badge.style.setProperty('--pin', pinColor);
        badge.append(createCategorySvg(cat));
        const marker = createPlaceMarker(
          latLng(p.coordinates),
          p.name,
          L.divIcon({ html: badge, className: 'place-anchor', iconSize: [30, 30], iconAnchor: [15, 15] }),
        );
        marker.setZIndexOffset(placeId === p.id ? 800 : accent ? 300 : 0);
        if (canHover) marker.bindTooltip(textNode(p.name, 'place-name'), { direction: 'top', offset: [0, -14] });
        marker.on('click', () => this.zone.run(() => this.placePick.emit(p)));
        return marker;
      }),
    );
  }

  zoom(step: number) {
    if (!this.map) return;
    const next = Math.max(this.minZoomValue(), Math.min(18, this.map.getZoom() + step));
    this.map.setZoom(next);
  }

  home() {
    const map = this.map;
    if (!map || !this.active()) return;
    const view = this.syncMinZoom(map);
    const desktop = typeof window !== 'undefined' && window.innerWidth > 760;
    const resetView = { animate: false, reset: true } as L.ZoomPanOptions;
    if (!desktop) {
      // Shift Seoul center south on mobile so all 6 region pins sit cleanly above the 42dvh sheet.
      const c = L.latLng(view.center);
      const target: L.LatLngTuple = [c.lat - 0.055, c.lng];
      map.setView(target, view.zoom, resetView);
      // Cancel any pan-inside-maxBounds animation re-triggered by stopping an in-flight pinch pan.
      map.stop();
      map.setView(target, view.zoom, resetView);
      return;
    }
    map.setView(view.center, view.zoom, resetView);
    map.stop();
    map.setView(view.center, view.zoom, resetView);
    map.panBy([-185, 0], { animate: false });
  }

  focusRegion(f: RegionFeature) {
    if (!this.active() || !this.map) return;
    const bounds = L.geoJSON(f).getBounds();
    const desktop = typeof window !== 'undefined' && window.innerWidth > 760;
    const mobileBottom = typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.45) : 340;
    this.map.fitBounds(bounds, {
      paddingTopLeft: desktop ? [430, 84] : [24, 56],
      paddingBottomRight: desktop ? [26, 26] : [24, mobileBottom],
      maxZoom: 15,
      animate: false,
    });
    // Wide multi-lobe regions (e.g. Gangnam + Yeouido) can fit at overview zoom on narrow phones;
    // ensure entering a region always transitions cleanly into region/street exploration (zoom >= 13).
    if (this.map.getZoom() < 13) {
      const center = latLng(f.properties.center);
      this.map.setView(center, 13, { animate: false });
      if (desktop) {
        this.map.panBy([-185, 0], { animate: false });
      } else {
        this.map.panBy([0, Math.round(window.innerHeight * 0.16)], { animate: false });
      }
    }
  }

  focusPlace(p: AtlasPlace) {
    if (!this.active() || !this.map) return;
    const target = latLng(p.coordinates);
    this.map.setView(target, 16, { animate: false });
    if (typeof window !== 'undefined') {
      if (window.innerWidth > 760) {
        this.map.panBy([-190, 0], { animate: false });
      } else {
        this.map.panBy([0, Math.round(window.innerHeight * 0.25)], { animate: false });
      }
    }
  }
}
