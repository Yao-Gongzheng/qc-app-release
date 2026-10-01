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
  plugins/           optional data-source plugins -- see below
```

## Data-source plugins

The Upload page can optionally offer ways to pull the three input files from
somewhere other than your local disk. This is a small plugin system so the
base app has no hard dependency on any particular source:

- Every subfolder of `src/plugins/` with an `index.js` is auto-discovered at
  build time (`import.meta.glob('./plugins/*/index.js')`, used in `main.js`
  and `src/views/UploadView.vue`) -- the core app never imports a plugin by
  name.
- A plugin's `index.js` exports `{ id, label, enabled, BrowserModal,
  handleRedirect? }`. Setting `enabled: false` (or deleting the plugin's
  directory entirely) removes it with no other file needing to change --
  the "Load from X" button and its line in "How to use" both disappear.

### CyVerse plugin (`src/plugins/cyverse/`)

Lets a signed-in CyVerse user browse their Data Store and load the three CSV
files straight into the app -- no local download/upload round-trip needed.
It auto-detects a `qc_input/` folder produced by the companion CyVerse
pipeline App by looking for `raw_counts.csv` / `cpm_tmm.csv` /
`metadata.csv` and pre-assigns them.

**To disable:** set `enabled: false` in `src/plugins/cyverse/index.js`, or
delete the `src/plugins/cyverse/` directory.

**To enable on a new deployment, you need:**

1. A CyVerse OAuth client registered as a **public client with PKCE** (not
   confidential -- this is a static SPA with no backend to hold a secret).
   Ask CyVerse support to register one; they'll need:
   - the base URL(s) you'll deploy to (e.g. `https://your-domain/your-path/dist/`)
   - a redirect URI -- in practice the same base URL works (the app is
     hash-routed, so the OAuth redirect lands on the base URL with a query
     string, and the app takes it from there)
   - confirmation it should be a **public client**, not confidential
2. They'll give back a `client_id` (in Keycloak's `keycloak.json` adapter
   format this is the `resource` field). Put it in
   `src/plugins/cyverse/auth.js`:
   ```js
   const CLIENT_ID = 'your-client-id-here'
   ```
3. Redeploy. Nothing else needs configuring -- the realm, auth server, and
   Terrain API base URL are CyVerse's fixed public endpoints, already set in
   `auth.js` / `terrain.js`.

**Starting folder (optional, no rebuild needed).** By default the file
picker opens in the signed-in user's home folder. To open somewhere else
first, put a `cyverse-config.json` next to the built `index.html` (i.e. in
`dist/`). The build ships a template, `dist/cyverse-config.example.json`:
```sh
cp dist/cyverse-config.example.json dist/cyverse-config.json
```
```json
{ "defaultFolder": "/iplant/home/shared/SkinPPG/cyverse_app" }
```
The file is read when the page loads (not baked into the build), so edits
take effect on the next page reload. Rebuilding doesn't delete it (`emptyOutDir: false` in
`vite.config.js`). If the folder doesn't exist or the user can't read it,
the picker says so and falls back to their home folder. With no file (or
when `index.html` is opened directly from disk), it behaves as before.

**Requires HTTPS (or `http://localhost`).** The PKCE login flow uses
`crypto.subtle`, which browsers only expose in a secure context. Over plain
HTTP from anything other than `localhost`, the sign-in button will silently
do nothing. This only affects ad hoc testing (e.g. hitting a dev server by
its bare IP address) -- a normal HTTPS deployment is unaffected.

**What it does and doesn't touch:** tokens live only in `sessionStorage`
(cleared when the tab closes) and are never written anywhere else. "Sign
out" in the CyVerse modal only forgets the app's own copy of the token --
it does not log you out of CyVerse elsewhere or touch your browser's
CyVerse SSO session/cookies.
