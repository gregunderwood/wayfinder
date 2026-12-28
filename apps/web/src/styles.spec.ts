import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TEXT_CONTRAST_MINIMUM = 4.5;
const CONTROL_CONTRAST_MINIMUM = 3;

const PALETTES = ['card-front', 'card-back'];

const TEXT_PAIRS = [
  ['--text', '--bg'],
  ['--text', '--surface'],
  ['--text', '--accent-soft'],
  ['--text', '--ridge-far'],
  ['--text', '--ridge-near'],
  ['--muted', '--bg'],
  ['--muted', '--surface'],
  ['--accent', '--bg'],
  ['--accent', '--surface'],
  ['--accent', '--accent-soft'],
  ['--accent-strong', '--bg'],
  ['--accent-strong', '--surface'],
  ['--accent-strong', '--accent-soft'],
  ['--on-accent', '--accent'],
  ['--on-accent', '--accent-strong'],
  ['--danger', '--bg'],
  ['--danger', '--surface'],
  ['--danger', '--accent-soft'],
];

const CONTROL_PAIRS = [
  ['--border-strong', '--bg'],
  ['--border-strong', '--surface'],
  ['--accent', '--bg'],
  ['--accent', '--surface'],
];

const stylesheet = readFileSync(resolve(__dirname, 'styles.scss'), 'utf8');
const indexHtml = readFileSync(resolve(__dirname, 'index.html'), 'utf8');

function readPalette(name: string): Map<string, string> {
  const mixinBody = stylesheet.match(
    new RegExp(`@mixin ${name} \\{([^}]*)\\}`),
  )?.[1];
  const declarations = mixinBody?.matchAll(/(--[\w-]+): (#[0-9a-f]{6});/g);
  return new Map(
    Array.from(declarations ?? [], ([, token, color]) => [token, color]),
  );
}

function readColor(palette: Map<string, string>, token: string): string {
  const color = palette.get(token);
  if (!color) {
    throw new Error(`${token} is missing from the palette`);
  }
  return color;
}

function linearizeChannel(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) =>
    linearizeChannel(parseInt(color.slice(offset, offset + 2), 16) / 255),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string): number {
  const luminances = [foreground, background].map(relativeLuminance);
  return (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05);
}

describe.each(PALETTES)('the %s palette', (paletteName) => {
  const palette = readPalette(paletteName);

  it.each(TEXT_PAIRS)('keeps %s readable on %s', (foreground, background) => {
    expect(
      contrastRatio(
        readColor(palette, foreground),
        readColor(palette, background),
      ),
    ).toBeGreaterThanOrEqual(TEXT_CONTRAST_MINIMUM);
  });

  it.each(CONTROL_PAIRS)('keeps a %s outline visible on %s', (line, around) => {
    expect(
      contrastRatio(readColor(palette, line), readColor(palette, around)),
    ).toBeGreaterThanOrEqual(CONTROL_CONTRAST_MINIMUM);
  });

  it('colours the browser chrome to match the page', () => {
    expect(indexHtml).toContain(`content="${readColor(palette, '--bg')}"`);
  });
});

it('defines the same tokens in both palettes', () => {
  const [front, back] = PALETTES.map((name) => [...readPalette(name).keys()]);
  expect(front).toEqual(back);
});
