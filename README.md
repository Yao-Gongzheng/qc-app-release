# CIP-Net Bulk RNA-seq QC — Deployment

A Vue 3 + Vite single-page app. This document covers how to build and deploy it.

## Requirements

- **Node.js 18 or newer** (includes `npm`).

## Install

From this folder:

```bash
npm install
```

## Run locally (development)

```bash
npm run dev
```

Vite prints a local URL (default `http://localhost:5173`). Hot reload is on.

## Build for production

```bash
npm run build
```

This writes a single self-contained file to **`dist/index.html`** (about 10 MB, everything inlined —
no separate JS, CSS, or asset files). Preview the built output with:

```bash
npm run preview
```

## Deploy

- **Static host**: upload the
  contents of `dist/`. The build uses a **relative base path**, so it works from a subfolder
  (e.g. `https://example.org/tools/qc/`) with no extra configuration.
- **Single file**: because the build inlines everything, `dist/index.html` also works on its own —
  copy just that one file, or open it directly.
- **Routing**: the app uses hash-based routing (URLs like `#/overview`), so the server needs **no
  rewrite rules**.

### Network note

The app runs entirely in the browser. One feature — computing quality checks from uploaded data —
uses WebR (R compiled to WebAssembly) and **downloads the R runtime from a CDN on first use**, so it
needs a network connection the first time that feature is used. Everything else works offline once
the page has loaded.

## Configuration

`vite.config.js` holds the build settings:

- `base: './'` — relative asset paths (keep this for subfolder deploys).
- `viteSingleFile()` — produces the single-file output above.

To serve from a fixed absolute path instead of a relative one, change `base` accordingly and rebuild.

## Folder contents

```
index.html           app entry
package.json         dependencies and scripts
vite.config.js       build configuration
public/              static assets copied as-is (favicon)
src/                 application source
  main.js, App.vue, router.js, store.js, style.css
  views/             one file per page
  webr/pipeline.js   the R pipeline the browser runs
  data/example.js    the built-in example dataset (compressed)
```
