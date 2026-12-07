import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import type { LatLngBounds } from 'leaflet';
import { MarkdownPipe } from '../app/shared/pipes/markdown.pipe';
import { AtlasMap, BackdropData } from './atlas-map';
import {
  AtlasPlace,
  Catalog,
  RegionFeature,
  categoryColor,
  categoryIcon,
  isAccentCategory,
  loadBackdrop,
  loadCatalog,
  primaryCategory,
  readAsset,
} from './catalog';
import { CatIcon } from './components/cat-icon';
import { EventList } from './components/event-list';
import { PlaceDetail } from './components/place-detail';
import { PrivatePanel } from './components/private-panel';
import { FilterState, selectListPlaces, selectMapPlaces } from './logic/filter';
import { PrivateIndex, PrivateRecord, createPrivateStore } from './logic/private-store';
import { UrlState, parseHash, toHash } from './logic/url-state';

const THEME_STORAGE_KEY = 'travelatlas:theme';

function readInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage access failures in private browsing.
  }
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

@Component({
  selector: 'atlas-app',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtlasMap, MarkdownPipe, PlaceDetail, PrivatePanel, EventList, CatIcon],
  templateUrl: './atlas.html',
})
class AtlasApp {
  private readonly destroy = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  readonly store = createPrivateStore();

  readonly data = signal<Catalog | null>(null);
  readonly backdrop = signal<BackdropData | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly view = signal<'map' | 'list'>('map');
  readonly tab = signal<'regions' | 'places' | 'events'>('regions');
  readonly region = signal<RegionFeature | null>(null);
  readonly place = signal<AtlasPlace | null>(null);
  readonly query = signal('');
  readonly category = signal('');
  readonly privateFilter = signal<'all' | 'want' | 'visited' | 'starred'>('all');
  readonly openNow = signal(false);
  readonly filterOpen = signal(false);
  readonly darkMode = signal(readInitialDarkMode());
  readonly saveStatus = signal('');
  readonly bounds = signal<LatLngBounds | null>(null);
  readonly zoomTier = signal<1 | 2 | 3>(1);
  readonly viewportOnly = signal(false);
  readonly sheet = signal<'peek' | 'half' | 'full'>('half');
  readonly sheetPx = signal<number | null>(null);
  readonly sheetDragging = signal(false);
  readonly guide = signal('');
  readonly guideOpen = signal(false);
  readonly privateRecords = signal<PrivateIndex>(new Map());

  readonly map = viewChild(AtlasMap);
  readonly mainEl = viewChild<ElementRef<HTMLElement>>('mainEl');
  readonly sheetHandle = viewChild<ElementRef<HTMLElement>>('sheetHandle');
  readonly scroll = viewChild<ElementRef<HTMLElement>>('scroll');
  readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  readonly icon = categoryIcon;
  readonly primaryCat = primaryCategory;
  readonly catColor = categoryColor;
  readonly isAccentCat = isAccentCategory;

  private readonly guideCache = new Map<string, string>();
  private composing = false;
  private hashInitialized = false;
  private dragState: {
    pointerId: number;
    startY: number;
    startHeight: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  } | null = null;
  private paneTouch: {
    startY: number;
    startHeight: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    dragging: boolean;
  } | null = null;
  private suppressHandleClick = false;
  private dragCurrentPx: number | null = null;
  private dragRafId: number | null = null;

  readonly sheetHeightCss = computed(() => {
    const px = this.sheetPx();
    return px !== null ? `${px}px` : null;
  });

  readonly sheetHigh = computed(() => {
    if (this.sheet() === 'full') return true;
    const px = this.sheetPx();
    if (px === null || typeof window === 'undefined') return false;
    return px > window.innerHeight * 0.54;
  });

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

  readonly regionCounts = computed(() => {
    const counts = new Map<string, number>();
    const d = this.data();
    if (!d) return counts;
    for (const p of d.places) counts.set(p.regionId, (counts.get(p.regionId) ?? 0) + 1);
    return counts;
  });

