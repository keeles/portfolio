# AGENTS.md

Reference notes for future work on this portfolio. Read this before changing layout, typography, or the project index.

## What this is

A static, single-page portfolio for Kyle Eeles. Plain HTML, CSS, and vanilla JS — no framework, bundler, or runtime dependencies. Fonts are self-hosted. Only `site/` is public; the web server's document root must point there, never at the repository root. Asset paths are still root-relative (`/css/…`, `/js/…`, `/fonts/…`, `/images/…`) because they resolve from that document root.

- `site/index.html` — the whole site: header, rolling project index, project panels.
- `site/404.html` — matching not-found page.
- `site/css/style.css` — all styles, tokens, and responsive rules.
- `site/js/main.js` — index rolling, project switching, keyboard, swipe, hash, footer year.
- `site/fonts/` — self-hosted variable fonts plus OFL licenses.
- `site/images/` — favicon and legacy project images.
- `Dockerfile`, `docker-compose.yml`, `nginx/`, `package.json`, and `AGENTS.md` stay at the repository root and are never copied into the web root.
- `dist/` and `node_modules/` are ignored. There is no build artifact to maintain.

## Commands

```bash
npm run serve          # serves site/ on http://localhost:8000
npm run build          # no-op; static site
```

Format and sanity-check before finishing:

```bash
npx --yes prettier@3 --write site/css/style.css site/index.html site/404.html site/js/main.js
node --check site/js/main.js
```

Prettier 3 is the formatting standard. Do not add a bundler, CSS framework, or client-side library for a UI tweak.

## Deployment

There is no required build step. `site/` is the document root. The tracked deployment files are:

- `Dockerfile` — copies `site/` into `/usr/share/nginx/html/` and `nginx/nginx.conf` into `/etc/nginx/conf.d/default.conf`.
- `docker-compose.yml` — builds the image and exposes port `8080`.
- `nginx/nginx.conf` — gzip, cache policy, and custom 404 handling.
- `package.json` — local preview only.

The host is a Raspberry Pi behind a Cloudflare tunnel. Cloudflare terminates TLS and forwards to the container on port `8080`; nginx only listens on port `80` inside the container.

Keep deployment files at the repository root and never serve the repository root. Copy only `site/` into the web root. `src/` is the old location and is no longer used by the image; if it still exists on the server, remove it or point the Dockerfile at it deliberately.

### Nginx notes

`nginx/nginx.conf` is the source of truth. It currently:

- gzips text assets;
- uses `try_files $uri $uri/ =404`, so unknown paths reach the custom 404 page — do not add an SPA fallback to `/index.html`;
- revalidates HTML, CSS, and JS (`no-cache`) because filenames are not fingerprinted;
- caches fonts for a year and images for 30 days.

If you add hashed filenames later, the CSS/JS rule can become `immutable`.

### Minification

Optional and not worth writing back into `site/`:

- Raw CSS + JS is ~30 KB. Minified it is ~19 KB, but gzipped it drops from ~7.7 KB to ~6.1 KB — about 1.6 KB saved over the wire. The three WOFF2 fonts are ~125 KB and already compressed.
- Compression and caching are the real wins, not minification.
- Overwriting source files with minified output during a build makes local development and debugging worse and leaves `site/` in a production-only state.

If minification is still wanted, do it in a Docker build stage so the repository copy of `site/` stays readable:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /site
COPY site/ .
RUN npx --yes esbuild@0.28.2 css/style.css --minify --outfile=css/style.css \
  && npx --yes esbuild@0.28.2 js/main.js --minify --outfile=js/main.js

FROM nginx:1.27-alpine
COPY --from=build /site /usr/share/nginx/html
```

This minifies only the files inside the image; nothing in the repository's `site/` tree changes.

## Design system

Defined at the top of `site/css/style.css` in `:root`. Reuse these tokens instead of hard-coding values.

| Token             | Value                            | Use                          |
| ----------------- | -------------------------------- | ---------------------------- |
| `--bg`            | `#ffffff`                        | Page background              |
| `--bg-subtle`     | `#f4f4f4`                        | Code blocks, notes           |
| `--ink`           | `#0d0d0d`                        | Primary text, active states  |
| `--ink-soft`      | `#333333`                        | Secondary text               |
| `--muted`         | `#6b6b6b`                        | Labels, inactive index       |
| `--line`          | `#e4e4e4`                        | Default rules and borders    |
| `--line-strong`   | `#bdbdbd`                        | Numbers, dividers, scrollbar |
| `--accent`        | `#1a46ff`                        | Links, active numbers, focus |
| `--font-display`  | Inter Tight                      | Headings and titles          |
| `--font-sans`     | Inter                            | Body copy                    |
| `--font-mono`     | JetBrains Mono                   | Labels, tags, numbers        |
| `--row-h`         | `clamp(58px, 8.6vh, 86px)`       | Desktop index row height     |
| `--gutter`        | `clamp(20px, 3.2vw, 48px)`       | Shell padding                |
| `--ease`          | `cubic-bezier(0.22, 1, 0.36, 1)` | Motion                       |
| `--roll-duration` | `480ms`                          | Index roll                   |

