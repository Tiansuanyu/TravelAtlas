import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, effect, input, output, signal } from '@angular/core';
import type { AtlasPlace, Catalog, TransitHint } from '../catalog';
import { Lang, categoryLabel, placeListField, placeSummary, placeTitle, t, verificationLabel } from '../i18n';
import { kakaoLink, kakaoRouteLink, naverLink } from '../logic/links';
import { approx, formatKrw } from '../logic/money';
import type { PrivateRecord } from '../logic/private-store';

@Component({
  selector: 'atlas-place-detail',
  standalone: true,
  imports: [ClipboardModule],
  template: `
    @let p = place();
    @let d = catalog();
    @let l = lang();
    @let sum = summary(p, l);
    @let exps = listField(p, l, 'experiences');
    @let cauts = listField(p, l, 'cautions');
    <article class="details">
      <div class="detail-top-bar">
        <div class="location-line"><i aria-hidden="true" class="pi pi-map-marker"></i>{{ regionName() }}</div>
        <button type="button" class="mini-action" (click)="share.emit(p)">
          <i aria-hidden="true" class="pi pi-share-alt"></i> {{ tr('shareBtn') }}
        </button>
      </div>
      <h1>{{ title(p, l) }}</h1>
      <p class="subtitle" lang="ko">
        {{ p.nameKo }}
        @if (l === 'zh' && p.nameEn) {
          <span class="sub-en"> · {{ p.nameEn }}</span>
        }
      </p>
      <div class="tags">
        @for (c of p.categories; track c) {
          <span>{{ catLabel(c) }}</span>
        }
      </div>

      <section class="private-actions" [attr.aria-label]="tr('myNotes')">
        <div class="private-toggles">
          <button
            type="button"
            class="priv-btn"
            [class.active]="!!record()?.want"
            [attr.aria-pressed]="!!record()?.want"
            (click)="toggleWant()">
            <i aria-hidden="true" class="pi pi-bookmark"></i> {{ tr('wantLabel') }}
          </button>
          <button
            type="button"
            class="priv-btn"
            [class.active]="!!record()?.visited"
            [attr.aria-pressed]="!!record()?.visited"
            (click)="toggleVisited()">
            <i aria-hidden="true" class="pi pi-check-circle"></i>
            {{ record()?.visited ? record()!.visited : tr('visitedLabel') }}
          </button>
          <button
            type="button"
            class="priv-btn"
            [class.active]="!!record()?.starred"
            [attr.aria-pressed]="!!record()?.starred"
            (click)="toggleStarred()">
            <i
              aria-hidden="true"
              class="pi"
              [class.pi-star-fill]="!!record()?.starred"
              [class.pi-star]="!record()?.starred"></i>
            {{ tr('starredLabel') }}
          </button>
        </div>
      </section>

      <p class="lead">
        {{ sum.text }}
        @if (sum.fallback) {
          <small class="fallback-badge">{{ tr('untranslatedBadge') }}</small>
        }
      </p>

      @if (hasPractical(p)) {
        <section class="practical-card">
          <h3>{{ tr('practicalInfo') }}</h3>
          @if (p.transit && p.transit.length > 0) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-directions"></i> {{ tr('transit') }}</strong>
              <div class="transit-list">
                @for (trItem of p.transit; track trItem.stationKo + trItem.line) {
                  <span class="transit-chip">{{ formatTransit(trItem) }}</span>
                }
              </div>
            </div>
          }
          @if (p.hours !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-clock"></i> {{ tr('hours') }}</strong>
              <span>{{ p.hours === 'unknown' ? tr('unknown') : p.hours.note }}</span>
            </div>
          }
          @if (p.priceKrw !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-wallet"></i> {{ tr('price') }}</strong>
              <span>{{ formatPrice(p) }}</span>
            </div>
          }
          @if (p.payment) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-credit-card"></i> {{ tr('payment') }}</strong>
              <span>{{ formatPayment(p) }}</span>
            </div>
          }
          @if (p.reservation !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-calendar-plus"></i> {{ tr('reservation') }}</strong>
              <span>{{ formatReservation(p.reservation) }}</span>
            </div>
          }
        </section>
      }

      <h3>
        {{ tr('highlights') }}
        @if (exps.fallback) {
          <small class="fallback-badge">{{ tr('untranslatedBadge') }}</small>
        }
      </h3>
      <ul>
        @for (item of exps.items; track item) {
          <li>{{ item }}</li>
        }
      </ul>
      <h3>
        {{ tr('cautions') }}
        @if (cauts.fallback) {
          <small class="fallback-badge">{{ tr('untranslatedBadge') }}</small>
        }
      </h3>
      <ul>
        @for (item of cauts.items; track item) {
          <li>{{ item }}</li>
        }
      </ul>

      <div class="address">
        <i aria-hidden="true" class="pi pi-map-marker"></i>
        <div>
          <strong>{{ tr('koreanAddress') }}</strong>
          <p lang="ko">{{ p.addressKo || tr('unknown') }}</p>
          <small>
            {{ p.coordinateNote || tr('mapCoord') }} · {{ p.coordinates[1].toFixed(4) }},
            {{ p.coordinates[0].toFixed(4) }}
          </small>
        </div>
      </div>

      <div class="address-actions">
        <button
          type="button"
          class="copy-address"
          [cdkCopyToClipboard]="p.addressKo"
          (cdkCopyToClipboardCopied)="copyFeedback.set($event ? tr('addressCopied') : tr('addressCopyFallback'))">
          <i aria-hidden="true" class="pi pi-copy"></i> {{ tr('copyAddress') }}
        </button>
        <button type="button" class="driver-open-btn" (click)="driverCard.emit(p)">
          <i aria-hidden="true" class="pi pi-car"></i> {{ tr('driverCardBtn') }}
        </button>
      </div>
      <span class="copy-feedback" role="status">{{ copyFeedback() || shareFeedback() }}</span>

      <div class="map-links">
        <a class="naver" [href]="naver(p)" rel="noopener" target="_blank">
          {{ p.naverPlaceId ? tr('naverOpen') : tr('naverSearch') }}
          <i aria-hidden="true" class="pi pi-external-link"></i>
        </a>
        <a class="naver" [href]="kakao(p)" rel="noopener" target="_blank">
          {{ tr('kakaoOpen') }} <i aria-hidden="true" class="pi pi-external-link"></i>
        </a>
        <a class="naver secondary-link" [href]="kakaoRoute(p)" rel="noopener" target="_blank">
          {{ tr('kakaoRoute') }} <i aria-hidden="true" class="pi pi-directions"></i>
        </a>
      </div>

      <section class="private-note-box">
        <h3>{{ tr('myNotes') }}</h3>
        <textarea
          #noteInput
          rows="3"
          [placeholder]="tr('notePlaceholder')"
          [value]="noteDraft()"
          (input)="noteDraft.set(noteInput.value)"></textarea>
        <div class="note-controls">
          <label class="spent-field">
            <span>{{ tr('spentLabel') }}</span>
            <input
              #spentInput
              type="number"
              min="0"
              step="500"
              [value]="spentDraft()"
              (input)="spentDraft.set(spentInput.value)" />
          </label>
          <button type="button" class="save-note-btn" (click)="saveNote()">{{ tr('saveNote') }}</button>
          @if (record()) {
            <button type="button" class="clear-note-btn" (click)="clearRecord()">{{ tr('clearRecord') }}</button>
          }
        </div>
        @if (saveStatus()) {
          <small class="note-feedback" role="status">{{ saveStatus() }}</small>
        }
      </section>

      <h3>{{ tr('sources') }}</h3>
      <p class="verify">{{ verifyText(p.verification) }} · {{ tr('lastVerified') }} {{ p.verifiedAt }}</p>
      @for (source of d.sources; track source.id) {
        @if (p.sourceIds.includes(source.id)) {
          <a class="source" [href]="source.url" target="_blank" rel="noopener">
            {{ source.title }} <i aria-hidden="true" class="pi pi-external-link"></i>
            <small>{{ source.supports.join(' · ') }}</small>
          </a>
        }
      }
    </article>
  `,
})
export class PlaceDetail {
  readonly place = input.required<AtlasPlace>();
  readonly catalog = input.required<Catalog>();
  readonly regionName = input.required<string>();
  readonly lang = input<Lang>('zh');
  readonly record = input<PrivateRecord | undefined>(undefined);
  readonly shareFeedback = input('');
  readonly saveStatus = input('');

