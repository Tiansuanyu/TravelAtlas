import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { categorySvgPaths } from '../catalog';

@Component({
  selector: 'atlas-cat-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="cat-svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true">
      @for (d of paths(); track d) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
})
export class CatIcon {
  readonly category = input.required<string>();
  readonly paths = computed(() => categorySvgPaths(this.category()));
}
