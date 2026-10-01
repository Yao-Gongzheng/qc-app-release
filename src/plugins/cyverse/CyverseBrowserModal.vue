<script setup>
import { ref, computed, watch } from 'vue'
import { isLoggedIn, login, logout, currentUsername, consumeLoginError } from './auth'
import { listDirectory, readTextFile } from './terrain'
import { loadConfig } from './config'

const props = defineProps({ visible: Boolean })
const emit = defineEmits(['close', 'loaded'])

// The pipeline's CyVerse App always writes these fixed filenames into a
// qc_input/ folder, so a folder is auto-recognized rather than requiring
// the user to hunt for each file individually.
const EXPECTED = { raw: 'raw_counts.csv', cpm: 'cpm_tmm.csv', meta: 'metadata.csv' }

const loggedIn = ref(isLoggedIn())
const username = ref(currentUsername())
const path = ref('')
const entries = ref({ folders: [], files: [] })
const selected = ref({ raw: null, cpm: null, meta: null })
const busy = ref(false)
const error = ref(consumeLoginError())

function signOut() {
    logout()
    loggedIn.value = false
    username.value = null
    path.value = ''
    entries.value = { folders: [], files: [] }
}

// Mirrors the shortcuts in CyVerse's own Discovery Environment sidebar.
// /iplant/home/shared is the real path -- the Terrain API itself reports
// its display label as "Community Data", which is what the DE shows.
const shortcuts = computed(() => [
    { label: username.value || 'Home', path: username.value ? `/iplant/home/${username.value}` : null },
    { label: 'Shared With Me', path: '/iplant/home' },
    { label: 'Community Data', path: '/iplant/home/shared' },
].filter(s => s.path))

function toggleSelect(key, f) {
    if (selected.value[key] && selected.value[key].path === f.path) {
        selected.value[key] = null
        return
    }
    // A single file can't be more than one role -- clear it from wherever
    // else it's currently assigned before giving it this one.
    for (const k of Object.keys(selected.value)) {
        if (selected.value[k] && selected.value[k].path === f.path) selected.value[k] = null
    }
    selected.value[key] = f
}

// Returns whether the folder could be listed, so openInitial can fall back.
async function open(p) {
    busy.value = true
    error.value = ''
    try {
        const d = await listDirectory(p)
        path.value = d.path
        entries.value = { folders: d.folders, files: d.files }
        for (const key of Object.keys(EXPECTED)) {
            selected.value[key] = d.files.find(f => f.label === EXPECTED[key]) || null
        }
        return true
    } catch (e) {
        error.value = e.message
        return false
    } finally {
        busy.value = false
    }
}

const homeFolder = () => (username.value ? `/iplant/home/${username.value}` : '/iplant/home/shared')

// Starts in the deployment's configured defaultFolder (cyverse-config.json),
// or the user's home if none is set or it can't be opened (missing, or no
// permission) -- in which case the reason is shown above the listing.
async function openInitial() {
    busy.value = true
    const { defaultFolder } = await loadConfig()
    busy.value = false
    if (defaultFolder && (await open(defaultFolder))) return
    const why = error.value
    await open(homeFolder())
    if (why && !error.value) error.value = `Could not open the default folder ${defaultFolder} (${why}); showing your home folder instead.`
}

function up() {
    if (!path.value) return
    const parts = path.value.replace(/\/$/, '').split('/')
    parts.pop()
    const parent = parts.join('/')
    // Don't let this walk above the iplant zone root -- an absolute "/" or
    // "/iplant" isn't a real, browsable collection and trips a Terrain
    // validation error rather than a normal empty/permission-denied result.
    if (!parent || parent === '/iplant') return
    open(parent)
}

watch(
    () => props.visible,
    v => {
        loggedIn.value = isLoggedIn()
        username.value = currentUsername()
        if (v && loggedIn.value && !path.value) {
            openInitial()
        }
    },
    // The parent mounts this component with v-if, so `visible` is already
    // true from the very first render -- there's no false->true transition
    // for the watcher to observe unless we ask it to also run immediately.
    { immediate: true }
)

async function doLogin() {
    error.value = ''
    try {
        // Redirects the page on success, so nothing runs after this in the
        // happy path -- but PKCE needs crypto.subtle, which browsers only
        // expose in a secure context (HTTPS, or http://localhost). Testing
        // over plain http://<public-ip> throws here; the real HTTPS
        // deployment is unaffected.
        await login()
    } catch (e) {
        error.value = (e && e.message) || String(e)
    }
}

const canLoad = computed(() => selected.value.raw && selected.value.cpm && selected.value.meta)

async function loadSelected() {
    busy.value = true
    error.value = ''
    try {
        const [raw, cpm, meta] = await Promise.all([
            readTextFile(selected.value.raw.path),
            readTextFile(selected.value.cpm.path),
            readTextFile(selected.value.meta.path),
        ])
        emit('loaded', { raw, cpm, meta })
    } catch (e) {
        error.value = e.message
    } finally {
        busy.value = false
    }
}
</script>