Rules to preserve:

- Sans-serif only. The old serif theme is gone — do not reintroduce it.
- Pure white background; blue is the only accent.
- Large type is fixed in pixels, not viewport-scaled. Do not add `clamp()`/`vw`-based heading sizes that keep growing on wide screens.
- Only GitHub and LinkedIn belong in the header social area. No contact form, email form, or Lambda.

### Type scale (fixed px)

| Element                   | Size |
| ------------------------- | ---- |
| Wordmark                  | 27px |
| Eyebrow / “Selected work” | 11px |
| Index item                | 17px |
| Active index item         | 26px |
| Project title             | 60px |
| Project body `h3`         | 25px |
| 404 title                 | 76px |

Responsive overrides:

- `≤1100px`: project title 52px, two-column split narrows.
- `≤700px` height on desktop: project title 50px, active index item 22px, `--row-h` shortens.
- Mobile: project title 44px, index items 17px (active also 17px), 404 title 52px.

Body copy is the exception: `.project-summary` still uses `clamp(1rem, 1.15vw, 1.12rem)`.

## Layout and breakpoints

Desktop uses a fixed shell with no page scroll:

```css
.app {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100dvh;
  overflow: hidden;
}
```

- `.main` is a two-column grid: `minmax(300px, 36%)` for the index, `1fr` for the detail.
- Only `.detail` scrolls internally (`overflow-y: auto`). `.detail-fade` fades the bottom edge while more content exists.
- At `≤1100px` the index column becomes `minmax(260px, 38%)`.

Breakpoints:

| Rule                                       | Effect                                              |
| ------------------------------------------ | --------------------------------------------------- |
| `max-width: 1100px`                        | Narrower split, 52px project title                  |
| `max-height: 700px` and `min-width: 901px` | Compact desktop rows and title                      |
| `(max-width: 900px), (max-height: 620px)`  | Full mobile layout: stacked, tile grid, body scroll |

The JS wheel mode must stay the exact complement of the mobile media query:

```js
// site/js/main.js
"(min-width: 901px) and (min-height: 621px)";
```

If you change one breakpoint, change the other.

## Interaction model

### Desktop project index

- Authored order is captured once in `originalOrder`; it defines the permanent project numbers and the `1`–`N` shortcuts. The DOM order can rotate without changing numbering.
- `rotateListTo()` moves the active item to the top. Two cloned “ghost” lists create a seamless wrap in both directions.
- `.index-viewport` height is set from `count × rowHeight`; the track is translated during a roll.
- Active state is `aria-current="true"` on `.index-link`. JS sets it; CSS styles it.
- Hover must not scale text. Hover only darkens the item and its top border over 450ms.
- The active title is clamped to two lines. It needs `overflow: hidden` plus `padding-bottom: 0.12em` inside the clamp so descenders aren’t clipped. Keep both if you edit it.

### Keyboard

- `J` / `K` — next / previous project (wraps).
- `1`–`9` — jump to that project by authored order.
- `ArrowDown` / `ArrowUp` — cycle projects on desktop when focus is not in a scrollable detail.
- `ArrowUp` / `ArrowDown` / `PageUp` / `PageDown` / `Home` / `End` — scroll the detail when focus is inside it.
- Modifier keys and form fields are ignored.
- `Escape` no longer has special handling (the old mobile dropdown is gone).

### Mobile project selector

- On mobile the index becomes a tile grid above the content: `repeat(auto-fit, minmax(160px, 1fr))`, 8px gap.
- Each tile shows the number and title. The active tile is inverted (black background, white text).
- Selecting a tile switches the panel and scrolls the detail into view.
- The old toggle/dropdown markup and JS are intentionally gone. Do not reintroduce `.index-toggle` or `html.js` gating — the tiles render without JS.
- `.index-hint` (“Swipe to browse ← →”) is mobile-only.

### Swipe

- Attached to `.detail`, mobile only.
- Swipe left → next, swipe right → previous.
- Threshold: ≥60px horizontal, `|dx| ≥ 1.4 × |dy|`, completed in under 900ms.
- Interactive targets (`a`, `button`, `input`, `textarea`, `select`, `pre`) are excluded.
- `.detail` uses `touch-action: pan-y` so vertical scrolling stays native.

### Hash and accessibility

- On load, `#slug` selects a project if it exists; otherwise the first project.
- Changes use `history.replaceState` to update the hash. There is no `hashchange` listener.
- `.project` panels use `hidden`; the active panel is `aria-labelledby` its title.
- `#live-region` announces the selected number and title.
- `#project-count` and `#shortcut-max` are updated from the number of projects.

## Mobile footer and rules

