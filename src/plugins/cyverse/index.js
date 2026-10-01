// Plugin entry point. This is the only file the core app knows about --
// see UploadView.vue's plugin discovery via import.meta.glob('../plugins/*/index.js').
// To disable this plugin: flip `enabled` to false, or delete this directory.
import CyverseBrowserModal from './CyverseBrowserModal.vue'
import { handleRedirectCallback, isLoggedIn, currentUsername, consumeReopenRequest } from './auth'
import { uploadFile } from './terrain'

export default {
    id: 'cyverse',
    label: 'CyVerse',
    enabled: true,
    // Rendered as a modal by the core app; see CyverseBrowserModal.vue's
    // props/emits contract (visible / close / loaded).
    BrowserModal: CyverseBrowserModal,
    // Called once at app startup (see main.js) so an OAuth redirect callback
    // can complete before the router settles. No-op if none is in progress.
    handleRedirect: handleRedirectCallback,
    // Lets the core app offer "save to <plugin.label>" only when it's
    // actually meaningful (signed in) and possible (saveFile implemented).
    isConnected: isLoggedIn,
    // Who's signed in, for the core app's "Signed in as ..." note.
    connectedAs: currentUsername,
    // True once after a login redirect, so the core app can reopen
    // BrowserModal instead of dropping the user back on the bare page.
    shouldReopen: consumeReopenRequest,
    // (filename, blob) => Promise -- saves into the signed-in user's
    // CyVerse home folder.
    saveFile: async (filename, blob) => {
        const u = currentUsername()
        if (!u) throw new Error('Could not determine your CyVerse username.')
        return uploadFile(`/iplant/home/${u}`, filename, blob)
    },
}
