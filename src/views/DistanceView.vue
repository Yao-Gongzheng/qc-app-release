<script setup>
import { ref, onMounted } from 'vue'
import Plotly from 'plotly.js-dist-min'
import { store } from '../store'
const qc = store.qc

const distHeat = ref(null)
const distScatter = ref(null)

// 这一节画 δ：每个样本到"读数最多的 25% 样本质心"的距离。δ 不判 pass/fail，
// 只用来看谁离主群最远。这里取最远的 5 个。
const farthest = [...qc.samples].sort((a, b) => b.dist_to_center - a.dist_to_center).slice(0, 5)
const farNames = farthest.map(s => s.id).join(', ')

// 最常见的那一项，返回 [值, 个数]
const modeOf = (arr, key) => {
    const n = {}
    arr.forEach(s => (n[s[key]] = (n[s[key]] || 0) + 1))
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]
}

const [topGroup, nGroup] = modeOf(farthest, 'group')
const [topPlate, nPlate] = modeOf(farthest, 'plate')
const nPlates = new Set(farthest.map(s => s.plate)).size

// 最远的样本挤在同一块板上 = 技术问题，要警告。
// 分散在多块板、但同属一种组织 = 生物学差异，正常。
const looksTechnical = nPlate > farthest.length / 2

const font = { family: '-apple-system, Segoe UI, Roboto, Arial', size: 11 }
const config = { responsive: true, displayModeBar: false }
const base = { margin: { l: 45, r: 12, t: 40, b: 40 }, font, paper_bgcolor: '#fff', plot_bgcolor: '#fff' }

onMounted(() => {
    // ---- 热图 ----
    const ord = qc.distance_matrix.order_by_libsize
    const lab = qc.distance_matrix.labels
    const mat = qc.distance_matrix.matrix

    // 矩阵行列是 labels 顺序，要按库大小显示，所以行、列用同一个映射重排
    const idx = ord.map(id => lab.indexOf(id))
    const z = idx.map(i => idx.map(j => mat[i][j]))

    Plotly.newPlot(
        distHeat.value,
        [{ z, x: ord, y: ord, type: 'heatmap', colorscale: 'YlGnBu', reversescale: true, colorbar: { thickness: 10 } }],
        {
            ...base,
            margin: { l: 52, r: 10, t: 6, b: 52 },
            xaxis: { tickfont: { size: 6 }, tickangle: 90 },
            yaxis: { tickfont: { size: 6 } },
        },
        config
    )

    // ---- δ 散点：每组一条系列，按组着色，图例可点 ----
    const traces = qc.meta.groups.map(g => {
        const sub = qc.samples.filter(s => s.group === g)
        return {
            x: sub.map(s => s.signal_rank),
            y: sub.map(s => s.dist_to_center),
            text: sub.map(s => s.id),
            name: g,
            mode: 'markers',
            type: 'scatter',
            marker: { color: qc.meta.group_colors[g], size: 8, line: { width: 0.5, color: '#fff' } },
        }
    })

    Plotly.newPlot(
        distScatter.value,
        traces,
        {
            ...base,
            legend: { orientation: 'h', y: 1.12, yanchor: 'bottom' },
            // Plotly 3 不接受字符串轴标题，必须写成 { text: ... }
            xaxis: { title: { text: 'samples ordered by library size (low → high)' } },
            yaxis: { title: { text: 'Aitchison dist. to top-25% centre' } },
        },
        config
    )
})
</script>

<template>
    <h2 class="mt">2 · Sample-to-sample distance</h2>
    <p class="lead">How different two samples are, measured on the CLR scale.</p>

    <div class="why">
        <b>Why we show this.</b>
        Counts are relative, so we compare samples on the CLR scale. The distance between two samples
        on this scale is called the <b>Aitchison distance</b>. A sample that sits far from the others is
        either a technical problem or real biology. The heatmap sorts the samples by library size.
        The scatter plot shows how far each sample is from the centre of the 25% of samples with the most reads.
    </div>

    <div class="grid2">
        <div class="card">
            <h3 style="margin: 0 0 6px; font-size: 14px">Aitchison distance matrix</h3>
            <div ref="distHeat" class="plot" style="height: 430px"></div>
        </div>
        <div class="card">
            <h3 style="margin: 0 0 6px; font-size: 14px">Distance to top-25% depth centre</h3>
            <div ref="distScatter" class="plot" style="height: 430px"></div>
        </div>
    </div>

    <div class="interp" :class="{ warn: looksTechnical }">
        <h4>Auto-interpretation</h4>
        The samples farthest from the centre are <b>{{ farNames }}</b>.
        <template v-if="nGroup === farthest.length">All</template>
        <template v-else><b>{{ nGroup }}</b> of these</template>
        <b>{{ farthest.length }}</b> are <b>{{ topGroup }}</b>.
        They come from <b>{{ nPlates }}</b> different plates.
        <template v-if="looksTechnical">
            Most of them are on one plate (<b>{{ topPlate }}</b>). This is probably a problem with that plate.
        </template>
        <template v-else>
            They are not on one single plate. This is probably a real difference between tissues, not a plate problem.
        </template>
    </div>
</template>