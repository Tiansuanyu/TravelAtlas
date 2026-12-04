import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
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
import { AtlasPlace, Catalog, Coordinates, RegionFeature, categoryIcon } from './catalog';
import { Lang, placeTitle, t } from './i18n';

export function latLng([longitude, latitude]: Coordinates): L.LatLngTuple {
  return [latitude, longitude];
}

export interface BackdropData {
  districts: Catalog['districts'] | null;
  context: Catalog['context'] | null;
}

const contextStyles: Record<string, L.PathOptions> = {
  forest: { fillColor: '#ccd9c1' },
  park: { fillColor: '#bdd3b3' },
  water: { fillColor: '#abd2d9' },
  street: { color: '#fffdf6', weight: 1.4 },
  primary: { color: '#fffdf6', weight: 2.8 },
  highway: { color: '#dec99e', weight: 2.5 },
  rail: { color: '#9cafa0', weight: 1, dashArray: '4 5' },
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
  template: `
    <div id="map" #canvas aria-label="交互式城市地图"></div>
    <div class="map-caption">
      <span class="live-dot"></span
      >{{ zoomTier() === 1 ? tr('mapCaption1') : zoomTier() === 2 ? tr('mapCaption2') : tr('mapCaption3') }}
    </div>
    <button
      type="button"
      class="layers map-tool"
      (click)="layersOpen.set(!layersOpen())"
      [attr.aria-expanded]="layersOpen()">
      <i aria-hidden="true" class="pi pi-clone"></i> {{ tr('layersBtn') }}
    </button>
    @if (layersOpen()) {
      <section class="layer-menu">
        <strong>{{ tr('layersTitle') }}</strong>
        <label
          ><input type="checkbox" [checked]="districtsOn()" (change)="districtsOn.set(!districtsOn())" />
          {{ tr('layerDistricts') }}</label
        >
        <label
          ><input type="checkbox" [checked]="regionsOn()" (change)="regionsOn.set(!regionsOn())" />
          {{ tr('layerRegions') }}</label
        >
        <label
          ><input type="checkbox" [checked]="streetsOn()" (change)="streetsOn.set(!streetsOn())" />
          {{ tr('layerStreets') }}</label
        >
        <small>{{ data().city.districtCredit }}</small>
      </section>
    }
    <div class="map-controls">
      <button
        class="map-tool"
        [title]="tr('resetMapAria')"
        [attr.aria-label]="tr('resetMapAria')"
        (click)="reset.emit()">
        <i aria-hidden="true" class="pi pi-expand"></i>
      </button>
      <div class="zoom-buttons">
        <button [attr.aria-label]="tr('zoomInAria')" (click)="zoom(1)">
          <i aria-hidden="true" class="pi pi-plus"></i></button
        ><button [attr.aria-label]="tr('zoomOutAria')" (click)="zoom(-1)">
          <i aria-hidden="true" class="pi pi-minus"></i>
        </button>
      </div>
    </div>
    @if (tileError()) {
      <button class="tile-error" (click)="list.emit()">{{ tr('tileErrorBtn') }}</button>
    }
    <div class="map-key">
      <span class="boundary-key"></span>{{ tr('keyRegion') }} <span class="poi-key"></span>{{ tr('keyPlace') }}
    </div>
  `,
})
export class AtlasMap implements AfterViewInit {
  readonly data = input.required<Catalog>();
  readonly places = input.required<AtlasPlace[]>();
  readonly backdrop = input<BackdropData | null>(null);
  readonly routeStops = input<AtlasPlace[]>([]);
  readonly lang = input<Lang>('zh');
  readonly regionId = input<string | null>(null);
  readonly placeId = input<string | null>(null);
  readonly filtering = input(false);
  readonly active = input(true);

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
  readonly zoomValue = signal(12);
  readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');

