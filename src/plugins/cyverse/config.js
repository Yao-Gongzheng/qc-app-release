// Per-deployment settings, read at runtime from cyverse-config.json next to
// index.html -- so a server can change them by editing that file, with no
// rebuild. Everything is optional; a missing or unreadable file (including
// when the page is opened from file://) just means the defaults below.
//
//   { "defaultFolder": "/iplant/home/shared/SkinPPG/cyverse_app" }
const DEFAULTS = { defaultFolder: '' }

let configPromise = null

export function loadConfig() {
    if (!configPromise) {
        configPromise = fetch('./cyverse-config.json', { cache: 'no-store' })
            .then(res => (res.ok ? res.json() : {}))
            .catch(() => ({}))
            .then(c => ({ ...DEFAULTS, ...(c && typeof c === 'object' ? c : {}) }))
    }
    return configPromise
}
