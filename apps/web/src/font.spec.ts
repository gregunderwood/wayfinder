import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readWoff2CodePoints } from './testing/woff2-code-points';

const TEXT_SOURCES = ['index.html', 'app', '../../server/src/migrations'];

const stylesheet = readFileSync(resolve(__dirname, 'styles.scss'), 'utf8');
const fontFace =
  stylesheet.match(/@font-face \{\s*font-family: Manrope;[^}]*\}/)?.[0] ?? '';
const declaredCodePoints = readDeclaredCodePoints();

describe('the self-hosted font', () => {
  it('holds exactly the characters its unicode-range declares', () => {
    const fontPath = fontFace.match(/url\('([^']+)'\)/)?.[1] ?? '';
    const font = readFileSync(join(__dirname, '../public', fontPath));
    expect(readWoff2CodePoints(font)).toEqual(declaredCodePoints);
  });

  it.each(TEXT_SOURCES)('has every character used in %s', (source) => {
    const missingCharacters = [...new Set(readSourceText(source))].filter(
      (character) => !/\s/.test(character) && !isDeclared(character),
    );
    expect(missingCharacters).toEqual([]);
  });
});

function readDeclaredCodePoints(): number[] {
  const unicodeRange = fontFace.match(/unicode-range:([^;]*);/)?.[1] ?? '';
  return Array.from(
    unicodeRange.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi),
    ([, first, last = first]) =>
      listInclusive(parseInt(first, 16), parseInt(last, 16)),
  ).flat();
}

function listInclusive(first: number, last: number): number[] {
  return Array.from(
    { length: last - first + 1 },
    (_, offset) => first + offset,
  );
}

function isDeclared(character: string): boolean {
  return declaredCodePoints.includes(character.codePointAt(0) ?? 0);
}

function readSourceText(source: string): string {
  const sourcePath = resolve(__dirname, source);
  if (statSync(sourcePath).isFile()) {
    return readFileSync(sourcePath, 'utf8');
  }
  return readdirSync(sourcePath, { encoding: 'utf8', recursive: true })
    .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'))
    .map((path) => readFileSync(join(sourcePath, path), 'utf8'))
    .join('');
}
