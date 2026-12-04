import { Clipboard, ClipboardModule } from '@angular/cdk/clipboard';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import type { LatLngBounds } from 'leaflet';
import { MarkdownPipe } from '../app/shared/pipes/markdown.pipe';
import { AtlasMap, BackdropData } from './atlas-map';
import {
  AtlasPlace,
  AtlasRoute,
  Catalog,
  RegionFeature,
  categoryIcon,
  loadBackdrop,
  loadCatalog,
  readAsset,
} from './catalog';
import { DriverCard } from './components/driver-card';
import { EventList } from './components/event-list';
import { PlaceDetail } from './components/place-detail';
import { PrivatePanel } from './components/private-panel';
import { Lang, categoryLabel, placeTitle, t } from './i18n';
import { FilterState, selectListPlaces, selectMapPlaces } from './logic/filter';
import { PrivateIndex, PrivateRecord, createPrivateStore } from './logic/private-store';
import { UrlState, parseHash, shareUrl, toHash } from './logic/url-state';

@Component({
  selector: 'atlas-app',
  standalone: true,
  imports: [AtlasMap, MarkdownPipe, ClipboardModule, PlaceDetail, DriverCard, PrivatePanel, EventList],
  templateUrl: './atlas.html',
})
class AtlasApp {
  private readonly clipboard = inject(Clipboard);
  private readonly destroy = inject(DestroyRef);
  readonly store = createPrivateStore();

  readonly data = signal<Catalog | null>(null);
  readonly backdrop = signal<BackdropData | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly lang = signal<Lang>('zh');
  readonly view = signal<'map' | 'list'>('map');
  readonly tab = signal<'regions' | 'places' | 'plan'>('regions');
  readonly region = signal<RegionFeature | null>(null);
  readonly place = signal<AtlasPlace | null>(null);
  readonly activeRoute = signal<AtlasRoute | null>(null);
  readonly query = signal('');
  readonly category = signal('');
  readonly privateFilter = signal<'all' | 'want' | 'visited' | 'starred'>('all');
  readonly openNow = signal(false);
  readonly filterOpen = signal(false);
  readonly shareFeedback = signal('');
  readonly saveStatus = signal('');
  readonly bounds = signal<LatLngBounds | null>(null);
  readonly zoomTier = signal<1 | 2 | 3>(1);
  readonly viewportOnly = signal(false);
  readonly sheet = signal<'peek' | 'half' | 'full'>('half');
  readonly guide = signal('');
  readonly guideOpen = signal(false);
  readonly privateRecords = signal<PrivateIndex>(new Map());

  readonly map = viewChild(AtlasMap);
  readonly driverCard = viewChild(DriverCard);
  readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');
  readonly icon = categoryIcon;

  private readonly guideCache = new Map<string, string>();
  private composing = false;
  private hashInitialized = false;

  readonly filterState = computed<FilterState>(() => {
    const vp = this.viewportOnly();
    const b = vp ? this.bounds() : null;
    return {
      query: this.query(),
      category: this.category(),
      regionId: this.region()?.properties.id ?? null,
      viewportOnly: vp,
      bounds: b
        ? [
            [b.getSouth(), b.getWest()],
            [b.getNorth(), b.getEast()],
          ]
        : null,
      privateFilter: this.privateFilter(),
      openNow: this.openNow(),
    };
  });

  readonly visiblePlaces = computed(() => {
    const d = this.data();
    if (!d) return [];
    return selectListPlaces(d, this.filterState(), this.privateRecords());
  });

  readonly mapPlaces = computed(() => {
    const d = this.data();
    if (!d) return [];
    return selectMapPlaces(d, this.filterState(), this.zoomTier(), this.place()?.id ?? null, this.privateRecords());
  });

  readonly activeRouteStops = computed(() => {
    const d = this.data();
    const r = this.activeRoute();
    if (!d || !r) return [];
    return r.stops.map((s) => d.places.find((p) => p.id === s.placeId)).filter((p): p is AtlasPlace => p !== undefined);
  });

  readonly regionCounts = computed(() => {
    const counts = new Map<string, number>();
    const d = this.data();
    if (!d) return counts;
    for (const p of d.places) counts.set(p.regionId, (counts.get(p.regionId) ?? 0) + 1);
    return counts;
  });

  readonly categories = computed(() => {
    const d = this.data();
    const l = this.lang();
    if (!d) return [];
    return Object.entries(d.city.categories)
      .filter(([id]) => d.places.some((p) => p.categories.includes(id)))
      .map(([id]) => ({ id, label: categoryLabel(l, id, d.city.categories) }));
  });

  readonly isFiltering = computed(
    () => !!this.category() || !!this.query() || this.privateFilter() !== 'all' || this.openNow(),
  );

