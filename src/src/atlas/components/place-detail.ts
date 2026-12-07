import { ClipboardModule } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import type { AtlasPlace, Catalog, TransitHint } from '../catalog';
import { kakaoLink, kakaoRouteLink, naverLink } from '../logic/links';
import { approxCny, formatKrw } from '../logic/money';
import type { PrivateRecord } from '../logic/private-store';

const VERIFICATION_LABELS: Record<string, string> = {
  official_verified: '官方信息确认',
  cross_checked: '多源核对',
  community_reported: '社区经验',
  unverified: '待核实',
  conflicting: '来源有分歧',
  stale: '可能过期',
};

@Component({
  selector: 'atlas-place-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ClipboardModule],
  template: `
    @let p = place();
    @let d = catalog();
    <article class="details">
      <div class="detail-top-bar">
        <h1>{{ p.name }}</h1>
        <button type="button" class="mini-action" (click)="share.emit(p)">
          <i aria-hidden="true" class="pi pi-share-alt"></i> 分享
        </button>
      </div>
      <p class="subtitle" lang="ko">{{ p.nameKo }}</p>
      <p class="detail-meta">
        <span>{{ regionName() }}</span>
        @for (c of p.categories; track c) {
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>{{ d.city.categories[c] || c }}</span>
        }
      </p>

      <section class="private-actions" aria-label="我的记录">
        <div class="private-toggles">
          <button
            type="button"
            class="priv-btn"
            [class.active]="!!record()?.want"
            [attr.aria-pressed]="!!record()?.want"
            (click)="toggleWant()">
            <i aria-hidden="true" class="pi pi-bookmark"></i> 想去
          </button>
          <button
            type="button"
            class="priv-btn"
            [class.active]="!!record()?.visited"
            [attr.aria-pressed]="!!record()?.visited"
            (click)="toggleVisited()">
            <i aria-hidden="true" class="pi pi-check-circle"></i>
            {{ record()?.visited ? record()!.visited : '去过' }}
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
            收藏
          </button>
        </div>
      </section>

      <p class="lead">{{ p.summary }}</p>

      @if (hasPractical(p)) {
        <section class="practical-card">
          <h3>实用信息</h3>
          @if (p.transit && p.transit.length > 0) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-directions"></i> 交通</strong>
              <div class="transit-list">
                @for (trItem of p.transit; track trItem.stationKo + trItem.line) {
                  <span class="transit-chip">{{ formatTransit(trItem) }}</span>
                }
              </div>
            </div>
          }
          @if (p.hours !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-clock"></i> 营业时间</strong>
              <span>{{ p.hours === 'unknown' ? '待核实' : p.hours.note }}</span>
            </div>
          }
          @if (p.priceKrw !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-wallet"></i> 参考消费</strong>
              <span>{{ formatPrice(p) }}</span>
            </div>
          }
          @if (p.payment) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-credit-card"></i> 支付方式</strong>
              <span>{{ formatPayment(p) }}</span>
            </div>
          }
          @if (p.reservation !== undefined) {
            <div class="practical-row">
              <strong><i aria-hidden="true" class="pi pi-calendar-plus"></i> 预约</strong>
              <span>{{ formatReservation(p.reservation) }}</span>
            </div>
          }
        </section>
      }

      <h3>值得体验</h3>
      <ul>
        @for (item of p.experiences; track item) {
          <li>{{ item }}</li>
        }
      </ul>
      <h3>出发前留意</h3>
      <ul>
        @for (item of p.cautions; track item) {
          <li>{{ item }}</li>
        }
      </ul>

      <div class="address">
        <i aria-hidden="true" class="pi pi-map-marker"></i>
        <div>
          <strong>韩文地址</strong>
          <p lang="ko">{{ p.addressKo || '待核实' }}</p>
          <small>
            {{ p.coordinateNote || '地图坐标' }} · {{ p.coordinates[1].toFixed(4) }},
            {{ p.coordinates[0].toFixed(4) }}
          </small>
        </div>
      </div>

      <div class="address-actions">
        <button
          type="button"
          class="copy-address"
          [cdkCopyToClipboard]="p.addressKo"
          (cdkCopyToClipboardCopied)="copyFeedback.set($event ? '韩文地址已复制' : '请长按上方地址复制')">
          <i aria-hidden="true" class="pi pi-copy"></i> 复制韩文地址
        </button>
      </div>
      <span class="copy-feedback" role="status">{{ copyFeedback() || shareFeedback() }}</span>

      <div class="map-links">
        <a class="naver primary-link" [href]="kakao(p)" rel="noopener" target="_blank">
          打开 Kakao Map <i aria-hidden="true" class="pi pi-external-link"></i>
        </a>
        <a class="naver secondary-link" [href]="naver(p)" rel="noopener" target="_blank">
          {{ p.naverPlaceId ? '在 Naver Map 打开' : '在 Naver Map 搜索' }}
          <i aria-hidden="true" class="pi pi-external-link"></i>
        </a>
        <a class="naver secondary-link" [href]="kakaoRoute(p)" rel="noopener" target="_blank">
          Kakao 路线导航 <i aria-hidden="true" class="pi pi-directions"></i>
        </a>
      </div>

      <section class="private-note-box">
        <h3>我的笔记</h3>
        <textarea
          #noteInput
          rows="3"
          placeholder="记录个人感受、排队情况或推荐菜（仅保存在本机浏览器）"
          [value]="noteDraft()"
          (input)="noteDraft.set(noteInput.value)"></textarea>
        <div class="note-controls">
          <label class="spent-field">
            <span>实际花费 (KRW)</span>
            <input
              #spentInput
              type="number"
              min="0"
              step="500"
              [value]="spentDraft()"
              (input)="spentDraft.set(spentInput.value)" />
          </label>
          <button type="button" class="save-note-btn" (click)="saveNote()">保存记录</button>
          @if (record()) {
            <button type="button" class="clear-note-btn" (click)="clearRecord()">清除记录</button>
          }
        </div>
        @if (saveStatus()) {
          <small class="note-feedback" role="status">{{ saveStatus() }}</small>
        }
      </section>

      <h3>信息来源</h3>
      <p class="verify">{{ verifyText(p.verification) }} · 核实日期 {{ p.verifiedAt }}</p>
      @for (source of placeSources(); track source.id) {
        <a class="source" [href]="source.url" target="_blank" rel="noopener">
          {{ source.title }} <i aria-hidden="true" class="pi pi-external-link"></i>
          <small>{{ source.supports.join(' · ') }}</small>
        </a>
      }
    </article>
  `,
})
export class PlaceDetail {
  readonly place = input.required<AtlasPlace>();
  readonly catalog = input.required<Catalog>();
  readonly regionName = input.required<string>();
  readonly record = input<PrivateRecord | undefined>(undefined);
  readonly shareFeedback = input('');
  readonly saveStatus = input('');

