<script setup>
import { ref, onMounted } from 'vue'
import Plotly from 'plotly.js-dist-min'
import { store } from '../store'
const qc = store.qc

const med = arr => {
  const b = [...arr].sort((x, y) => x - y)
  const m = Math.floor(b.length / 2)
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2
}
const medLib = med(qc.samples.map(s => s.libsize_M))

// 被库大小规则标出来的样本，按库大小从小到大列
const libFlags = qc.samples
  .filter(s => s.libsize_status !== 'pass')
  .sort((a, b) => a.libsize_M - b.libsize_M)

// 拼成 "BCC18 (22M), BCC25 (30M), ..." 供解读框用
const libFlagList = libFlags.map(s => `${s.id} (${s.libsize_M.toFixed(0)}M)`).join(', ') || 'none'

const libPlot = ref(null)

onMounted(() => {
  // 按库大小从小到大排：图上从下往上递增，最差的样本在最下面
  const sorted = [...qc.samples].sort((a, b) => a.libsize_M - b.libsize_M)

  // 每块板一条系列 → 每根柱子按板着色，图例也能按板开关
  const traces = qc.meta.plates.map(pl => {
    const sub = sorted.filter(s => s.plate === pl)
    return {
      y: sub.map(s => s.id),
      x: sub.map(s => s.libsize_M),
      name: pl,
      type: 'bar',
      orientation: 'h',
      marker: { color: qc.meta.plate_colors[pl] },
    }
  })

  Plotly.newPlot(
    libPlot.value,
    traces,
    {
      barmode: 'overlay',
      margin: { l: 70, r: 12, t: 40, b: 38 },
      // yanchor 必须写：否则图例把顶边钉在 y 上、整个向下垂进绘图区，
      // 用不透明白背景盖掉第一根柱子。'bottom' 让它改为向上长。
      legend: { orientation: 'h', y: 1.04, yanchor: 'bottom' },
      // Plotly 3 不再接受字符串轴标题，必须写成 { text: ... }
      xaxis: { title: { text: 'Library size (millions of reads)' } },
      yaxis: {
        automargin: true,
        tickfont: { size: 8 },
        // 不指定的话 Plotly 会按"系列出现的先后"排类别，
        // 结果变成按板分块、丢掉我们排好的全局顺序
        categoryorder: 'array',
        categoryarray: sorted.map(s => s.id),
      },
      font: { family: '-apple-system, Segoe UI, Roboto, Arial', size: 11 },
      paper_bgcolor: '#fff',
      plot_bgcolor: '#fff',
    },
    { responsive: true, displayModeBar: false }
  )
})
</script>

<template>
  <h2 class="mt">1 · Library size</h2>
  <p class="lead">How many reads each sample got. Samples are compared inside each plate.</p>

  <div class="why">
    <b>Why we show this.</b>
    Library size is the number of reads a sample gets. A sequencing run has a fixed number of reads,
    and the samples on a plate share them. If a sample gets too few reads, its numbers are not reliable.
    So we compare each sample with the other samples on the same plate.
    Method (LaRoche et al. 2019): take the log of the library sizes, then mark a sample as an
    <b>outlier</b> if it sits far from the rest (Tukey rule: more than 1.5×IQR outside the quartiles).
    The rule is automatic. Nobody has to judge by eye. An outlier is a sample to look at, not a
    sample to remove: no threshold for exclusion has been agreed yet.
  </div>

  <div class="note">
    Library size = the sum of each column of the raw count matrix (<code>all_plates_gene_count.csv</code>).
    It is the real number of reads per sample. The median here is <b>{{ medLib.toFixed(1) }}M</b>.
  </div>

  <div class="card">
    <div ref="libPlot" class="plot" style="height: 1100px"></div>
  </div>

  <div class="card">
    <h3 style="margin: 0 0 10px; font-size: 15px">Flagged samples (library size)</h3>
    <table>
      <thead>
        <tr>
          <th>Sample</th>
          <th>Plate</th>
          <th>Group</th>
          <th>Library size</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="s in libFlags" :key="s.id">
          <td><b>{{ s.id }}</b></td>
          <td>{{ s.plate }}</td>
          <td>{{ s.group }}</td>
          <td>{{ s.libsize_M.toFixed(1) }}M</td>
          <td><span class="pill" :class="s.libsize_status">{{ s.libsize_status }}</span></td>
        </tr>
        <tr v-if="libFlags.length === 0">
          <td colspan="5" style="color: #697586">No sample was flagged on library size.</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="interp" :class="{ warn: libFlags.length > 0 }">
    <h4>Auto-interpretation</h4>
    <b>{{ libFlags.length }}</b> sample(s) sit far from the other samples on their own plate
    (<span class="pill outlier">outlier</span>): <b>{{ libFlagList }}</b>.
    Most of them have fewer reads than the rest of their plate. The rule works in both directions,
    so a sample with unusually many reads is flagged as well.
    These are samples to look at before you analyse the data. None of them is removed here.
  </div>
</template>