  private readonly ready = signal(false);
  private map?: L.Map;
  private backdropLayer = L.layerGroup();
  private districtsLayer = L.layerGroup();
  private regionsLayer = L.layerGroup();
  private labelsLayer = L.layerGroup();
  private stationsLayer = L.layerGroup();
  private routeLayer = L.layerGroup();
  private markers = createClusterGroup(16);
  private tiles?: L.TileLayer;
  private failedTiles = 0;
  private lastTier: 1 | 2 | 3 | null = null;
  private readonly destroy = inject(DestroyRef);

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  zoomTier(): 1 | 2 | 3 {
    const z = this.zoomValue();
    return z < 13 ? 1 : z < 15 ? 2 : 3;
  }

  constructor() {
    effect(() => {
      if (!this.ready()) return;
      this.renderBackdrop(this.data(), this.backdrop());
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
        this.lang(),
        this.routeStops(),
      );
    });
  }

  ngAfterViewInit() {
    const { city } = this.data();
    const map = (this.map = createMap([], null, undefined, {
      center: latLng(city.center),
      zoom: city.zoom,
      readOnly: true,
    }));
    map.options.minZoom = 10;
    map.options.maxZoom = 18;
    map.setMaxBounds(L.latLngBounds(latLng(city.bounds[0]), latLng(city.bounds[1])).pad(0.6));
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
    map.createPane('atlasBackdrop').style.zIndex = '180';

    this.backdropLayer.addTo(map);
    this.regionsLayer.addTo(map);
    this.routeLayer.addTo(map);
    this.markers.addTo(map);

    this.tiles = L.tileLayer(city.tileUrl, { maxZoom: 19, updateWhenIdle: true, keepBuffer: 0 })
      .on('loading', () => (this.failedTiles = 0))
      .on('tileerror', () => {
        this.failedTiles++;
        this.tileError.set(true);
      })
      .on('load', () => {
        if (!this.failedTiles) this.tileError.set(false);
      });

    const move = () => {
      this.zoomValue.set(map.getZoom());
      const tier = this.zoomTier();
      if (tier !== this.lastTier) {
        this.lastTier = tier;
        this.tierChange.emit(tier);
      }
      this.viewport.emit(map.getBounds());
    };
    map.on('zoomend moveend', move);
    this.home();
    const observer = new ResizeObserver(() => {
      if (this.canvas().nativeElement.clientWidth) {
        map.invalidateSize({ pan: false });
        move();
      }
    });
    observer.observe(this.canvas().nativeElement);
    this.destroy.onDestroy(() => {
      observer.disconnect();
      map.remove();
    });
    move();
    this.ready.set(true);
  }

  private renderBackdrop(data: Catalog, loaded: BackdropData | null) {
    this.backdropLayer.clearLayers();
    this.stationsLayer.clearLayers();
    this.districtsLayer.clearLayers();
    this.labelsLayer.clearLayers();

    const canHover = supportsHover();
    const context = loaded?.context ?? data.context ?? null;
    if (context) {
      const shapes: Feature<Geometry, { kind: string; name: string }>[] = [];
      for (const feature of context.features) {
        const { kind, name } = feature.properties;
        if (feature.geometry.type === 'Point' && kind === 'station') {
          const point = L.circleMarker(L.latLng(feature.geometry.coordinates[1], feature.geometry.coordinates[0]), {
            radius: 3,
            color: '#526569',
            fillColor: '#fff',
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
      for (const f of districts.features) {
        const layer = L.geoJSON(f, {
          interactive: false,
          style: { fill: false, color: '#98a799', weight: 1, dashArray: '3 5', opacity: 0.72 },
        }).addTo(this.districtsLayer);
        const label = L.marker(layer.getBounds().getCenter(), {
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'district-label',
            html: textNode(f.properties.name, 'district-text'),
            iconSize: [70, 20],
            iconAnchor: [35, 10],
          }),
        });
        this.labelsLayer.addLayer(label);
      }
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
    lang: Lang,
    stops: AtlasPlace[],
  ) {
    const online = this.active() && tier >= 2 && streets;
    if (this.tiles) this.toggle(this.tiles, online);
    if (!online) this.tileError.set(false);
    this.toggle(this.districtsLayer, showDistricts && tier <= 2);
    this.toggle(this.labelsLayer, showDistricts && tier === 1);
    this.toggle(this.stationsLayer, tier >= 2);

    this.regionsLayer.clearLayers();
    if (showRegions)
      for (const f of data.regions) {
        const r = f.properties;
        const style = data.city.regionStyles[r.id] ?? { icon: 'map-marker', color: '#1c4037' };
        const selected = r.id === regionId;
        const shape = L.geoJSON(f, {
          style: {
            color: style.color,
            weight: selected ? 3 : 2,
            fillColor: style.color,
            fillOpacity: selected ? 0.19 : 0.12,
            dashArray: selected ? undefined : '5 4',
          },
        });
        shape.on('click', () => this.regionPick.emit(r.id));
        shape.addTo(this.regionsLayer);
        if (tier > 1) continue;
        const pin = document.createElement('div');
        pin.className = 'region-pin';
        pin.style.setProperty('--region', style.color);
        const badge = document.createElement('b');
        badge.append(symbol(style.icon));
        const labelText = lang === 'en' ? r.nameEn : r.name;
        pin.append(badge, textNode(labelText, 'pin-title'));
        const marker = L.marker(latLng(r.center), {
          title: labelText,
          alt: labelText,
          zIndexOffset: 900,
          icon: L.divIcon({ className: 'region-anchor', html: pin, iconSize: [1, 1], iconAnchor: [0, 0] }),
        });
        marker.on('click', () => this.regionPick.emit(r.id)).addTo(this.regionsLayer);
      }

    this.routeLayer.clearLayers();
    if (stops.length >= 2) {
      const coords = stops.map((s) => latLng(s.coordinates));
      L.polyline(coords, {
        color: '#a65432',
        weight: 3.5,
        opacity: 0.85,
        dashArray: '8 6',
      }).addTo(this.routeLayer);
    }

    const canHover = supportsHover();
    this.markers.clearLayers();
    this.markers.addLayers(
      places.map((p) => {
        const regionColor = data.city.regionStyles[p.regionId]?.color ?? '#1c4037';
        const badge = document.createElement('span');
        badge.className =
          'place-pin' + (tier === 1 && !filtering ? ' small' : '') + (placeId === p.id ? ' chosen' : '');
        badge.style.setProperty('--region', regionColor);
        badge.append(symbol(categoryIcon(p.categories[0])));
        const title = placeTitle(p, lang);
        const marker = createPlaceMarker(
          latLng(p.coordinates),
          title,
          L.divIcon({ html: badge, className: 'place-anchor', iconSize: [28, 28], iconAnchor: [14, 14] }),
        );
        if (canHover) marker.bindTooltip(textNode(title, 'place-name'), { direction: 'top', offset: [0, -12] });
        marker.on('click', () => this.placePick.emit(p));
        return marker;
      }),
    );
  }

  zoom(step: number) {
    this.map?.setZoom(this.map.getZoom() + step);
  }

  home() {
    const map = this.map;
    if (!map || !this.active()) return;
    const d = this.data();
    const bounds = L.latLngBounds(d.regions.map((f) => latLng(f.properties.center)));
    const z = Math.min(d.city.zoom, map.getBoundsZoom(bounds, false, L.point(80, 65)));
    map.setView(z < d.city.zoom ? bounds.getCenter() : latLng(d.city.center), z, { animate: false });
  }

  focusRegion(f: RegionFeature) {
    if (!this.active()) return;
    const bounds = L.geoJSON(f).getBounds();
    this.map?.fitBounds(bounds, { padding: [26, 26], maxZoom: 15, animate: false });
  }

  focusPlace(p: AtlasPlace) {
    if (!this.active()) return;
    this.map?.setView(latLng(p.coordinates), 16, { animate: false });
  }

  focusRoute(stops: AtlasPlace[]) {
    if (!this.active() || stops.length === 0) return;
    const bounds = L.latLngBounds(stops.map((s) => latLng(s.coordinates)));
    this.map?.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
  }
}