  readonly share = output<AtlasPlace>();
  readonly recordChange = output<Omit<PrivateRecord, 'updatedAt'>>();
  readonly recordRemove = output<string>();

  readonly copyFeedback = signal('');
  readonly noteDraft = signal('');
  readonly spentDraft = signal('');
  readonly placeSources = computed(() => {
    const ids = new Set(this.place().sourceIds);
    return this.catalog().sources.filter((s) => ids.has(s.id));
  });

  private lastPlaceId = '';
  private lastSavedNote = '';
  private lastSavedSpent = '';

  constructor() {
    effect(() => {
      const p = this.place();
      const r = this.record();
      const savedNote = r?.note ?? '';
      const savedSpent = r?.spentKrw !== undefined ? String(r.spentKrw) : '';
      if (p.id !== this.lastPlaceId) {
        this.lastPlaceId = p.id;
        this.copyFeedback.set('');
        this.lastSavedNote = savedNote;
        this.lastSavedSpent = savedSpent;
        this.noteDraft.set(savedNote);
        this.spentDraft.set(savedSpent);
        return;
      }
      if (savedNote !== this.lastSavedNote) {
        this.lastSavedNote = savedNote;
        this.noteDraft.set(savedNote);
      }
      if (savedSpent !== this.lastSavedSpent) {
        this.lastSavedSpent = savedSpent;
        this.spentDraft.set(savedSpent);
      }
    });
  }

  verifyText(code: string) {
    return VERIFICATION_LABELS[code] ?? code;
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
    const linePart = /^\d+$/.test(item.line) ? `${item.line}号线` : item.line;
    const exitPart = item.exit ? ` · ${item.exit}号口` : '';
    const walkPart = item.walkMinutes ? ` · 步行约 ${item.walkMinutes} 分钟` : '';
    return `${item.station} (${item.stationKo}) · ${linePart}${exitPart}${walkPart}`;
  }

  formatPrice(p: AtlasPlace): string {
    if (!p.priceKrw || p.priceKrw === 'unknown') return '待核实';
    const { min, max, per } = p.priceKrw;
    const range = min === max ? formatKrw(min) : `${formatKrw(min)} – ${formatKrw(max)}`;
    const perLabel = per === 'person' ? '人均' : per === 'entry' ? '入场' : '单件';
    const fx = this.catalog().city.currency?.fx;
    const mid = Math.round((min + max) / 2);
    const cny = approxCny(mid, fx);
    return cny ? `${range}（${perLabel}，${cny}）` : `${range}（${perLabel}）`;
  }

  formatPayment(p: AtlasPlace): string {
    const pay = p.payment;
    if (!pay) return '待核实';
    const parts: string[] = [];
    if (pay.foreignCard === true) parts.push('可刷外卡');
    else if (pay.foreignCard === false) parts.push('不支持外卡');
    if (pay.cashOnly === true) parts.push('仅限现金');
    else if (pay.cashOnly === false) parts.push('支持刷卡');
    if (pay.tmoney === true) parts.push('支持 T-money');
    return parts.length ? parts.join(' · ') : '待核实';
  }

  formatReservation(res: AtlasPlace['reservation']): string {
    if (res === 'none') return '无需预约';
    if (res === 'recommended') return '建议提前预约';
    if (res === 'required') return '需提前预约';
    return '待核实';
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
