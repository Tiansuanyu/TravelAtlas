import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { AtlasEvent, AtlasPlace, Catalog } from '../catalog';
import { EventWindow, eventsIn } from '../logic/events';

const SESSION_FMT = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Seoul',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const EVENT_STATUS_LABELS: Record<AtlasEvent['status'], string> = {
  confirmed: '已确认',
  tentative: '待确认',
  cancelled: '已取消',
};

@Component({
  selector: 'atlas-event-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="events-section">
      <div class="section-heading">
        <h2>限时活动</h2>
        <span>{{ filteredEvents().length }} 项</span>
      </div>
      <div class="chips event-chips">
        <button type="button" [class.selected]="window() === 'trip'" (click)="window.set('trip')">旅行期间</button>
        <button type="button" [class.selected]="window() === 'today'" (click)="window.set('today')">今天</button>
        <button type="button" [class.selected]="window() === 'next3days'" (click)="window.set('next3days')">
          未来 3 天
        </button>
        <button type="button" [class.selected]="window() === 'endingSoon'" (click)="window.set('endingSoon')">
          临近结束
        </button>
      </div>
      <div class="event-grid">
        @for (ev of filteredEvents(); track ev.id) {
          <div class="event-card">
            <strong>{{ ev.name }}</strong>
            <small lang="ko">{{ ev.nameKo }}</small>
            <div class="event-meta">
              <span>{{ statusLabel(ev.status) }}</span> · <span>核实日期 {{ ev.verifiedAt }}</span>
            </div>
            <ul class="event-sessions">
              @for (s of ev.sessions; track s.start + s.end) {
                <li>{{ formatSession(s.start, s.end) }}</li>
              }
            </ul>
            @if (ev.exceptions && ev.exceptions.length > 0) {
              <div class="event-meta">
                @for (ex of ev.exceptions; track ex.date) {
                  <span>{{ ex.date }}：{{ ex.note }}</span>
                }
              </div>
            }
            @if (ev.placeId && placeById(ev.placeId); as ep) {
              <button type="button" class="mini-action" (click)="placePick.emit(ep)">
                <i aria-hidden="true" class="pi pi-map-marker"></i> {{ ep.name }}
              </button>
            }
          </div>
        } @empty {
          <p class="empty">当前时间窗口内暂无已核实的限时活动。</p>
        }
      </div>
    </section>
  `,
})
export class EventList {
  readonly catalog = input.required<Catalog>();
  readonly placePick = output<AtlasPlace>();

  readonly window = signal<EventWindow>('trip');

  readonly filteredEvents = computed<AtlasEvent[]>(() => {
    const d = this.catalog();
    return eventsIn(d.events, this.window(), new Date(), 'Asia/Seoul', {
      start: d.city.tripStart,
      end: d.city.tripEnd,
    });
  });

  readonly placesById = computed(() => new Map(this.catalog().places.map((p) => [p.id, p])));

  statusLabel(status: AtlasEvent['status']): string {
    return EVENT_STATUS_LABELS[status];
  }

  placeById(id: string): AtlasPlace | undefined {
    return this.placesById().get(id);
  }

  formatSession(start: string, end: string): string {
    return `${SESSION_FMT.format(new Date(start))} – ${SESSION_FMT.format(new Date(end))}`;
  }
}