  readonly share = output<AtlasPlace>();
  readonly driverCard = output<AtlasPlace>();
  readonly recordChange = output<Omit<PrivateRecord, 'updatedAt'>>();
  readonly recordRemove = output<string>();

  readonly copyFeedback = signal('');
  readonly noteDraft = signal('');
  readonly spentDraft = signal('');

  private lastPlaceId = '';

  constructor() {
    effect(() => {
      const p = this.place();
      const r = this.record();
      if (p.id !== this.lastPlaceId) {
        this.lastPlaceId = p.id;
        this.copyFeedback.set('');
      }
      this.noteDraft.set(r?.note ?? '');
      this.spentDraft.set(r?.spentKrw !== undefined ? String(r.spentKrw) : '');
    });
  }

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  title(p: AtlasPlace, l: Lang) {
    return placeTitle(p, l);
  }

  summary(p: AtlasPlace, l: Lang) {
    return placeSummary(p, l);
  }

  listField(p: AtlasPlace, l: Lang, f: 'experiences' | 'cautions') {
    return placeListField(p, l, f);
  }

  catLabel(id: string) {
    return categoryLabel(this.lang(), id, this.catalog().city.categories);
  }

  verifyText(code: string) {
    return verificationLabel(this.lang(), code);
  }

  naver(p: AtlasPlace) {
    return naverLink(p);
  }

