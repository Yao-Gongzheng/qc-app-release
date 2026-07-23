<script setup>
import { ref, onMounted } from 'vue'
import Plotly from 'plotly.js-dist-min'
import { store } from '../store'
const qc = store.qc

const nFail = qc.samples.filter(s => s.status === 'fail').length
const nWatch = qc.samples.filter(s => s.status === 'watch').length

// JS 没有内置的中位数函数，自己写一个：排序后取中间；偶数个就取中间两个的平均
const med = arr => {
  const b = [...arr].sort((x, y) => x - y)
  const m = Math.floor(b.length / 2)
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2
}
const medLib = med(qc.samples.map(s => s.libsize_M))

const cards = [
  { label: 'Samples', value: qc.meta.n_samples },
  { label: 'Plates', value: qc.meta.plates.length },
  { label: 'Genes (filtered)', value: qc.meta.n_genes.toLocaleString() },
  { label: 'Flagged for review', value: nWatch + nFail },
]

const compPlot = ref(null)

onMounted(() => {
  const traces = qc.meta.groups.map(g => ({
    x: qc.meta.plates,
    y: qc.meta.plates.map(pl =>
      qc.samples.filter(s => s.plate === pl && s.group === g).length
    ),
    name: g,
    type: 'bar',
    marker: { color: qc.meta.group_colors[g] },
  }))

  Plotly.newPlot(
    compPlot.value,
    traces,
    {
      barmode: 'stack',
      margin: { l: 35, r: 10, t: 10, b: 30 },
      legend: { orientation: 'h', y: 1.15 },
      yaxis: { title: 'samples' },
      font: { family: '-apple-system, Segoe UI, Roboto, Arial', size: 11 },
      paper_bgcolor: '#fff',
      plot_bgcolor: '#fff',
    },
    { responsive: true, displayModeBar: false }
  )
})
</script>

<template>
  <h2 class="mt">Overview</h2>
  <p class="lead">Automatic quality checks for all plates. Each sample is compared with the other samples on its own plate.</p>

  <div class="cards">
    <div class="stat" v-for="c in cards" :key="c.label">
      <div class="v">{{ c.value }}</div>
      <div class="l">{{ c.label }}</div>
    </div>
  </div>

  <div class="card">
    <h3 style="margin: 0 0 10px; font-size: 15px">Per-plate summary</h3>
    <table>
      <thead>
        <tr>
          <th>Plate</th>
          <th>Samples</th>
          <th>Median library size</th>
          <th>Median CLR dist.</th>
          <th>Watch</th>
          <th>Fail</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in qc.plate_summary" :key="p.plate">
          <td><b>{{ p.plate }}</b></td>
          <td>{{ p.n }}</td>
          <td>{{ p.median_libsize_M }}M</td>
          <td>{{ p.median_centroid_dist }}</td>
          <td>
            <span v-if="p.n_watch" class="pill watch">{{ p.n_watch }}</span>
            <span v-else>0</span>
          </td>
          <td>
            <span v-if="p.n_fail" class="pill fail">{{ p.n_fail }}</span>
            <span v-else>0</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="card">
    <h3 style="margin: 0 0 10px; font-size: 15px">Group composition by plate</h3>
    <div ref="compPlot" class="plot" style="height: 300px"></div>
  </div>

  <div class="interp" :class="{ warn: nFail > 0 }">
    <h4>Auto-interpretation</h4>
    <b>{{ qc.meta.n_samples }} samples on {{ qc.meta.plates.length }} plates.</b>
    The median library size is <b>{{ medLib.toFixed(0) }}M</b> reads.
    {{ nFail }} sample(s) <span class="pill fail">fail</span> and
    {{ nWatch }} sample(s) <span class="pill watch">watch</span>.
    See the Library size and CLR pages for details.
    In the PCA, the samples group by tissue type, not by plate.
  </div>
</template>