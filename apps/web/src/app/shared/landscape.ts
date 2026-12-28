import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
} from '@angular/core';

@Component({
  selector: 'wf-landscape',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 672 80"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <path
        class="far-ridge"
        d="M0 48 76 26l56 14L232 0l64 30 60-14 72 28 72-32 92 28 80-20v60H0z"
      />
      <path
        class="near-ridge"
        d="m0 62 116-16 84 12 120-20 100 20 116-16 136 16v22H0z"
      />
      @if (foreground()) {
        <path class="page-slope" d="m0 74 168 4 176-6 184 5 144-4v7H0z" />
        <g class="trees">
          <path
            class="distant-tree"
            d="m562 40 8 16h-4l8 14h-24l8-14h-4zM624 36l10 18h-4l8 16h-28l8-16h-4z"
          />
          <path d="m592 24 14 24h-6l12 22h-40l12-22h-6z" />
        </g>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      min-height: 6rem;
      aspect-ratio: 672 / 80;
    }
    .far-ridge {
      fill: var(--ridge-far);
    }
    .near-ridge {
      fill: var(--ridge-near);
    }
    .page-slope {
      fill: var(--bg);
    }
    .trees {
      fill: var(--tree);
    }
    .distant-tree {
      opacity: 0.6;
    }
  `,
})
export class Landscape {
  /** Adds the trees, and a slope in the page colour that leads into the content below. */
  readonly foreground = input(false, { transform: booleanAttribute });
}
