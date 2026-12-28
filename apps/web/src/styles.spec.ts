import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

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

const TEXT_FOLDERS = ['app', '../../server/src/migrations'];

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

describe('the self-hosted font', () => {
  const fontRanges = readFontRanges();

  it.each(TEXT_FOLDERS)('has every character used in %s', (folder) => {
    const missingCharacters = [...new Set(readSourceText(folder))].filter(
      (character) => !/\s/.test(character) && !isInFont(character),
    );
    expect(missingCharacters).toEqual([]);
  });

  function isInFont(character: string): boolean {
    const codePoint = character.codePointAt(0) ?? 0;
    return fontRanges.some(
      ([first, last]) => first <= codePoint && codePoint <= last,
    );
  }
});

function readFontRanges(): [first: number, last: number][] {
  const declaration = stylesheet.match(/unicode-range:([^;]*);/)?.[1] ?? '';
  return Array.from(
    declaration.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi),
    ([, first, last = first]) => [parseInt(first, 16), parseInt(last, 16)],
  );
}

function readSourceText(folder: string): string {
  const folderPath = resolve(__dirname, folder);
  return readdirSync(folderPath, { encoding: 'utf8', recursive: true })
    .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'))
    .map((path) => readFileSync(join(folderPath, path), 'utf8'))
    .join('');
}