  readonly categories = computed(() => {
    const d = this.data();
    if (!d) return [];
    return Object.entries(d.city.categories)
      .filter(([id]) => d.places.some((p) => p.categories.includes(id)))
      .map(([id, label]) => ({ id, label }));
  });

  readonly isFiltering = computed(
    () => !!this.category() || !!this.query() || this.privateFilter() !== 'all' || this.openNow(),
  );

  constructor() {
    effect(() => {
      const dark = this.darkMode();
      if (typeof document !== 'undefined') {
        document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#11151b' : '#ffffff');
      }
    });
    const onHashChange = () => {
      const d = this.data();
      if (d) this.applyUrlState(d, parseHash(location.hash), true);
    };
    window.addEventListener('hashchange', onHashChange);
    this.destroy.onDestroy(() => window.removeEventListener('hashchange', onHashChange));
    // Bind high-frequency sheet drag & scroll touch gestures outside NgZone so scrolling
    // and finger dragging run at native 60/120fps with zero per-pixel Angular CD passes.
    effect((onCleanup) => {
      const handleEl = this.sheetHandle()?.nativeElement;
      const scrollEl = this.scroll()?.nativeElement;
      if (!handleEl || !scrollEl) return;
      const onDown = (ev: PointerEvent) => this.onHandlePointerDown(ev);
      const onMove = (ev: PointerEvent) => this.onHandlePointerMove(ev);
      const onUp = (ev: PointerEvent) => this.onHandlePointerUp(ev);
      const onTouchStart = (ev: TouchEvent) => this.onPaneTouchStart(ev);
      const onTouchMove = (ev: TouchEvent) => this.onPaneTouchMove(ev);
      const onTouchEnd = () => this.onPaneTouchEnd();
      this.zone.runOutsideAngular(() => {
        handleEl.addEventListener('pointerdown', onDown);
        handleEl.addEventListener('pointermove', onMove);
        handleEl.addEventListener('pointerup', onUp);
        handleEl.addEventListener('pointercancel', onUp);
        scrollEl.addEventListener('touchstart', onTouchStart, { passive: true });
        scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
        scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
        scrollEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
      });
      onCleanup(() => {
        handleEl.removeEventListener('pointerdown', onDown);
        handleEl.removeEventListener('pointermove', onMove);
        handleEl.removeEventListener('pointerup', onUp);
        handleEl.removeEventListener('pointercancel', onUp);
        scrollEl.removeEventListener('touchstart', onTouchStart);
        scrollEl.removeEventListener('touchmove', onTouchMove);
        scrollEl.removeEventListener('touchend', onTouchEnd);
        scrollEl.removeEventListener('touchcancel', onTouchEnd);
      });
    });
    void this.load();
  }

