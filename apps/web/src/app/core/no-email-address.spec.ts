import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const PUBLISHED_FOLDERS = ['src', 'public'];
const TEXT_FILES = ['.ts', '.html', '.scss', '.svg', '.txt', '.xml', '.json'];
const EMAIL_ADDRESS = /[\w.+-]+@[\w-]+\.[a-z]{2,}/gi;
const INVENTED_DOMAIN = '@example.com';
const FONT_LICENCE = 'manrope-OFL.txt';

describe('the site’s source', () => {
  it('publishes no email address: people write through the contact form', () => {
    const addresses = PUBLISHED_FOLDERS.flatMap(listPublishedFiles).flatMap(
      (file) => findEmailAddresses(readFileSync(file, 'utf8')),
    );

    expect(addresses).toEqual([]);
  });

  it('recognises an address when there is one', () => {
    expect(findEmailAddresses('mailto:someone.real@mail.test')).toEqual([
      'someone.real@mail.test',
    ]);
  });
});

function listPublishedFiles(folder: string): string[] {
  const projectRoot = join(__dirname, '../../..');
  const files = readdirSync(join(projectRoot, folder), {
    recursive: true,
    encoding: 'utf8',
  });
  return files
    .filter((file) => TEXT_FILES.includes(extname(file)))
    .filter(
      (file) => !file.endsWith('.spec.ts') && !file.endsWith(FONT_LICENCE),
    )
    .map((file) => join(projectRoot, folder, file));
}

function findEmailAddresses(text: string): string[] {
  return (text.match(EMAIL_ADDRESS) ?? []).filter(
    (address) => !address.endsWith(INVENTED_DOMAIN),
  );
}
