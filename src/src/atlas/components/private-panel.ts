import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { City } from '../catalog';
import { approxCny, formatKrw } from '../logic/money';
import type { PrivateBackup, PrivateIndex, PrivateStore } from '../logic/private-store';

@Component({
  selector: 'atlas-private-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="private-panel">
      <h3>本地私人数据</h3>
      <p class="private-hint">所有收藏、打卡与笔记仅存于当前设备浏览器，绝不上传服务器，也不会随网站发布。</p>
      <div class="private-stats">
        <span>想去: {{ stats().want }}</span>
        <span>去过: {{ stats().visited }}</span>
        <span>收藏: {{ stats().starred }}</span>
        @if (stats().spent > 0) {
          <span>累计花费: {{ spentDisplay() }}</span>
        }
      </div>
      <div class="private-io">
        <button type="button" class="io-btn" (click)="exportJson()">
          <i aria-hidden="true" class="pi pi-download"></i> 导出 JSON 备份
        </button>
        <button type="button" class="io-btn" (click)="mergeInput.click()">
          <i aria-hidden="true" class="pi pi-upload"></i> 合并导入
        </button>
        <input #mergeInput type="file" accept="application/json,.json" hidden (change)="onImport($event, 'merge')" />
        <button type="button" class="io-btn" (click)="replaceInput.click()">
          <i aria-hidden="true" class="pi pi-refresh"></i> 覆盖导入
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
    const krw = formatKrw(total);
    const cny = approxCny(total, this.city().currency?.fx);
    return cny ? `${krw}（${cny}）` : krw;
  });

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
      this.status.set(`操作失败：${String(e)}`);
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
        this.status.set(`已导入 ${result.count} 条记录`);
        this.imported.emit();
      } else {
        this.status.set(`导入失败：${result.error}`);
      }
    } catch {
      this.status.set('导入失败：JSON 格式无效');
    }
  }
}
