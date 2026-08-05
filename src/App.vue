<script setup>
import { store } from './store'
import { computed, ref } from 'vue'
import { generateReport } from './report'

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
async function onGenerate() {
  busy.value = true
  try {
    await generateReport(msg => (progress.value = msg))
  } catch (e) {
    alert('Could not generate the report: ' + (e && e.message || e))
  } finally {
    busy.value = false
    progress.value = ''
  }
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
</template>