import { WORK_VIEWS } from '../features/work/work-views';
import { absoluteUrl } from './site.config';

export function listSitemapPaths(projectSlugs: string[]): string[] {
  return [
    '/',
    ...WORK_VIEWS.map((view) => view.path),
    ...projectSlugs.map((slug) => `/work/${slug}`),
    '/about',
    '/resume',
    '/community',
    '/contact',
  ];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSitemap(paths: string[]): string {
  const urlEntries = paths
    .map((path) => `  <url><loc>${escapeXml(absoluteUrl(path))}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
}
