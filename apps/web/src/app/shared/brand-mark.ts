import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'wf-brand-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 106 56" aria-hidden="true" focusable="false">
      <path d="M2 50 36 2.5l15.3 20L65 7.5l9.3 9.7M89 32.5 104 50" />
      <path d="m78.5 12.5-10 18.5h5l-10 17.2h30L83.5 31h5zM78.5 48.2v5.1" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    svg {
      height: 1em;
      width: auto;
      overflow: visible;
      fill: none;
      stroke: currentColor;
      stroke-width: 3.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class BrandMark {}
