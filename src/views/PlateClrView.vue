<script setup>
import { ref, onMounted } from 'vue'
import Plotly from 'plotly.js-dist-min'
import { store } from '../store'
const qc = store.qc

const clrBox = ref(null)

// 被标出来的样本：库大小离群的排在前面（那更可能是技术问题），同级按库大小从小到大
const allFlags = qc.samples
    .filter(s => s.status !== 'pass')
    .sort((a, b) =>
        (a.libsize_status !== 'pass' ? 0 : 1) - (b.libsize_status !== 'pass' ? 0 : 1) ||
        a.libsize_M - b.libsize_M)

// 最常见的那一项，返回 [值, 个数]
const modeOf = (arr, k) => {
    const n = {}
    arr.forEach(s => (n[s[k]] = (n[s[k]] || 0) + 1))
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]
}

// 库大小被标出来的（技术问题）
const libFlagged = qc.samples.filter(s => s.libsize_status !== 'pass')
// CLR 距离被标出来的（离本板质心远）
const farOnes = qc.samples.filter(s => s.dist_status !== 'pass')
const [farTopGroup, farTopN] = modeOf(farOnes, 'group')

// 被标的样本挤在同一块板上 = 那块板有问题。写死"分散在各板"换批数据就错了。
const [worstPlate, worstPlateN] = modeOf(allFlags, 'plate')
const nPlatesFlagged = new Set(allFlags.map(s => s.plate)).size
const onePlateBad = worstPlateN > allFlags.length / 2

const font = { family: '-apple-system, Segoe UI, Roboto, Arial', size: 11 }
const config = { responsive: true, displayModeBar: false }
const base = { margin: { l: 45, r: 12, t: 40, b: 40 }, font, paper_bgcolor: '#fff', plot_bgcolor: '#fff' }

onMounted(() => {
    // 每块板一个箱线，点全画出来
    const traces = qc.meta.plates.map(pl => {
        const sub = qc.samples.filter(s => s.plate === pl)
        return {
            y: sub.map(s => s.plate_centroid_dist),
            x: sub.map(() => pl),
            name: pl,
            type: 'box',
            boxpoints: 'all',
            jitter: 0.5,
            pointpos: 0,
            marker: { color: qc.meta.plate_colors[pl], size: 5 },
            line: { color: qc.meta.plate_colors[pl] },
            fillcolor: qc.meta.plate_colors[pl] + '22',
            text: sub.map(s => s.id),
        }
    })

    Plotly.newPlot(
        clrBox.value,
        traces,
        {
            ...base,
            showlegend: false,
            margin: { l: 48, r: 10, t: 8, b: 30 },
            // Plotly 3 不接受字符串轴标题，必须写成 { text: ... }
            yaxis: { title: { text: 'CLR distance to plate centre' } },
        },
        config
    )
})
</script>

<template>
    <h2 class="mt">4 · Within-plate CLR consistency</h2>
    <p class="lead">How far each sample is from the centre of its own plate, on the CLR scale.</p>

    <div class="why">
        <b>Why we show this.</b>
        Counts are relative, so we work on the CLR scale. We compare samples <b>inside each plate, not
            across plates</b>. Each plate has its own number of reads. A plate that is low overall should not
        make its samples look bad. For each plate we find its centre, which is the average of its samples.
        Then we measure how far each sample is from that centre. A sample that is far from its plate
        centre is flagged. The report gives the exact plate and well.
    </div>

    <div class="note">
        <b>A large CLR distance is not automatically a problem.</b>
        Some tissue types vary more than others. Tumour tissue, for example, is more heterogeneous than
        normal or sun-damaged tissue, so those samples naturally sit further from their plate centre.
        That is expected biology, not a quality issue. Read this table together with the library size,
        and treat a flag as something to look at rather than something to remove.
    </div>

    <div class="card">
        <div ref="clrBox" class="plot" style="height: 400px"></div>
    </div>

    <div class="card">
        <h3 style="margin: 0 0 10px; font-size: 15px">All flagged samples</h3>
        <table>
            <thead>
                <tr>
                    <th>Sample</th>
                    <th>Plate</th>
                    <th>Group</th>
                    <th>Library size</th>
                    <th>CLR distance</th>
                    <th>Overall</th>
                    <th>Note</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="s in allFlags" :key="s.id">
                    <td><b>{{ s.id }}</b></td>
                    <td>{{ s.plate }}</td>
                    <td>{{ s.group }}</td>
                    <td>
                        <span class="pill" :class="s.libsize_status">
                            {{ s.libsize_status === 'pass' ? 'ok' : s.libsize_status }}
                        </span>
                        {{ s.libsize_M.toFixed(0) }}M
                    </td>
                    <td>
                        <span class="pill" :class="s.dist_status === 'pass' ? 'pass' : 'watch'">
                            {{ s.dist_status === 'pass' ? 'ok' : 'far' }}
                        </span>
                    </td>
                    <td><span class="pill" :class="s.status">{{ s.status }}</span></td>
                    <td style="color: #697586">
                        {{ s.libsize_status !== 'pass' ? 'library size outlier' : 'gene mix far from plate centre' }}
                    </td>
                </tr>
            </tbody>
        </table>
    </div>

    <div class="interp" :class="{ warn: onePlateBad }">
        <h4>Auto-interpretation</h4>
        <b>{{ allFlags.length }}</b> samples are flagged for review.
        <b>{{ libFlagged.length }}</b> of them are library-size <span class="pill outlier">outlier</span>s:
        their read count is far from the other samples on the same plate, which points to a technical cause.
        <b>{{ farOnes.length }}</b> of them have a gene mix that is far from the centre of their own plate,
        and <b>{{ farTopN }}</b> of those {{ farOnes.length }} are <b>{{ farTopGroup }}</b>.
        A different gene mix is often real biology rather than a fault, because some tissue types vary
        much more than others.
        <template v-if="onePlateBad">
            <b>{{ worstPlateN }}</b> of the {{ allFlags.length }} flagged samples are on <b>{{ worstPlate }}</b>.
            That plate may have a problem.
        </template>
        <template v-else>
            The flagged samples come from all <b>{{ nPlatesFlagged }}</b> plates, so no single plate is worse
            than the others.
        </template>
        Nothing is removed at this stage.
    </div>
</template>