On mobile the shell becomes a flex column with `min-height: 100dvh`, and `.main` grows. That keeps the footer at the bottom of the viewport on short pages while still letting it follow long content.

The footer’s top border is the only divider below the project content. `.project-head` has no bottom border on mobile, and `.index` has no bottom border. Don’t add another rule below the detail.

## Adding or editing a project

A project needs two matching pieces with the same slug.

1. Add an index row inside `#index-list`, in authored order:

```html
<li class="index-item" data-project="my-slug">
  <button
    type="button"
    class="index-link"
    data-project="my-slug"
    aria-controls="panel-my-slug"
  >
    <span class="index-num" aria-hidden="true">06</span>
    <span class="index-title">Project Name</span>
  </button>
</li>
```

2. Add the panel inside `#detail` after the existing `.project` articles:

```html
<article
  class="project"
  data-project="my-slug"
  id="panel-my-slug"
  aria-labelledby="title-my-slug"
  hidden
>
  <header class="project-head">
    <p class="project-kicker">
      <span class="project-num">06</span>
      <span class="project-category">Category</span>
      <span class="project-status">Status</span>
    </p>
    <h2 class="project-title" id="title-my-slug">Project Name</h2>
    <p class="project-summary">One or two sentences.</p>
    <ul class="project-tags" aria-label="Technologies">
      <li>Tag</li>
    </ul>
    <div class="project-links">
      <a
        class="text-link"
        href="https://example.com"
        target="_blank"
        rel="noopener noreferrer"
      >
        GitHub <span aria-hidden="true">↗</span>
      </a>
    </div>
  </header>

  <div class="project-body">
    <p>Longer write-up, optional.</p>
    <h3>Section</h3>
    <p>More detail.</p>
  </div>
</article>
```

Notes:

- The slug must match `data-project`, `aria-controls`, `id`, and `aria-labelledby` patterns.
- Numbering, count, and shortcuts update automatically. The authored number in the markup is only a fallback.
- `.project-body` is optional. Panels without it render as a summary card.
- Optional body patterns already styled: `.project-figure` / `figcaption`, `.note`, `code`, `pre`, and `[data-scroll-cue]`.
- `.project-status` is optional; omit it if there is no meaningful status.

### Project links

Only add a public link when it actually exists and works. A GitHub link belongs in `.project-head` via `.project-links`/`.text-link`, as on the ESP32 project. Several old project URLs are dead — verify before re-adding any.

### Content conventions

- Keep the user’s copy intact unless asked to rewrite it. Make minimal edits.
- The ESP32 write-up is sourced from `https://github.com/keeles/cyclingcomputer` and `ROADMAP.md`. It uses `esp-hal`, not Embassy, and describes early development accurately.
- The other four projects still use short summary copy; expand them only when the user provides real details.
- Prefer plain, specific language over marketing claims.

## Invariants and gotchas

- Keep these IDs and hooks: `#index-viewport`, `#index-track`, `#index-list`, `#detail`, `#live-region`, `#project-count`, `#shortcut-max`, `.project[data-project]`, `.index-link[data-project]`.
- Do not put `id` attributes inside `.index-list`. Ghost clones duplicate the list; duplicated IDs would be invalid. The clone strips the list’s own `id` but not inner IDs.
- Ghost clones only disable `<button>` descendants. Prefer buttons inside the index.
- The active index title relies on `-webkit-line-clamp: 2`; changing `overflow` or removing the bottom padding brings back clipping.
- Desktop `.index` has `overflow: hidden`; the viewport height is controlled by JS. Don’t let rows overflow it.
- The mobile grid depends on overrides: viewport height `auto !important`, track transform `none !important`, ghost lists hidden. Keep those when editing the mobile block.
- All paths are root-relative. Keep `/css/style.css`, `/js/main.js`, `/fonts/…`, and `/images/…` absolute.
- `<noscript>` styles make every panel visible and remove scroll containers. If you change the shell or panel structure, update that block too.
- There is no `.js` class gate anymore. The index is usable without JavaScript.
- Respect `prefers-reduced-motion`; the global rule already shortens animations and disables smooth scrolling.
- `site/404.html` shares `site/css/style.css` and `site/js/main.js`; changes to the footer or shell affect it.

## Verification checklist

Light browser testing is enough; the user prefers to review visuals directly.

1. `npm run serve`, then open `http://localhost:8000/`.
2. Desktop at ~1440×900: no page scroll; only the detail scrolls; index rolls on `J`/`K` and wraps at both ends; `1`–`5` jump correctly.
3. Hover an index item: color darkens, text does not scale.
4. Select ESP32, scroll the detail to the bottom, open the roadmap link.
5. Mobile at ~390×844: tiles wrap into a grid above the content; active tile is inverted; selecting scrolls to the detail; swipe changes projects; footer sits at the bottom.
6. Check `404.html` renders with the footer at the bottom.
7. Disable JavaScript: the index still lists every project and all panels are readable.
8. Run Prettier and `node --check site/js/main.js`.
