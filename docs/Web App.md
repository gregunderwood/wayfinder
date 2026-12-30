# Web App

## What it is

`apps/web`: Angular 20, standalone, SSR + prerender. Selector prefix `wf-`. Serves the public site
and, under `/admin`, the CMS.

## Key files

- [../apps/web/src/app/app.routes.ts](../apps/web/src/app/app.routes.ts) — route table
- [../apps/web/src/app/app.routes.server.ts](../apps/web/src/app/app.routes.server.ts) — render mode per route
- [../apps/web/src/server.ts](../apps/web/src/server.ts) — Express SSR host

## How it works

### Layout

```
core/      site.config.ts (identity + SITE_URL), seo.service.ts, structured-data.ts, sitemap.ts, markdown.ts,
           api.service.ts + api-error.interceptor.ts (the API seam), auth/ (admin session and guard)
content/   hardcoded services, skills, résumé and community page — typed against @wayfinder/domain where the CMS will serve them
features/  home, about, work (list + detail), resume, community, contact, not-found; admin/ (login, shell, projects, messages), lazy-loaded
shared/    project-card, skill-matrix, brand-mark + landscape (the card's artwork as SVG), form.scss (fields and errors)
```

Zoneless (`provideZonelessChangeDetection`), every component `OnPush`, every route lazy-loaded.
Styling is one hand-written `styles.scss` of tokens and a few shared classes; component `styles:`
hold only what is specific to that component. Print styles make `/resume` a usable PDF.

### The look

The site matches the printed Underwood Styles business card. `styles.scss` holds one palette per
side: `card-front` (deep green on cream) is light mode, and `card-back` (cream on deep green) is
dark mode. The `.card-back` class puts the dark palette on one region in either mode, which is how
the footer is the back of the card. Both palettes define the same tokens, and `styles.spec.ts`
fails a text pair under 4.5:1 or a control outline under 3:1. Never commit the card's own image
files: they carry private contact details.

The typeface is Manrope, self-hosted from `public/fonts` under the SIL Open Font License, which is
beside it. It is one variable file (weights 400–700, Latin), preloaded, with `font-display: swap`
and an Arial fallback matched to its metrics, so text is readable at once and does not jump. It
was cut from the Google Fonts release with `fonttools`: `pyftsubset` for the characters and
`varLib.instancer` for the weights. The `unicode-range` beside it in `styles.scss` lists exactly
the characters in the file: cut from that list next time, adding to it. `font.spec.ts` fails when
the list and the file differ, or when the site's source or the seeded projects use a character
outside it.

### Routes

Public: `/` · `/about` · `/work` · `/work/professional` · `/work/volunteer` · `/work/personal` · `/work/:slug` · `/blog` · `/blog/:slug` · `/blog/tag/:tag` ·
`/testimonials` · `/contact` · `/resume` · `/community`. Admin: `/admin/login`, then `/admin/*` behind
`adminGuard`; all `RenderMode.Client`, `noindex` by meta tag and Caddy's `X-Robots-Tag`
(not `robots.txt`, which would hide the `noindex`). The design is in [CMS.md § 3.3 Admin UI](CMS.md#33-admin-ui).
Signed in, public pages show a signed-in bar and project pages an edit link; signed out, the footer
links to sign-in. Both are client-only, so prerendered HTML is the same for everyone
([CMS.md § 3.4](CMS.md#34-admin-shortcuts-on-the-public-site)).

### Rendering

`app.routes.server.ts` sets each route's mode. `/`, `/work`, its views and `/work/:slug` show projects, so
they render per request from the API; `/about`, `/resume`, `/community` and `/contact` are prerendered at build time. Route
resolvers load the data as a `PageData` and set the status through `RESPONSE_INIT`: an unknown
project slug answers a real **404**, and the API unreachable a **503** with `Retry-After`. During
SSR, `InternalApiBackend` sends `/api` calls straight to the API container, and the transfer cache
hands the responses to the browser. Unknown paths answer 404 through the catch-all route.
`/sitemap.xml` is served by the Express host in `server.ts`, built from `GET /api/projects`. The
design is in [CMS.md § 3.5](CMS.md#35-public-pages-from-the-api).

The SSR host only renders for hosts in `security.allowedHosts` (`project.json`); any other `Host`
header gets a 400 (Angular's SSRF guard). Override per environment with `NG_ALLOWED_HOSTS`.

### The community meeting

`content/community.ts` holds the meeting and its date. The home page decides on the server
whether that day has ended in Pacific time, and hands the answer to the browser. The prerendered
`/community` always announces the meeting, and the browser drops it afterwards.

### SEO

One `seo.service.ts` sets title, description, canonical, Open Graph and JSON-LD per route. Every
absolute URL derives from a single `APP_URL` (production: `https://underwoodstyles.ca`), so
nothing else hardcodes the host.

## Patterns to follow

### ❌ Don't publish an email address

People write through `/contact`; link to `CONTACT_PATH`. `no-email-address.spec.ts` fails on an
address in the site's source, and the end-to-end suite on one in a rendered page.

### ✅ Errors are handled in exactly one interceptor

### ✅ Strictly typed reactive forms — no `ngModel`

### ❌ Don't touch browser globals outside `isPlatformBrowser` / `afterNextRender`

Prerender runs in Node; a bare `window` access fails the build.

### ❌ No icon font

Inline SVG only. An icon font is a render-blocking request for a handful of glyphs.

## Pitfalls

- **A new host (staging, a preview URL) silently loses SSR** until it is in `allowedHosts` or
  `NG_ALLOWED_HOSTS` — in Angular 20 it falls back to client rendering with only a log line.
- **`nx serve web --host=<x>` allows only `<x>`.** In dev the allow-list is rebuilt from the serve
  `host` (plus any serve `allowedHosts`), ignoring the build's list, so `--host=0.0.0.0` makes
  `localhost` answer 400. To reach the dev server from another device, add that host to the
  serve target's `allowedHosts`.
- **Behind a proxy, untrusted `X-Forwarded-*` headers make Angular fall back to client-side
  rendering** — every 404 becomes a 200, with only a log line. `server.ts` trusts them because
  Caddy is the only ingress; if anything else ever fronts the app, revisit that. The CI
  container job asserts the 404 through Caddy so this cannot regress silently.
- **Files in `public/` are cached for a year under a fixed name.** Rename the font file when it
  changes, in `styles.scss` and the preload in `index.html`, or returning visitors keep the old one.
- **Taglines double as meta descriptions.** `content.spec.ts` fails one over 160 characters.

## When to update this file

- A route or render mode changes
- A new cross-cutting service is added to `core/`
