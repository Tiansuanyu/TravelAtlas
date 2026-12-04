import { Component, ElementRef, computed, signal, viewChild } from '@angular/core';
import { ClipboardModule } from '@angular/cdk/clipboard';
import { bootstrapApplication } from '@angular/platform-browser';
import { MarkdownPipe } from '../app/shared/pipes/markdown.pipe';
import { AtlasMap, latLng } from './atlas-map';
import { AtlasPlace, Catalog, RegionFeature, categoryIcon, loadCatalog, readAsset } from './catalog';
import type { LatLngBounds } from 'leaflet';

@Component({
  selector: 'atlas-app',
  standalone: true,
  imports: [AtlasMap, MarkdownPipe, ClipboardModule],
  templateUrl: './atlas.html',
})
class AtlasApp {
  readonly data = signal<Catalog | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly view = signal<'map' | 'list'>('map');
  readonly tab = signal<'regions' | 'places'>('regions');
  readonly region = signal<RegionFeature | null>(null);
  readonly place = signal<AtlasPlace | null>(null);
  readonly query = signal('');
  readonly category = signal('');
  readonly filterOpen = signal(false);
  readonly copyFeedback = signal('');
  readonly bounds = signal<LatLngBounds | null>(null);
  readonly viewportOnly = signal(false);
  readonly sheet = signal<'peek' | 'half' | 'full'>('half');
  readonly guide = signal('');
  readonly guideOpen = signal(false);
  readonly map = viewChild(AtlasMap);
  readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');
  readonly icon = categoryIcon;
  readonly verification: Record<string, string> = {
    official_verified: '官方信息确认',
    cross_checked: '多源核对',
    community_reported: '社区经验',
    unverified: '待核实',
    conflicting: '来源有分歧',
    stale: '可能过期',
  };
  readonly basePlaces = computed(() => {
    const d = this.data();
    if (!d) return [];
    const q = this.query().trim().toLocaleLowerCase(),
      c = this.category();
    return d.places.filter(
      (p) =>
        (!c || p.categories.includes(c)) &&
        (!q ||
          [
            p.name,
            p.nameKo,
            p.addressKo,
            ...p.tags,
            ...p.categories.map((k) => d.city.categories[k]),
            d.regions.find((r) => r.properties.id === p.regionId)?.properties.name,
          ]
            .join(' ')
            .toLocaleLowerCase()
            .includes(q)),
    );
  });
  readonly visiblePlaces = computed(() => {
    const r = this.region(),
      b = this.bounds();
    return this.basePlaces().filter(
      (p) =>
        (!r || this.viewportOnly() || p.regionId === r.properties.id) &&
        (!this.viewportOnly() || !b || b.contains(latLng(p.coordinates))),
    );
  });
  readonly categories = computed(() => {
    const d = this.data();
    if (!d) return [];
    return Object.entries(d.city.categories)
      .filter(([id]) => d.places.some((p) => p.categories.includes(id)))
      .map(([id, label]) => ({ id, label }));
  });
  constructor() {
    void this.load();
  }
  async load() {
    this.busy.set(true);
    this.error.set('');
    try {
      this.data.set(await loadCatalog());
    } catch (e) {
      this.error.set(String(e));
    } finally {
      this.busy.set(false);
    }
  }
  count(id: string) {
    return this.data()?.places.filter((p) => p.regionId === id).length ?? 0;
  }
  regionName(id: string) {
    return this.data()?.regions.find((r) => r.properties.id === id)?.properties.name ?? '';
  }
  tripDate(value: string) {
    return value.replaceAll('-', '.');
  }
  changeView(view: 'map' | 'list') {
    this.view.set(view);
    this.viewportOnly.set(false);
    this.filterOpen.set(false);
    if (view === 'list') this.sheet.set('full');
    else {
      this.sheet.set('half');
      requestAnimationFrame(() => {
        const p = this.place(),
          r = this.region();
        if (p) this.map()?.focusPlace(p);
        else if (r) this.map()?.focusRegion(r);
        else this.map()?.home();
      });
    }
  }
  reset() {
    this.region.set(null);
    this.place.set(null);
    this.tab.set('regions');
    this.category.set('');
    this.query.set('');
    this.viewportOnly.set(false);
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.sheet.set('half');
    this.map()?.home();
    this.toTop();
  }
  changeTab(tab: 'regions' | 'places') {
    this.reset();
    this.tab.set(tab);
  }
  search(value: string) {
    this.query.set(value);
    this.tab.set('places');
    this.place.set(null);
    this.region.set(null);
    this.viewportOnly.set(false);
    this.sheet.set('half');
    this.toTop();
  }
  setCategory(value: string) {
    this.category.set(value);
    this.place.set(null);
    this.tab.set('places');
    this.filterOpen.set(false);
    this.sheet.set('half');
    this.toTop();
  }
  selectRegion(id: string) {
    const r = this.data()?.regions.find((f) => f.properties.id === id);
    if (!r) return;
    this.region.set(r);
    this.place.set(null);
    this.query.set('');
    this.category.set('');
    this.viewportOnly.set(false);
    this.tab.set('places');
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.sheet.set('half');
    this.map()?.focusRegion(r);
    this.toTop();
    void this.loadGuide(r);
  }
  async loadGuide(r: RegionFeature) {
    this.guide.set('正在读取…');
    const url = this.data()!.root + r.properties.guide;
    try {
      const value = await readAsset(url, true);
      if (this.region() === r) this.guide.set(value);
    } catch {
      if (this.region() === r) this.guide.set('区域攻略文件暂时无法读取，请重新选择区域重试。');
    }
  }
  selectPlace(p: AtlasPlace) {
    this.copyFeedback.set('');
    if (this.region() && this.region()!.properties.id !== p.regionId) this.selectRegion(p.regionId);
    this.place.set(p);
    this.sheet.set('half');
    this.filterOpen.set(false);
    this.map()?.focusPlace(p);
    this.toTop();
  }
  back() {
    if (this.place()) {
      this.place.set(null);
      this.tab.set('places');
      const r = this.region();
      if (r) this.map()?.focusRegion(r);
      else this.map()?.home();
      this.toTop();
    } else this.reset();
  }
  toTop() {
    this.scroll()?.nativeElement.scrollTo(0, 0);
  }
  cycleSheet() {
    this.sheet.update((s) => (s === 'half' ? 'full' : s === 'full' ? 'peek' : 'half'));
  }
  kakaoLink(p: AtlasPlace) {
    const [lng, lat] = p.coordinates;
    return `https://map.kakao.com/link/map/${encodeURIComponent(p.nameKo)},${lat},${lng}`;
  }
  mapLink(p: AtlasPlace) {
    return 'https://map.naver.com/p/search/' + encodeURIComponent(p.nameKo);
  }
}
bootstrapApplication(AtlasApp).catch((error) => console.error(error));