  constructor() {
    const onHashChange = () => {
      const d = this.data();
      if (d) this.applyUrlState(d, parseHash(location.hash), true);
    };
    window.addEventListener('hashchange', onHashChange);
    this.destroy.onDestroy(() => window.removeEventListener('hashchange', onHashChange));
    this.registerServiceWorker();
    void this.load();
  }

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  catLabel(id: string) {
    const d = this.data();
    return d ? categoryLabel(this.lang(), id, d.city.categories) : id;
  }

  pTitle(p: AtlasPlace) {
    return placeTitle(p, this.lang());
  }

  regionName(id: string) {
    const r = this.data()?.regions.find((f) => f.properties.id === id)?.properties;
    if (!r) return '';
    return this.lang() === 'en' ? r.nameEn : r.name;
  }

  regionColor(id: string) {
    return this.data()?.city.regionStyles[id]?.color ?? '#1c4037';
  }

  count(id: string) {
    return this.regionCounts().get(id) ?? 0;
  }

  tripDate(value: string) {
    return value.replaceAll('-', '.');
  }

  private registerServiceWorker() {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  async load() {
    this.busy.set(true);
    this.error.set('');
    try {
      const catalog = await loadCatalog();
      this.data.set(catalog);
      void this.loadBackdropData(catalog.root);
      void this.reloadPrivate(catalog.city.id);
      if (!this.hashInitialized) {
        this.hashInitialized = true;
        if (location.hash) this.applyUrlState(catalog, parseHash(location.hash), false);
      }
    } catch (e) {
      this.error.set(String(e));
    } finally {
      this.busy.set(false);
    }
  }

  private async loadBackdropData(root: string) {
    const result = await loadBackdrop(root);
    this.backdrop.set(result);
  }

  async reloadPrivate(cityId: string) {
    try {
      this.privateRecords.set(await this.store.load(cityId));
    } catch {
      this.privateRecords.set(new Map());
    }
  }

  async onRecordChange(record: Omit<PrivateRecord, 'updatedAt'>) {
    const d = this.data();
    if (!d) return;
    this.saveStatus.set('');
    try {
      this.privateRecords.set(await this.store.upsert(d.city.id, record));
      if ('note' in record || 'spentKrw' in record) {
        this.saveStatus.set(this.tr('savedFeedback'));
      }
    } catch (e) {
      this.saveStatus.set(`${this.tr('importError')}${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async onRecordRemove(placeId: string) {
    const d = this.data();
    if (!d) return;
    this.saveStatus.set('');
    try {
      this.privateRecords.set(await this.store.remove(d.city.id, placeId));
    } catch (e) {
      this.saveStatus.set(`${this.tr('importError')}${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private currentUrlState(): UrlState {
    const p = this.place();
    const r = this.region();
    const route: UrlState['route'] = p
      ? { kind: 'place', id: p.id }
      : r
        ? { kind: 'region', id: r.properties.id }
        : { kind: 'home' };
    const q = this.query().trim();
    const c = this.category();
    const l = this.lang();
    return {
      route,
      ...(q ? { query: q } : {}),
      ...(c ? { category: c } : {}),
      ...(l === 'en' ? { lang: 'en' } : {}),
    };
  }

  private syncHash() {
    const state = this.currentUrlState();
    const next = toHash(state);
    if (next === '#/' && !location.hash) return;
    if (location.hash !== next) history.replaceState(null, '', next);
  }

  private applyUrlState(catalog: Catalog, state: UrlState, focusMap: boolean) {
    const nextLang: Lang = state.lang === 'en' ? 'en' : 'zh';
    this.setLang(nextLang, false);
    this.query.set(state.query ?? '');
    this.category.set(state.category ?? '');
    if (state.route.kind === 'place') {
      const routeId = state.route.id;
      const target = catalog.places.find((p) => p.id === routeId);
      if (target) {
        const reg = catalog.regions.find((f) => f.properties.id === target.regionId) ?? null;
        this.region.set(reg);
        this.place.set(target);
        this.tab.set('places');
        if (reg) void this.loadGuide(reg);
        if (focusMap) requestAnimationFrame(() => this.map()?.focusPlace(target));
        else setTimeout(() => this.map()?.focusPlace(target), 60);
        return;
      }
    } else if (state.route.kind === 'region') {
      const routeId = state.route.id;
      const reg = catalog.regions.find((f) => f.properties.id === routeId);
      if (reg) {
        this.region.set(reg);
        this.place.set(null);
        this.tab.set('places');
        void this.loadGuide(reg);
        if (focusMap) requestAnimationFrame(() => this.map()?.focusRegion(reg));
        else setTimeout(() => this.map()?.focusRegion(reg), 60);
        return;
      }
    }
    this.region.set(null);
    this.place.set(null);
    if (state.query || state.category) this.tab.set('places');
  }

  toggleLang() {
    this.setLang(this.lang() === 'zh' ? 'en' : 'zh', true);
  }

  private setLang(next: Lang, updateHash: boolean) {
    this.lang.set(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
    }
    if (updateHash) this.syncHash();
  }

  async shareCurrent(p?: AtlasPlace) {
    const state = this.currentUrlState();
    const url = shareUrl(location.href, state);
    const title = p ? `${this.pTitle(p)} · TravelAtlas` : 'TravelAtlas';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, url });
        return;
      }
    } catch {
      // Fall back to clipboard if user cancels or share fails.
    }
    const ok = this.clipboard.copy(url);
    this.shareFeedback.set(ok ? this.tr('shareCopied') : this.tr('shareFailed'));
  }

  openDriverCard() {
    this.driverCard()?.open();
  }

  changeView(view: 'map' | 'list') {
    this.view.set(view);
    this.viewportOnly.set(false);
    this.filterOpen.set(false);
    if (view === 'list') this.sheet.set('full');
    else {
      this.sheet.set('half');
      requestAnimationFrame(() => {
        const p = this.place();
        const r = this.region();
        if (p) this.map()?.focusPlace(p);
        else if (r) this.map()?.focusRegion(r);
        else this.map()?.home();
      });
    }
  }

  reset() {
    this.region.set(null);
    this.place.set(null);
    this.activeRoute.set(null);
    this.tab.set('regions');
    this.category.set('');
    this.query.set('');
    this.privateFilter.set('all');
    this.openNow.set(false);
    this.viewportOnly.set(false);
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.shareFeedback.set('');
    this.sheet.set('half');
    this.map()?.home();
    this.toTop();
    this.syncHash();
  }

  changeTab(tab: 'regions' | 'places' | 'plan') {
    if (tab !== 'plan') this.activeRoute.set(null);
    this.region.set(null);
    this.place.set(null);
    this.category.set('');
    this.query.set('');
    this.viewportOnly.set(false);
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.tab.set(tab);
    this.toTop();
    this.syncHash();
  }

  onCompositionStart() {
    this.composing = true;
  }

  onCompositionEnd(value: string) {
    this.composing = false;
    this.search(value);
  }

  onSearchInput(value: string) {
    if (this.composing) return;
    this.search(value);
  }

  search(value: string) {
    this.query.set(value);
    this.tab.set('places');
    this.place.set(null);
    this.region.set(null);
    this.viewportOnly.set(false);
    this.sheet.set('half');
    this.toTop();
    this.syncHash();
  }

  setCategory(value: string) {
    this.category.set(value);
    this.place.set(null);
    this.tab.set('places');
    this.filterOpen.set(false);
    this.sheet.set('half');
    this.toTop();
    this.syncHash();
  }

  setPrivateFilter(value: 'all' | 'want' | 'visited' | 'starred') {
    this.privateFilter.set(value);
    this.place.set(null);
    this.tab.set('places');
    this.toTop();
  }

  selectRegion(id: string) {
    const r = this.data()?.regions.find((f) => f.properties.id === id);
    if (!r) return;
    this.region.set(r);
    this.place.set(null);
    this.activeRoute.set(null);
    this.query.set('');
    this.category.set('');
    this.viewportOnly.set(false);
    this.tab.set('places');
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.shareFeedback.set('');
    this.sheet.set('half');
    this.map()?.focusRegion(r);
    this.toTop();
    this.syncHash();
    void this.loadGuide(r);
  }

  async loadGuide(r: RegionFeature) {
    const cached = this.guideCache.get(r.properties.id);
    if (cached !== undefined) {
      this.guide.set(cached);
      return;
    }
    this.guide.set(this.tr('guideLoading'));
    const url = this.data()!.root + r.properties.guide;
    try {
      const value = await readAsset(url, true);
      this.guideCache.set(r.properties.id, value);
      if (this.region() === r) this.guide.set(value);
    } catch {
      if (this.region() === r) this.guide.set(this.tr('guideError'));
    }
  }

  selectPlace(p: AtlasPlace) {
    this.shareFeedback.set('');
    this.saveStatus.set('');
    if (this.region() && this.region()!.properties.id !== p.regionId) this.selectRegion(p.regionId);
    this.place.set(p);
    this.sheet.set('half');
    this.filterOpen.set(false);
    this.map()?.focusPlace(p);
    this.toTop();
    this.syncHash();
  }

  selectRoute(route: AtlasRoute | null) {
    this.activeRoute.set(route);
    if (route) {
      this.changeView('map');
      requestAnimationFrame(() => this.map()?.focusRoute(this.activeRouteStops()));
    }
  }

  back() {
    if (this.place()) {
      this.place.set(null);
      this.tab.set('places');
      const r = this.region();
      if (r) this.map()?.focusRegion(r);
      else this.map()?.home();
      this.toTop();
      this.syncHash();
    } else this.reset();
  }

  toTop() {
    this.scroll()?.nativeElement.scrollTo(0, 0);
  }

  cycleSheet() {
    this.sheet.update((s) => (s === 'half' ? 'full' : s === 'full' ? 'peek' : 'half'));
  }
}

bootstrapApplication(AtlasApp).catch((error) => console.error(error));
