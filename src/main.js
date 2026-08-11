import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './style.css'

// Optional data-source plugins (e.g. src/plugins/cyverse) get a chance to
// finish an in-flight redirect callback (OAuth, etc.) before the app mounts.
// Generic by design: the core app never imports a specific plugin directly.
const pluginModules = import.meta.glob('./plugins/*/index.js', { eager: true })
const plugins = Object.values(pluginModules)
    .map(m => m.default)
    .filter(p => p && p.enabled)

Promise.all(plugins.map(p => (p.handleRedirect ? p.handleRedirect() : null))).finally(() => {
    createApp(App).use(router).mount('#app')
})