import { RenderMode, ServerRoute } from '@angular/ssr';
import { WORK_VIEWS } from './features/work/work-views';

export const serverRoutes: ServerRoute[] = [
  // Pages showing projects render per request, so an edit is live without a deploy.
  { path: '', renderMode: RenderMode.Server },
  ...WORK_VIEWS.map((view): ServerRoute => ({
    path: view.path.slice(1),
    renderMode: RenderMode.Server,
  })),
  { path: 'work/:slug', renderMode: RenderMode.Server },
  { path: 'about', renderMode: RenderMode.Prerender },
  { path: 'resume', renderMode: RenderMode.Prerender },
  { path: 'community', renderMode: RenderMode.Prerender },
  { path: 'contact', renderMode: RenderMode.Prerender },
  // Signed-in pages: never prerendered, and nothing for a crawler to render.
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  // Per request, because a prerendered page can only be served with a 200.
  { path: '**', renderMode: RenderMode.Server, status: 404 },
];