<template>
    <div v-if="visible" class="cv-backdrop" @click.self="$emit('close')">
        <div class="cv-modal">
            <h3>Load from CyVerse Data Store</h3>

            <div v-if="!loggedIn" class="cv-login">
                <p>Sign in with your CyVerse account to browse the Data Store.</p>
                <button class="btn" @click="doLogin">Sign in with CyVerse</button>
                <button class="btn ghost" style="margin-left: 8px" @click="$emit('close')">Cancel</button>
                <div v-if="error" class="cv-err">{{ error }}</div>
            </div>

            <div v-else>
                <div class="cv-who">
                    Signed in as&nbsp;<b>{{ username || '(username unknown -- token could not be decoded)' }}</b>
                    <button class="btn ghost small" style="margin-left: 8px" @click="signOut">Sign out</button>
                </div>

                <div class="cv-shortcuts">
                    <button v-for="s in shortcuts" :key="s.path" class="btn ghost small" :disabled="busy"
                        @click="open(s.path)">{{ s.label }}</button>
                </div>

                <div class="cv-path-row">
                    <button class="btn ghost small" @click="up" :disabled="busy">↑ Up</button>
                    <code>{{ path || '(none loaded yet)' }}</code>
                </div>

                <div v-if="error" class="cv-err">{{ error }}</div>

                <div class="cv-browser" v-if="!busy">
                    <div v-for="f in entries.folders" :key="f.path" class="cv-entry cv-folder" @click="open(f.path)">
                        📁 {{ f.label }}
                    </div>
                    <div v-for="f in entries.files" :key="f.path" class="cv-entry">
                        📄 {{ f.label }}
                        <span class="cv-assign">
                            <button v-for="key in ['raw', 'cpm', 'meta']" :key="key"
                                :class="['cv-tag', { active: selected[key] && selected[key].path === f.path }]"
                                @click="toggleSelect(key, f)">{{ key }}</button>
                        </span>
                    </div>
                    <div v-if="!entries.folders.length && !entries.files.length" class="cv-empty">Empty folder.</div>
                </div>
                <div v-else class="cv-loading">
                    <span class="cv-spinner"></span>
                    Loading…
                </div>

                <div class="cv-picked">
                    <div>raw counts: {{ selected.raw ? selected.raw.label : '—' }}</div>
                    <div>cpm-tmm: {{ selected.cpm ? selected.cpm.label : '—' }}</div>
                    <div>metadata: {{ selected.meta ? selected.meta.label : '—' }}</div>
                </div>

                <div class="cv-actions">
                    <button class="btn" :disabled="!canLoad || busy" @click="loadSelected">Load these files</button>
                    <button class="btn ghost" style="margin-left: 8px" @click="$emit('close')">Cancel</button>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.cv-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, .4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
}

.cv-modal {
    background: #fff;
    border-radius: 10px;
    padding: 20px;
    width: 560px;
    max-width: 92vw;
    max-height: 80vh;
    overflow-y: auto;
}

.cv-who {
    display: flex;
    align-items: center;
    font-size: 12.5px;
    color: #3d4757;
    margin-bottom: 10px;
}

.cv-shortcuts {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
    flex-wrap: wrap;
}

.cv-path-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
    font-size: 12px;
}

.cv-browser {
    border: 1px solid var(--line);
    border-radius: 6px;
    max-height: 260px;
    overflow-y: auto;
}

.cv-entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    font-size: 13px;
    border-bottom: 1px solid var(--line);
}

.cv-entry:last-child {
    border-bottom: none;
}

.cv-folder {
    cursor: pointer;
}

.cv-folder:hover {
    background: #f4f6f9;
}

.cv-tag {
    font-size: 10px;
    padding: 2px 6px;
    margin-left: 4px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: #fff;
    cursor: pointer;
}

.cv-tag.active {
    background: var(--accent2);
    color: #fff;
    border-color: var(--accent2);
}

.cv-picked {
    margin-top: 10px;
    font-size: 12px;
    color: #3d4757;
}

.cv-actions {
    margin-top: 14px;
}

.cv-err {
    color: #d64545;
    font-size: 12px;
    margin-bottom: 8px;
}

.cv-empty {
    padding: 10px;
    font-size: 12px;
    color: #8a94a3;
}

.cv-loading {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 16px 10px;
    font-size: 12.5px;
    color: var(--accent2);
    font-weight: 600;
}

.cv-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid color-mix(in srgb, var(--accent2) 25%, transparent);
    border-top-color: var(--accent2);
    border-radius: 50%;
    animation: cv-spin 0.7s linear infinite;
    flex: none;
}

@keyframes cv-spin {
    to {
        transform: rotate(360deg);
    }
}
</style>
