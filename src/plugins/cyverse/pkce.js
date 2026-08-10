// PKCE (RFC 7636) helpers, S256 only -- this plugin is a public OAuth client
// with no backend, so PKCE stands in for a client secret.

function base64url(bytes) {
    let str = ''
    for (const b of bytes) str += String.fromCharCode(b)
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function randomString(len = 64) {
    const bytes = new Uint8Array(len)
    crypto.getRandomValues(bytes)
    return base64url(bytes).slice(0, len)
}

export async function codeChallengeS256(verifier) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
    return base64url(new Uint8Array(digest))
}
