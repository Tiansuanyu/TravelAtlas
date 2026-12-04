import { Component, computed, input, output, signal } from '@angular/core';
import type { City } from '../catalog';
import { Lang, t } from '../i18n';
import { approx, formatKrw } from '../logic/money';
import type { PrivateBackup, PrivateIndex, PrivateStore } from '../logic/private-store';

@Component({
  selector: 'atlas-private-panel',
  standalone: true,
  template: `
    <section class="private-panel">
      <h3>{{ tr('privatePanelTitle') }}</h3>
      <p class="private-hint">{{ tr('privatePanelHint') }}</p>
      <div class="private-stats">
        <span>{{ tr('wantLabel') }}: {{ stats().want }}</span>
        <span>{{ tr('visitedLabel') }}: {{ stats().visited }}</span>
        <span>{{ tr('starredLabel') }}: {{ stats().starred }}</span>
        @if (stats().spent > 0) {
          <span>{{ tr('totalSpent') }}: {{ spentDisplay() }}</span>
        }
      </div>
      <div class="private-io">
        <button type="button" class="io-btn" (click)="exportJson()">
          <i aria-hidden="true" class="pi pi-download"></i> {{ tr('exportBackup') }}
        </button>
        <button type="button" class="io-btn" (click)="mergeInput.click()">
          <i aria-hidden="true" class="pi pi-upload"></i> {{ tr('importMerge') }}
        </button>
        <input #mergeInput type="file" accept="application/json,.json" hidden (change)="onImport($event, 'merge')" />
        <button type="button" class="io-btn" (click)="replaceInput.click()">
          <i aria-hidden="true" class="pi pi-refresh"></i> {{ tr('importReplace') }}
        </button>
        <input
          #replaceInput
          type="file"
          accept="application/json,.json"
          hidden
          (change)="onImport($event, 'replace')" />
      </div>
      @if (status()) {
        <p class="io-status" role="status">{{ status() }}</p>
      }
    </section>
  `,
})
export class PrivatePanel {
  readonly city = input.required<City>();
  readonly lang = input<Lang>('zh');
  readonly records = input.required<PrivateIndex>();
  readonly store = input.required<PrivateStore>();
  readonly imported = output<void>();

  readonly status = signal('');

  readonly stats = computed(() => {
    let want = 0;
    let visited = 0;
    let starred = 0;
    let spent = 0;
    for (const r of this.records().values()) {
      if (r.want) want++;
      if (r.visited) visited++;
      if (r.starred) starred++;
      if (r.spentKrw) spent += r.spentKrw;
    }
    return { want, visited, starred, spent };
  });

  readonly spentDisplay = computed(() => {
    const total = this.stats().spent;
    const krw = formatKrw(total, this.lang());
    const fx = this.city().currency?.fx;
    const usd = approx(total, fx, 'USD');
    return usd ? `${krw} (${usd})` : krw;
  });

  tr(key: Parameters<typeof t>[1]) {
    return t(this.lang(), key);
  }

  async exportJson() {
    try {
      const backup: PrivateBackup = await this.store().exportBackup(this.city().id);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `travelatlas-backup-${this.city().id}-${backup.exportedAt.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      this.status.set(this.tr('importError') + String(e));
    }
  }

  async onImport(event: Event, mode: 'merge' | 'replace') {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const result = await this.store().importBackup(parsed, mode);
      if (result.ok) {
        this.status.set(`${this.tr('importSuccess')}${result.count}`);
        this.imported.emit();
      } else {
        this.status.set(`${this.tr('importError')}${result.error}`);
      }
    } catch {
      this.status.set(`${this.tr('importError')}invalid JSON`);
    }
  }
}
