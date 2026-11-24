<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import Plotly from 'plotly.js-dist-min'
import { store } from '../store'
const qc = store.qc

const pcaGroup = ref(null)
const pcaPlate = ref(null)

// 两种表示法，同一批样本：'cpm' = log-CPM，'clr' = CLR
const basis = ref('cpm')

// 每块板一个记号形状。这样按组织类型着色时，板的信息也没丢。
// 按板在 meta.plates 里的顺序分配，所以板名不叫 Plate1-5、或者多于 5 块板时也各有各的形状。
// 前五个和原来 Plate1-5 的形状一样；多于 12 块板时循环使用。
const SYMBOLS = ['square', 'circle', 'triangle-up', 'diamond', 'star', 'cross',
    'x', 'triangle-down', 'pentagon', 'hexagon', 'hourglass', 'bowtie']
const PLATE_SYM = Object.fromEntries(qc.meta.plates.map((p, i) => [p, SYMBOLS[i % SYMBOLS.length]]))

const ve = computed(() => (basis.value === 'cpm' ? qc.var_explained_cpm : qc.var_explained_clr))
const xy = s => (basis.value === 'cpm' ? [s.pc1, s.pc2] : [s.pc1_clr, s.pc2_clr])

// 每个样本到"自己那一类中心"的平均距离。越小 = 这一类挤得越紧。
const tightness = pts => {
    let total = 0
        ;[...new Set(pts.map(p => p.k))].forEach(c => {
            const sub = pts.filter(p => p.k === c)
            const cx = sub.reduce((a, p) => a + p.x, 0) / sub.length
            const cy = sub.reduce((a, p) => a + p.y, 0) / sub.length
            sub.forEach(p => (total += Math.hypot(p.x - cx, p.y - cy)))
        })
    return total / pts.length
}

const pts = key => qc.samples.map(s => { const [x, y] = xy(s); return { k: s[key], x, y } })

// 组织类型和板，谁把样本聚得更紧？谁更紧，图就是按谁排布的。
const sep = computed(() => {
    const g = tightness(pts('group'))
    const p = tightness(pts('plate'))
    return { g, p, byGroup: g < p, ratio: p / g }
})

const font = { family: '-apple-system, Segoe UI, Roboto, Arial', size: 11 }
const config = { responsive: true, displayModeBar: false }
const base = { margin: { l: 45, r: 12, t: 40, b: 40 }, font, paper_bgcolor: '#fff', plot_bgcolor: '#fff' }

const draw = () => {
    const cats = { group: qc.meta.groups, plate: qc.meta.plates }
    const cmap = { group: qc.meta.group_colors, plate: qc.meta.plate_colors }

    const one = (el, by) => {
        const traces = cats[by].map(c => {
            const sub = qc.samples.filter(s => s[by] === c)
            return {
                x: sub.map(s => xy(s)[0]),
                y: sub.map(s => xy(s)[1]),
                text: sub.map(s => s.id),
                name: c,
                mode: 'markers',
                type: 'scatter',
                marker: {
                    color: cmap[by][c],
                    size: 9,
                    symbol: sub.map(s => PLATE_SYM[s.plate]),
                    line: { width: 0.5, color: '#33445a' },
                },
            }
        })
        Plotly.react(
            el,
            traces,
            {
                ...base,
                legend: { orientation: 'h', y: 1.13, yanchor: 'bottom', font: { size: 10 } },
                // Plotly 3 不接受字符串轴标题，必须写成 { text: ... }
                xaxis: { title: { text: `PC1 (${ve.value[0]}%)` }, zeroline: false },
                yaxis: { title: { text: `PC2 (${ve.value[1]}%)` }, zeroline: false },
            },
            config
        )
    }

    one(pcaGroup.value, 'group')
    one(pcaPlate.value, 'plate')
}

onMounted(draw)
watch(basis, draw)   // 切换表示法时重画
</script>

<template>
    <h2 class="mt">3 · PCA structure</h2>
    <p class="lead">PCA. You can switch between two ways of representing the data: <b>log-CPM</b> and <b>CLR</b>.</p>

    <div style="margin: 0 0 14px">
        <span style="font-size: 12.5px; color: #697586; margin-right: 8px">Representation:</span>
        <button class="btn" :class="{ ghost: basis !== 'cpm' }" style="margin-right: 6px" @click="basis = 'cpm'">
            log-CPM
        </button>
        <button class="btn" :class="{ ghost: basis !== 'clr' }" @click="basis = 'clr'">
            CLR (compositional)
        </button>
    </div>

    <div class="why">
        <b>Why we show this.</b>
        PCA is a quick way to see what makes the samples differ. If the samples group by <b>tissue type</b>,
        the difference is biology. That is what we want to find. If the samples group by <b>plate</b>,
        the difference is technical. That is a batch effect, and it is a problem.
    </div>

    <div class="grid2">
        <div class="card">
            <h3 style="margin: 0 0 6px; font-size: 14px">Coloured by group</h3>
            <div ref="pcaGroup" class="plot" style="height: 420px"></div>
        </div>
        <div class="card">
            <h3 style="margin: 0 0 6px; font-size: 14px">Coloured by plate</h3>
            <div ref="pcaPlate" class="plot" style="height: 420px"></div>
        </div>
    </div>

    <div class="interp" :class="{ warn: !sep.byGroup }">
        <h4>Auto-interpretation</h4>
        Each dot is one sample. Samples that look alike are drawn close together.
        This is the <b>{{ basis === 'cpm' ? 'log-CPM' : 'CLR' }}</b> version of the data.
        The left-right axis covers <b>{{ ve[0] }}%</b> of all the differences between samples.
        The up-down axis covers <b>{{ ve[1] }}%</b>.
        <template v-if="sep.byGroup">
            Samples of the same tissue type are drawn close to each other.
            Samples from the same plate are <b>{{ sep.ratio.toFixed(1) }}</b> times further apart.
            So the dots follow tissue type, not plate. There is no batch effect here.
        </template>
        <template v-else>
            Samples from the same plate are drawn close to each other.
            Samples of the same tissue type are <b>{{ (1 / sep.ratio).toFixed(1) }}</b> times further apart.
            So the dots follow the plates. This is a batch effect.
        </template>
    </div>
</template>