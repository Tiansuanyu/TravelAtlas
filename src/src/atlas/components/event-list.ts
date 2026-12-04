import { Component, computed, input, output, signal } from '@angular/core';
import type { AtlasEvent, AtlasPlace, AtlasRoute, Catalog } from '../catalog';
import { Lang, placeTitle, t } from '../i18n';
import { EventWindow, eventsIn } from '../logic/events';

@Component({
  selector: 'atlas-event-list',
  standalone: true,
  template: `
    @let d = catalog();
    @let l = lang();
    <section class="routes-section">
      <div class="section-heading">
        <h2>{{ tr('routesHeading') }}</h2>
        <span>{{ d.routes.length }}</span>
      </div>
      @for (route of d.routes; track route.id) {
        <div class="route-card" [class.active]="activeRouteId() === route.id">
          <div class="route-header">
            <div>
              <strong>{{ l === 'en' && route.nameEn ? route.nameEn : route.name }}</strong>
              @if (route.bestTime) {
                <small class="route-best">{{ bestTimeLabel(route.bestTime) }}</small>
              }
            </div>
            <button type="button" class="mini-action" (click)="toggleRoute(route)">
              <i aria-hidden="true" class="pi pi-map"></i>
              {{ activeRouteId() === route.id ? tr('clearRoute') : tr('routeOnMap') }}
            </button>
          </div>
          <ol class="route-stops">
            @for (stop of route.stops; track stop.placeId) {
              @if (placeById(stop.placeId); as p) {
                <li>
                  <button type="button" class="stop-link" (click)="placePick.emit(p)">
                    <strong>{{ title(p, l) }}</strong>
                    <small>
                      {{ p.nameKo }}
                      @if (stop.minutes) {
                        · {{ stop.minutes }} min
                      }
                      @if (stop.note) {
                        · {{ stop.note }}
                      }
                    </small>
                  </button>
                </li>
              }
            }
          </ol>
        </div>
      } @empty {
        <p class="empty">{{ tr('noRoutes') }}</p>
      }
    </section>

    <section class="events-section">
      <div class="section-heading">
        <h2>{{ tr('eventsHeading') }}</h2>
        <span>{{ filteredEvents().length }}</span>
      </div>
      <div class="chips event-chips">
        <button type="button" [class.selected]="window() === 'trip'" (click)="window.set('trip')">
          {{ tr('eventTrip') }}
        </button>
        <button type="button" [class.selected]="window() === 'today'" (click)="window.set('today')">
          {{ tr('eventToday') }}
        </button>
        <button type="button" [class.selected]="window() === 'next3days'" (click)="window.set('next3days')">
          {{ tr('eventNext3') }}
        </button>
        <button type="button" [class.selected]="window() === 'endingSoon'" (click)="window.set('endingSoon')">
          {{ tr('eventEnding') }}
        </button>
      </div>
      @for (ev of filteredEvents(); track ev.id) {
        <div class="event-card">
          <strong>{{ l === 'en' && ev.nameEn ? ev.nameEn : ev.name }}</strong>
          <small lang="ko">{{ ev.nameKo }}</small>
          <div class="event-meta">
            <span>{{ ev.status }}</span> · <span>{{ ev.verifiedAt }}</span>
          </div>
          <ul class="event-sessions">
            @for (s of ev.sessions; track s.start + s.end) {
              <li>{{ formatSession(s.start, s.end) }}</li>
            }
          </ul>
          @if (ev.exceptions && ev.exceptions.length > 0) {
            <div class="event-meta">
              @for (ex of ev.exceptions; track ex.date) {
                <span>{{ ex.date }}: {{ ex.note }}</span>
              }
            </div>
          }
          @if (ev.placeId && placeById(ev.placeId); as ep) {
            <button type="button" class="mini-action" (click)="placePick.emit(ep)">
              {{ title(ep, l) }}
            </button>
          }
        </div>
      } @empty {
        <p class="empty">{{ tr('noEvents') }}</p>
      }
    </section>
  `,
})
export class EventList {
  readonly catalog = input.required<Catalog>();
  readonly lang = input<Lang>('zh');
  readonly activeRouteId = input<string | null>(null);

  readonly placePick = output<AtlasPlace>();
  readonly routePick = output<AtlasRoute | null>();

  readonly window = signal<EventWindow>('trip');

  readonly filteredEvents = computed<AtlasEvent[]>(() => {
    const d = this.catalog();
    return eventsIn(d.events, this.window(), new Date(), 'Asia/Seoul', {
      start: d.city.tripStart,
      end: d.city.tripEnd,
    });
  });

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  title(p: AtlasPlace, l: Lang) {
    return placeTitle(p, l);
  }

  placeById(id: string): AtlasPlace | undefined {
    return this.catalog().places.find((p) => p.id === id);
  }

  toggleRoute(route: AtlasRoute) {
    this.routePick.emit(this.activeRouteId() === route.id ? null : route);
  }

  bestTimeLabel(best: NonNullable<AtlasRoute['bestTime']>): string {
    if (best === 'morning') return this.tr('bestMorning');
    if (best === 'afternoon') return this.tr('bestAfternoon');
    if (best === 'evening') return this.tr('bestEvening');
    return this.tr('bestAny');
  }

  formatSession(start: string, end: string): string {
    const fmt = new Intl.DateTimeFormat(this.lang() === 'en' ? 'en-US' : 'zh-CN', {
      timeZone: 'Asia/Seoul',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    return `${fmt.format(new Date(start))} – ${fmt.format(new Date(end))}`;
  }
}
