import '@angular/compiler';

import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { getTestBed } from '@angular/core/testing';

// Server-render specs run in Node, where the browser platform would claim the DOM adapter.
const hasBrowserDom = typeof window !== 'undefined';

// No zone.js: specs run zoneless like the app, so zone-dependent updates fail here.
if (hasBrowserDom) {
  getTestBed().initTestEnvironment(
    BrowserTestingModule,
    platformBrowserTesting(),
  );
}