  regionName(id: string) {
    return this.data()?.regions.find((f) => f.properties.id === id)?.properties.name ?? '';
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
        this.saveStatus.set('已保存到本机');
      }
    } catch (e) {
      this.saveStatus.set(`保存失败：${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async onRecordRemove(placeId: string) {
    const d = this.data();
    if (!d) return;
    this.saveStatus.set('');
    try {
      this.privateRecords.set(await this.store.remove(d.city.id, placeId));
    } catch (e) {
      this.saveStatus.set(`清除失败：${e instanceof Error ? e.message : String(e)}`);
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
    return {
      route,
      ...(q ? { query: q } : {}),
      ...(c ? { category: c } : {}),
    };
  }

  private syncHash() {
    const state = this.currentUrlState();
    const next = toHash(state);
    if (next === '#/' && !location.hash) return;
    if (location.hash !== next) history.replaceState(null, '', next);
  }

  private applyUrlState(catalog: Catalog, state: UrlState, focusMap: boolean) {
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

  toggleTheme() {
    const next = !this.darkMode();
    if (typeof document !== 'undefined') {
      // Freeze transitions for one frame so UI surfaces, buttons, and map flip atomically together.
      const root = document.documentElement;
      root.classList.add('theme-switching');
      root.dataset['theme'] = next ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#11151b' : '#ffffff');
      this.zone.runOutsideAngular(() => {
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
      });
    }
    this.darkMode.set(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage quota or private mode errors.
    }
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

  onTierChange(tier: 1 | 2 | 3) {
    const prev = this.zoomTier();
    this.zoomTier.set(tier);
    if (prev >= 2 && tier === 1 && this.view() === 'map' && !this.isFiltering() && (this.region() || this.place())) {
      this.region.set(null);
      this.place.set(null);
      this.tab.set('regions');
      this.viewportOnly.set(false);
      this.guideOpen.set(false);
      this.filterOpen.set(false);
      this.setSheetPreset('half');
      this.toTop();
      this.syncHash();
      requestAnimationFrame(() => this.map()?.home());
    }
  }

  reset() {
    this.region.set(null);
    this.place.set(null);
    this.tab.set('regions');
    this.category.set('');
    this.query.set('');
    this.privateFilter.set('all');
    this.openNow.set(false);
    this.viewportOnly.set(false);
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.sheet.set('half');
    this.map()?.home();
    this.toTop();
    this.syncHash();
  }

  changeTab(tab: 'regions' | 'places' | 'events') {
    this.region.set(null);
    this.place.set(null);
    this.category.set('');
    this.query.set('');
    this.viewportOnly.set(false);
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.tab.set(tab);
    if (this.view() === 'map') {
      if (tab === 'events') this.setSheetPreset('full');
      else if (tab === 'regions') this.setSheetPreset('half');
    }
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
    this.setSheetPreset('half');
    this.toTop();
    this.syncHash();
  }

  setCategory(value: string) {
    this.category.set(value);
    this.place.set(null);
    this.tab.set('places');
    this.filterOpen.set(false);
    this.setSheetPreset('half');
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
    this.query.set('');
    this.category.set('');
    this.viewportOnly.set(false);
    this.tab.set('places');
    this.guideOpen.set(false);
    this.filterOpen.set(false);
    this.setSheetPreset('half');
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
    this.guide.set('正在读取…');
    const url = this.data()!.root + r.properties.guide;
    try {
      const value = await readAsset(url, true);
      this.guideCache.set(r.properties.id, value);
      if (this.region() === r) this.guide.set(value);
    } catch {
      if (this.region() === r) this.guide.set('区域攻略文件暂时无法读取，请重新选择区域重试。');
    }
  }

  selectPlace(p: AtlasPlace) {
    this.saveStatus.set('');
    if (this.region() && this.region()!.properties.id !== p.regionId) this.selectRegion(p.regionId);
    this.place.set(p);
    this.setSheetPreset('half');
    this.filterOpen.set(false);
    this.map()?.focusPlace(p);
    this.toTop();
    this.syncHash();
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

  private setSheetPreset(preset: 'peek' | 'half' | 'full') {
    this.mainEl()?.nativeElement.style.removeProperty('--sheet-h');
    this.sheetPx.set(null);
    this.sheet.set(preset);
  }

  private clampSheetHeight(height: number): number {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    const minH = 68;
    const maxH = Math.max(240, Math.round(vh * 0.88));
    return Math.round(Math.max(minH, Math.min(maxH, height)));
  }

  private scheduleDragHeight(height: number) {
    this.dragCurrentPx = this.clampSheetHeight(height);
    if (this.dragRafId !== null) return;
    this.dragRafId = requestAnimationFrame(() => {
      this.dragRafId = null;
      const el = this.mainEl()?.nativeElement;
      if (el && this.dragCurrentPx !== null) {
        el.style.setProperty('--sheet-h', `${this.dragCurrentPx}px`);
        el.classList.toggle('sheet-high', this.dragCurrentPx > window.innerHeight * 0.54);
      }
    });
  }

  private finishSheetDrag(height: number, velocity: number) {
    if (this.dragRafId !== null) {
      cancelAnimationFrame(this.dragRafId);
      this.dragRafId = null;
    }
    this.dragCurrentPx = null;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
    this.sheetDragging.set(false);
    // Brisk flick snaps to full/half/peek; gentle drag parks freely at any height.
    if (velocity > 0.55) {
      this.setSheetPreset(height < vh * 0.34 ? 'half' : 'full');
      return;
    }
    if (velocity < -0.55) {
      this.setSheetPreset(height > vh * 0.62 ? 'half' : 'peek');
      return;
    }
    const clamped = this.clampSheetHeight(height);
    if (clamped <= 92) {
      this.setSheetPreset('peek');
    } else if (clamped >= vh * 0.8) {
      this.setSheetPreset('full');
    } else {
      this.sheetPx.set(clamped);
      this.sheet.set('half');
    }
  }

  onHandlePointerDown(ev: PointerEvent) {
    if (typeof window === 'undefined' || window.innerWidth > 760 || this.view() !== 'map') return;
    const el = this.panel()?.nativeElement;
    if (!el) return;
    this.suppressHandleClick = false;
    this.dragState = {
      pointerId: ev.pointerId,
      startY: ev.clientY,
      startHeight: el.getBoundingClientRect().height,
      lastY: ev.clientY,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };
    (ev.currentTarget as HTMLElement | null)?.setPointerCapture?.(ev.pointerId);
  }

  onHandlePointerMove(ev: PointerEvent) {
    const drag = this.dragState;
    if (!drag || drag.pointerId !== ev.pointerId) return;
    const dy = drag.startY - ev.clientY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      this.zone.run(() => this.sheetDragging.set(true));
    }
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocity = (drag.lastY - ev.clientY) / dt;
    drag.lastY = ev.clientY;
    drag.lastTime = now;
    this.scheduleDragHeight(drag.startHeight + dy);
  }

  onHandlePointerUp(ev: PointerEvent) {
    const drag = this.dragState;
    if (!drag || drag.pointerId !== ev.pointerId) return;
    this.dragState = null;
    if (!drag.moved) return;
    this.suppressHandleClick = true;
    const current = this.dragCurrentPx ?? this.sheetPx() ?? drag.startHeight;
    this.zone.run(() => this.finishSheetDrag(current, drag.velocity));
  }

  onPaneTouchStart(ev: TouchEvent) {
    if (typeof window === 'undefined' || window.innerWidth > 760 || this.view() !== 'map') return;
    if (ev.touches.length !== 1) return;
    const el = this.panel()?.nativeElement;
    if (!el) return;
    const y = ev.touches[0].clientY;
    this.paneTouch = {
      startY: y,
      startHeight: el.getBoundingClientRect().height,
      lastY: y,
      lastTime: performance.now(),
      velocity: 0,
      dragging: false,
    };
  }

  onPaneTouchMove(ev: TouchEvent) {
    const t = this.paneTouch;
    const scroller = this.scroll()?.nativeElement;
    if (!t || !scroller || ev.touches.length !== 1) return;
    const y = ev.touches[0].clientY;
    const dy = t.startY - y;
    if (!t.dragging) {
      if (Math.abs(dy) < 8) return;
      const atTop = scroller.scrollTop <= 0;
      const pullingDownFromTop = dy < 0 && atTop;
      const pullingUpFromPeek = dy > 0 && t.startHeight <= 110;
      if (!pullingDownFromTop && !pullingUpFromPeek) {
        this.paneTouch = null;
        return;
      }
      t.dragging = true;
      this.zone.run(() => this.sheetDragging.set(true));
    }
    if (ev.cancelable) ev.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - t.lastTime);
    t.velocity = (t.lastY - y) / dt;
    t.lastY = y;
    t.lastTime = now;
    this.scheduleDragHeight(t.startHeight + dy);
  }

  onPaneTouchEnd() {
    const t = this.paneTouch;
    this.paneTouch = null;
    if (!t || !t.dragging) return;
    const current = this.dragCurrentPx ?? this.sheetPx() ?? t.startHeight;
    this.zone.run(() => this.finishSheetDrag(current, t.velocity));
  }

  cycleSheet() {
    if (this.suppressHandleClick) {
      this.suppressHandleClick = false;
      return;
    }
    this.sheetPx.set(null);
    this.sheet.update((s) => (s === 'half' ? 'full' : s === 'full' ? 'peek' : 'half'));
  }
}

bootstrapApplication(AtlasApp).catch((error) => console.error(error));