  kakao(p: AtlasPlace) {
    return kakaoLink(p);
  }

  kakaoRoute(p: AtlasPlace) {
    return kakaoRouteLink(p);
  }

  hasPractical(p: AtlasPlace): boolean {
    return (
      (p.transit !== undefined && p.transit.length > 0) ||
      p.hours !== undefined ||
      p.priceKrw !== undefined ||
      p.payment !== undefined ||
      p.reservation !== undefined
    );
  }

  formatTransit(item: TransitHint): string {
    const l = this.lang();
    const linePart = /^\d+$/.test(item.line)
      ? l === 'en'
        ? `${this.tr('lineLabel')}${item.line}`
        : `${item.line}${this.tr('lineLabel')}`
      : item.line;
    const exitPart = item.exit
      ? l === 'en'
        ? ` · ${this.tr('exitLabel')}${item.exit}`
        : ` · ${item.exit}${this.tr('exitLabel')}`
      : '';
    const walkPart = item.walkMinutes ? ` · ${item.walkMinutes} ${this.tr('walkMin')}` : '';
    return `${item.station} (${item.stationKo}) · ${linePart}${exitPart}${walkPart}`;
  }

  formatPrice(p: AtlasPlace): string {
    if (!p.priceKrw || p.priceKrw === 'unknown') return this.tr('unknown');
    const l = this.lang();
    const { min, max, per } = p.priceKrw;
    const range = min === max ? formatKrw(min, l) : `${formatKrw(min, l)} – ${formatKrw(max, l)}`;
    const perLabel =
      per === 'person' ? this.tr('perPerson') : per === 'entry' ? this.tr('perEntry') : this.tr('perItem');
    const fx = this.catalog().city.currency?.fx;
    const mid = Math.round((min + max) / 2);
    const usd = approx(mid, fx, 'USD');
    const cny = approx(mid, fx, 'CNY');
    const conv = [usd, cny].filter(Boolean).join(' / ');
    return conv ? `${range} (${perLabel}, ${conv})` : `${range} (${perLabel})`;
  }

  formatPayment(p: AtlasPlace): string {
    const pay = p.payment;
    if (!pay) return this.tr('unknown');
    const parts: string[] = [];
    if (pay.foreignCard === true) parts.push(this.tr('foreignCardYes'));
    else if (pay.foreignCard === false) parts.push(this.tr('foreignCardNo'));
    if (pay.cashOnly === true) parts.push(this.tr('cashOnlyYes'));
    else if (pay.cashOnly === false) parts.push(this.tr('cashOnlyNo'));
    if (pay.tmoney === true) parts.push(this.tr('tmoneyYes'));
    return parts.length ? parts.join(' · ') : this.tr('unknown');
  }

  formatReservation(res: AtlasPlace['reservation']): string {
    if (res === 'none') return this.tr('resNone');
    if (res === 'recommended') return this.tr('resRecommended');
    if (res === 'required') return this.tr('resRequired');
    return this.tr('unknown');
  }

  toggleWant() {
    this.recordChange.emit({ placeId: this.place().id, want: !this.record()?.want });
  }

  toggleVisited() {
    if (this.record()?.visited) {
      this.recordChange.emit({ placeId: this.place().id, visited: undefined });
    } else {
      const today = new Intl.DateTimeFormat('sv-SE', {
        timeZone: this.catalog().city.timezone || 'Asia/Seoul',
        dateStyle: 'short',
      }).format(new Date());
      this.recordChange.emit({ placeId: this.place().id, visited: today });
    }
  }

  toggleStarred() {
    this.recordChange.emit({ placeId: this.place().id, starred: !this.record()?.starred });
  }

  saveNote() {
    const note = this.noteDraft().trim();
    const spentNum = Number(this.spentDraft());
    const validSpent =
      this.spentDraft().trim() !== '' && Number.isSafeInteger(spentNum) && spentNum >= 0 ? spentNum : undefined;
    this.recordChange.emit({
      placeId: this.place().id,
      note: note || undefined,
      spentKrw: validSpent,
    });
  }

  clearRecord() {
    this.recordRemove.emit(this.place().id);
    this.noteDraft.set('');
    this.spentDraft.set('');
  }
}
