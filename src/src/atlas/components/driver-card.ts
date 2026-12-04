import { Component, ElementRef, input, signal, viewChild } from '@angular/core';
import type { AtlasPlace } from '../catalog';
import { KOREAN_PHRASES, Lang, t } from '../i18n';
import { driverCardText } from '../logic/links';

@Component({
  selector: 'atlas-driver-card',
  standalone: true,
  template: `
    <dialog #dlg class="driver-dialog" (click)="onBackdrop($event)">
      <div class="driver-sheet">
        <div class="dialog-top">
          <h2>{{ tr('driverDialogTitle') }}</h2>
          <button type="button" class="icon-btn" [attr.aria-label]="tr('closeDriverCard')" (click)="close()">
            <i aria-hidden="true" class="pi pi-times"></i>
          </button>
        </div>
        @if (place(); as p) {
          @let card = cardText(p);
          <div class="driver-hero" lang="ko">
            <p class="driver-phrase">{{ activePhrase() }}</p>
            <h1 class="driver-title">{{ card.title }}</h1>
            <p class="driver-address">{{ card.address }}</p>
          </div>
        }
        <section class="driver-phrases">
          <h3>{{ tr('phrasesTitle') }}</h3>
          <div class="phrase-grid">
            @for (item of phrases; track item.ko) {
              <button
                type="button"
                class="phrase-btn"
                [class.selected]="activePhrase() === item.ko"
                (click)="activePhrase.set(item.ko)">
                <strong lang="ko">{{ item.ko }}</strong>
                <small>{{ item.roman }} · {{ lang() === 'en' ? item.en : item.zh }}</small>
              </button>
            }
          </div>
        </section>
      </div>
    </dialog>
  `,
})
export class DriverCard {
  readonly place = input<AtlasPlace | null>(null);
  readonly lang = input<Lang>('zh');
  readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  readonly phrases = KOREAN_PHRASES;
  readonly activePhrase = signal(KOREAN_PHRASES[0].ko);

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  cardText(p: AtlasPlace) {
    return driverCardText(p);
  }

  open() {
    this.activePhrase.set(KOREAN_PHRASES[0].ko);
    const el = this.dlg()?.nativeElement;
    if (el && !el.open) el.showModal();
  }

  close() {
    this.dlg()?.nativeElement.close();
  }

  onBackdrop(event: MouseEvent) {
    if (event.target === this.dlg()?.nativeElement) this.close();
  }
}
