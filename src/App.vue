<script setup>
import { store } from './store'
import { computed, ref } from 'vue'
import { generateReport, downloadReportLocally } from './report'

// Optional data-source plugins (e.g. src/plugins/cyverse). Generic by
// design, same as the discovery in UploadView.vue -- this file never
// imports a specific plugin directly.
const pluginModules = import.meta.glob('./plugins/*/index.js', { eager: true })
const plugins = Object.values(pluginModules)
    .map(m => m.default)
    .filter(p => p && p.enabled)

const hasData = computed(() => !!store.qc)
const dataName = computed(() =>
  !store.qc ? 'No data loaded'
    : store.source === 'example' ? 'Example data (SkinPPG)'
      : 'Your uploaded data'
)

// 左侧导航条目：现在存的是"路径"，不是 key
const modules = [
  { to: '/overview', label: 'Overview' },
  { to: '/library-size', label: 'Library size', n: '1' },
  { to: '/sample-distance', label: 'Sample distance', n: '2' },
  { to: '/pca', label: 'PCA structure', n: '3' },
  { to: '/within-plate-clr', label: 'Within-plate CLR', n: '4' },
  { to: '/batch', label: 'Batch / ComBat', n: '5' },
]

const about = [{ to: '/method', label: 'Method & framing' }]

function printReport() {
  window.print()
}

// 导出一份静态报告：图变成 PNG，不含任何计算逻辑，可以直接发给别人
const busy = ref(false)
const progress = ref('')
const saveChoice = ref(null) // { html, filename, plugin } while the save-destination prompt is open

async function onGenerate() {
  busy.value = true
  try {
    const { html, filename } = await generateReport(msg => (progress.value = msg))
    // Only worth asking if there's actually a signed-in plugin to offer as
    // an alternative -- otherwise just save locally like before.
    const connected = plugins.find(p => p.saveFile && p.isConnected && p.isConnected())
    if (connected) saveChoice.value = { html, filename, plugin: connected }
    else downloadReportLocally(html, filename)
  } catch (e) {
    alert('Could not generate the report: ' + (e && e.message || e))
  } finally {
    busy.value = false
    progress.value = ''
  }
}

async function saveToPlugin() {
  const { html, filename, plugin } = saveChoice.value
  saveChoice.value = null
  try {
    await plugin.saveFile(filename, new Blob([html], { type: 'text/html' }))
    alert(`Saved to your ${plugin.label} home folder as ${filename}.`)
  } catch (e) {
    alert(`Could not save to ${plugin.label}: ` + (e && e.message || e))
  }
}

function saveLocally() {
  const { html, filename } = saveChoice.value
  saveChoice.value = null
  downloadReportLocally(html, filename)
}
</script>

<template>
  <header class="top">
    <h1>CIP-Net · Bulk RNA-seq Quality-Control Toolbox</h1>
    <div class="sub">
      Quality control for bulk RNA-seq, using compositional data methods.
      Open, general, and reproducible (FAIR).
      <i>{{ hasData ? dataName : 'No data loaded yet' }}</i>
    </div>
  </header>

  <div class="bar">
    <div>
      <span class="badge">Dataset: <b>{{ dataName }}</b></span>
      <span class="badge"><b>{{ hasData ? store.qc.meta.n_samples : '—' }}</b> samples</span>
      <span class="badge"><b>{{ hasData ? store.qc.meta.plates.length : '—' }}</b> plates</span>
      <span class="badge"><b>{{ hasData ? store.qc.meta.n_genes.toLocaleString() : '—' }}</b> genes</span>
      <span class="badge">Representation: <b>CLR</b></span>
      <span class="badge">Compared: <b>within plate</b></span>
    </div>
    <div>
      <button class="btn" :disabled="!hasData || busy" @click="onGenerate">
        {{ busy ? (progress || 'Generating…') : 'Generate Report' }}
      </button>
      <button class="btn ghost" style="margin-left: 6px" @click="printReport">Print</button>
    </div>
  </div>

  <div class="frame">
    <nav>
      <div class="tag">Data</div>
      <router-link to="/upload">Upload data</router-link>

      <div class="tag">Quality control</div>
      <router-link v-for="m in modules" :key="m.to" :to="m.to">
        <span v-if="m.n" class="n">{{ m.n }} · </span>{{ m.label }}
      </router-link>

      <div class="tag">About</div>
      <router-link v-for="m in about" :key="m.to" :to="m.to">{{ m.label }}</router-link>
    </nav>

    <main>
      <router-view />
    </main>
  </div>

  <div v-if="saveChoice" class="save-backdrop" @click.self="saveChoice = null">
    <div class="save-modal">
      <h3 style="margin: 0 0 10px">Save report</h3>
      <p style="margin: 0 0 16px; font-size: 13px; color: var(--muted)">
        Save this report to your {{ saveChoice.plugin.label }} home folder, or download it to this
        device?
      </p>
      <button class="btn" @click="saveToPlugin">Save to {{ saveChoice.plugin.label }}</button>
      <button class="btn ghost" style="margin-left: 8px" @click="saveLocally">Save locally</button>
      <button class="btn ghost" style="margin-left: 8px" @click="saveChoice = null">Cancel</button>
    </div>
  </div>
</template>

<style scoped>
.save-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, .4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}

.save-modal {
  background: var(--panel);
  border-radius: 10px;
  padding: 20px;
  width: 420px;
  max-width: 92vw;
}
</style>