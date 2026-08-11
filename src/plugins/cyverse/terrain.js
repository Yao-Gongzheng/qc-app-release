// Thin wrapper around CyVerse's Terrain API for the bits this plugin needs:
// listing a Data Store folder and reading a text file out of it.
import { getAccessToken } from './auth'

const TERRAIN = 'https://de.cyverse.org/terrain'

async function authFetch(url, opts = {}) {
    const token = await getAccessToken()
    if (!token) throw new Error('Not signed in to CyVerse.')
    const headers = { ...(opts.headers || {}), Authorization: `Bearer ${token}` }
    const res = await fetch(url, { ...opts, headers })
    if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(`CyVerse API error (${res.status}): ${text.slice(0, 300)}`)
    }
    return res
}

// Lists a Data Store folder.
export async function listDirectory(path) {
    const params = new URLSearchParams({ path, limit: '1000' })
    const res = await authFetch(`${TERRAIN}/secured/filesystem/paged-directory?${params}`)
    const d = await res.json()
    return {
        path: d.path,
        folders: (d.folders || []).map(f => ({ label: f.label, path: f.path })),
        files: (d.files || []).map(f => ({ label: f.label, path: f.path, size: f['file-size'] })),
    }
}

// Reads a whole text file via the chunked read-chunk endpoint. Deliberately
// not using /secured/fileio/download -- testing against the live API found
// it returning truncated/empty bodies for some files despite correct
// metadata, while read-chunk was reliable for the same files.
export async function readTextFile(path, { chunkSize = 4 * 1024 * 1024 } = {}) {
    const encoder = new TextEncoder()
    let position = 0
    let text = ''
    while (true) {
        const res = await authFetch(`${TERRAIN}/secured/filesystem/read-chunk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path, position, 'chunk-size': chunkSize }),
        })
        const d = await res.json()
        text += d.chunk
        const fileSize = Number(d['file-size'])
        // Advance by byte length, not JS string length -- read-chunk's
        // `position` is a byte offset, and those only match for pure ASCII.
        position += encoder.encode(d.chunk).length
        if (position >= fileSize || d.chunk.length === 0) break
    }
    return text
}

// Uploads a file (as a Blob) into a Data Store folder, keeping `filename`.
// `destDir` must already exist -- this doesn't create folders.
export async function uploadFile(destDir, filename, blob) {
    const token = await getAccessToken()
    if (!token) throw new Error('Not signed in to CyVerse.')
    const form = new FormData()
    form.append('file', blob, filename)
    const params = new URLSearchParams({ dest: destDir })
    const res = await fetch(`${TERRAIN}/secured/fileio/upload?${params}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }, // no Content-Type -- browser sets the multipart boundary
        body: form,
    })
    if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(`CyVerse upload failed (${res.status}): ${text.slice(0, 300)}`)
    }
    return (await res.json()).file
}
