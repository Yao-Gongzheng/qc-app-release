// CyVerse login via OAuth2 Authorization Code + PKCE against Keycloak.
// Public client (no secret) -- registered with CyVerse as client_id "cip-net".
import { randomString, codeChallengeS256 } from './pkce'

const AUTH_SERVER = 'https://kc.cyverse.org/auth'
const REALM = 'CyVerse'
const CLIENT_ID = 'cip-net'
const AUTHORIZE_URL = `${AUTH_SERVER}/realms/${REALM}/protocol/openid-connect/auth`
const TOKEN_URL = `${AUTH_SERVER}/realms/${REALM}/protocol/openid-connect/token`

const SS_VERIFIER = 'cyverse_pkce_verifier'
const SS_STATE = 'cyverse_pkce_state'
const SS_RETURN_HASH = 'cyverse_return_hash'
const SS_TOKENS = 'cyverse_tokens'
const SS_REOPEN = 'cyverse_reopen_browser'
const SS_LOGIN_ERROR = 'cyverse_login_error'

// Set when this page load is the return leg of a login redirect.
let returnedFromLogin = false

function redirectUri() {
    // Must exactly match what's registered with CyVerse -- strip query/hash.
    return window.location.origin + window.location.pathname
}

function loadTokens() {
    try {
        const raw = sessionStorage.getItem(SS_TOKENS)
        return raw ? JSON.parse(raw) : null
    } catch (e) {
        return null
    }
}

function saveTokens(t) {
    sessionStorage.setItem(SS_TOKENS, JSON.stringify(t))
}

export function isLoggedIn() {
    return !!loadTokens()
}

export function currentUsername() {
    const t = loadTokens()
    if (!t) return null
    try {
        const payload = JSON.parse(atob(t.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
        return payload.preferred_username || null
    } catch (e) {
        return null
    }
}

export async function login() {
    const verifier = randomString(64)
    const state = randomString(32)
    sessionStorage.setItem(SS_VERIFIER, verifier)
    sessionStorage.setItem(SS_STATE, state)
    // So we can restore whatever hash route the user was on after the redirect round-trip.
    sessionStorage.setItem(SS_RETURN_HASH, window.location.hash || '#/upload')
    // The redirect reloads the page and closes the browser modal; this asks
    // the core app to reopen it once we're back (see consumeReopenRequest).
    sessionStorage.setItem(SS_REOPEN, '1')

    const challenge = await codeChallengeS256(verifier)
    const params = new URLSearchParams({
        client_id: CLIENT_ID,
        response_type: 'code',
        scope: 'openid',
        redirect_uri: redirectUri(),
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
    })
    window.location.href = `${AUTHORIZE_URL}?${params.toString()}`
}

export function logout() {
    sessionStorage.removeItem(SS_TOKENS)
}

// Called once at app startup (see index.js's handleRedirect). If the URL
// carries an OAuth callback (?code=...&state=...), completes the token
// exchange and strips those params from the address bar so hash routing
// isn't disturbed. A no-op when there's no callback in progress.
export async function handleRedirectCallback() {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    if (!code) return
    returnedFromLogin = true

    const expectedState = sessionStorage.getItem(SS_STATE)
    const verifier = sessionStorage.getItem(SS_VERIFIER)
    sessionStorage.removeItem(SS_STATE)
    sessionStorage.removeItem(SS_VERIFIER)

    // Scrub the query string even on failure, so a reload doesn't replay the code.
    const returnHash = sessionStorage.getItem(SS_RETURN_HASH) || '#/upload'
    sessionStorage.removeItem(SS_RETURN_HASH)
    window.history.replaceState(null, '', window.location.pathname + returnHash)

    if (!verifier || !state || state !== expectedState) {
        console.error('CyVerse login: state mismatch or missing verifier, aborting token exchange.')
        sessionStorage.setItem(SS_LOGIN_ERROR, 'Sign-in did not complete (state mismatch). Please try again.')
        return
    }

    const body = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CLIENT_ID,
        code,
        redirect_uri: redirectUri(),
        code_verifier: verifier,
    })
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    })
    if (!res.ok) {
        console.error('CyVerse login: token exchange failed', await res.text())
        sessionStorage.setItem(SS_LOGIN_ERROR, `Sign-in failed: token exchange returned HTTP ${res.status}.`)
        return
    }
    saveTokens({ ...(await res.json()), obtained_at: Date.now() })
}

// True once, right after returning from a login redirect -- the core app
// uses it to reopen the browser modal the user was in before signing in.
export function consumeReopenRequest() {
    // Only honoured on the actual return from CyVerse, so a sign-in the user
    // backed out of doesn't pop the modal open on some later visit.
    const v = sessionStorage.getItem(SS_REOPEN)
    sessionStorage.removeItem(SS_REOPEN)
    const reopen = !!v && returnedFromLogin
    returnedFromLogin = false
    return reopen
}

// Error from the last redirect callback, if any (read once, then cleared).
export function consumeLoginError() {
    const v = sessionStorage.getItem(SS_LOGIN_ERROR)
    sessionStorage.removeItem(SS_LOGIN_ERROR)
    return v || ''
}

async function refresh() {
    const t = loadTokens()
    if (!t || !t.refresh_token) return null
    const body = new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: CLIENT_ID,
        refresh_token: t.refresh_token,
    })
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    })
    if (!res.ok) {
        sessionStorage.removeItem(SS_TOKENS)
        return null
    }
    const tokens = await res.json()
    saveTokens({ ...tokens, obtained_at: Date.now() })
    return tokens
}

// Returns a valid access token, refreshing first if it's expired or about to be.
export async function getAccessToken() {
    let t = loadTokens()
    if (!t) return null
    const ageSeconds = (Date.now() - t.obtained_at) / 1000
    if (ageSeconds > t.expires_in - 30) {
        t = await refresh()
    }
    return t ? t.access_token : null
}
