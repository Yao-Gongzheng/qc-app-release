<script setup>
import { ref, shallowRef, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { store, setQC, clearQC } from '../store'
import { PIPELINE_R } from '../webr/pipeline'
// 只是内置数据的规模，几十字节。数据本身（example.js）要点了按钮才载入。
import { EX_INFO } from '../data/example-info'

// 进度日志
const logLines = ref([])
let t0 = 0
const log = (msg, cls = '') => {
    if (!t0) t0 = performance.now()
    logLines.value.push({ t: ((performance.now() - t0) / 1000).toFixed(1), msg, cls })
}

// 三个文件：可以是用户选的 File 对象，也可以是示例数据解压出来的字符串
const files = ref({ raw: null, cpm: null, meta: null })
const canRun = computed(() => !!(files.value.raw && files.value.cpm && files.value.meta))
const busy = ref(false)
const pick = (key, e) => { files.value[key] = e.target.files[0] }

const isExample = computed(() => store.source === 'example')

// 解开内嵌的 gzip + base64（浏览器原生，不需要任何库）
const unpack = async b64 => {
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return await new Response(stream).text()
}

// WebR 只在第一次真正需要时才加载（约 30MB，别拖慢正常打开）
let webrReady = null
const ensureWebR = () => {
    if (webrReady) return webrReady
    webrReady = (async () => {
        log('loading WebR. The first time this downloads R and can take up to a minute.')
        const { WebR } = await import(/* @vite-ignore */ 'https://webr.r-wasm.org/v0.6.0/webr.mjs')
        const webr = new WebR()
        await webr.init()
        log('WebR ready. installing zCompositions and jsonlite...')
        await webr.installPackages(['zCompositions', 'jsonlite'])
        log('packages ready.', 'ok')
        return webr
    })()
    return webrReady
}

const router = useRouter()

// Optional data-source plugins (e.g. src/plugins/cyverse). Generic by
// design -- this view never imports a specific plugin directly, it just
// renders whatever's enabled under src/plugins/*/index.js. Removing a
// plugin's directory (or flipping its `enabled` flag) removes its button
// and modal here with no other changes needed.
const pluginModules = import.meta.glob('../plugins/*/index.js', { eager: true })
const dataSourcePlugins = Object.values(pluginModules)
    .map(m => m.default)
    .filter(p => p && p.enabled)
// Coming back from a plugin's login redirect: reopen its modal so the user
// lands where they were (signed in, file browser showing).
const activePlugin = shallowRef(dataSourcePlugins.find(p => p.shouldReopen && p.shouldReopen()) || null)

// "Signed in as ..." per plugin. Re-read whenever a modal closes, since
// signing out happens inside the modal.
const readStatus = () => Object.fromEntries(dataSourcePlugins.map(p =>
    [p.id, p.isConnected && p.isConnected() ? (p.connectedAs && p.connectedAs()) || 'signed in' : null]))
const pluginStatus = ref(readStatus())
watch(activePlugin, () => { pluginStatus.value = readStatus() })

const onPluginLoaded = async ({ raw, cpm, meta }) => {
    const source = activePlugin.value?.id || 'plugin'
    activePlugin.value = null
    files.value = { raw, cpm, meta }
    await compute(source)
}

// 三个文件就位 -> 跑 R 管线 -> 存结果 -> 跳到 Overview
const compute = async source => {
    busy.value = true
    try {
        const webr = await ensureWebR()
        const enc = new TextEncoder()
        const put = async (path, v) =>
            webr.FS.writeFile(path, v instanceof File ? new Uint8Array(await v.arrayBuffer()) : enc.encode(v))
        log('reading the data...')
        await put('/raw.csv', files.value.raw)
        await put('/cpm.csv', files.value.cpm)
        await put('/meta.csv', files.value.meta)
        const prefix = 'RAW_PATH<-"/raw.csv";CPM_PATH<-"/cpm.csv";META_PATH<-"/meta.csv"\n'
        await webr.FS.writeFile('/pipeline.R', enc.encode(prefix + PIPELINE_R))
        log('running the pipeline: zero replacement, CLR, distances, PCA, flags...')
        const res = await webr.evalR('source("/pipeline.R"); jsonlite::toJSON(qc, auto_unbox=TRUE, digits=NA, na="null")')
        const jsonText = (await res.toArray())[0]
        const parsed = JSON.parse(jsonText)
        log(`done. ${parsed.meta.n_samples} samples, ${parsed.meta.plates.length} plates, ${parsed.meta.n_genes.toLocaleString()} genes. Loading the charts...`, 'ok')
        setTimeout(() => {
            setQC(jsonText, source)
            router.push('/overview')   // 算完直接进 Overview，不用手点
        }, 700)
    } catch (e) {
        log('FAILED: ' + (e && e.message || e), 'err')
        busy.value = false
    }
}

// Load example data：解开内嵌的三个文件，当作刚上传，直接算
const loadExample = async () => {
    busy.value = true
    try {
        log('unpacking the built-in example data...')
        const { EX_RAW, EX_CPM, EX_META } = await import('../data/example.js')
        const [raw, cpm, meta] = await Promise.all([unpack(EX_RAW), unpack(EX_CPM), unpack(EX_META)])
        files.value = { raw, cpm, meta }
        log('example data ready.', 'ok')
        await compute('example')
    } catch (e) {
        log('FAILED: ' + (e && e.message || e), 'err')
        busy.value = false
    }
}
</script>

<template>
    <h2 class="mt">Upload data</h2>
    <p class="lead">Bring your own dataset. The whole pipeline runs in your browser.</p>

    <div v-if="store.qc" class="interp">
        <h4>{{ isExample ? 'Now showing the example data' : 'Now showing your uploaded data' }}</h4>
        The charts were computed in your browser from the data below.
        <button class="btn ghost" style="margin-left: 10px" @click="clearQC()">Clear data</button>
    </div>

    <div class="why">
        <b>What this tool does.</b> It checks the quality of your bulk RNA-seq samples. It finds samples
        that may have a technical problem, such as too few reads, or a gene mix that does not match the
        other samples on the same plate. You can then review those samples before your analysis.
        All the work runs in your own browser using <b>WebR</b>, a version of R that runs inside a web page.
        Your data stays on your computer and is never uploaded.
    </div>

    <div class="card">
        <h3 style="margin: 0 0 10px; font-size: 15px">How to use</h3>
        <p class="howto">
            <template v-if="dataSourcePlugins.length">
                If your files reside in <b>{{ dataSourcePlugins[0].label }}</b>, click the
                <b>Load from {{ dataSourcePlugins[0].label }}</b> button below, or choose
            </template>
            <template v-else>Choose</template>
            your three CSV files below and press <b>Compute</b>. Or press
            <b>Automated Data Link</b> to pull in a linked dataset (currently {{ EX_INFO.name }},
            {{ EX_INFO.samples }} samples on {{ EX_INFO.plates }} plates).
            The first time may take up to a minute to get ready. After that it is fast.
        </p>

        <details class="fmt">
            <summary>What should each file look like?</summary>
            <p>All three are CSV files with a header row. Here is a small example of each. Real files have
                many more rows and columns.</p>

            <b>1. Raw gene counts</b>
            Rows are genes and columns are samples. The first column holds the gene names. Its header can be
            a name like "gene", or left blank. The values are whole numbers.
            <div class="scroll">
                <table class="fmt-tbl">
                    <tr>
                        <th>gene</th>
                        <th>AK01.1</th>
                        <th>BCC08</th>
                        <th>SP04.1</th>
                        <th>…</th>
                    </tr>
                    <tr>
                        <td>A1BG</td>
                        <td>120</td>
                        <td>88</td>
                        <td>203</td>
                        <td>…</td>
                    </tr>
                    <tr>
                        <td>A1BG-AS1</td>
                        <td>15</td>
                        <td>9</td>
                        <td>22</td>
                        <td>…</td>
                    </tr>
                    <tr>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                    </tr>
                </table>
            </div>

            <b>2. Normalised counts (log2 CPM-TMM)</b>
            The same shape as file 1. The values are decimals and can be negative.
            <div class="scroll">
                <table class="fmt-tbl">
                    <tr>
                        <th>gene</th>
                        <th>AK01.1</th>
                        <th>BCC08</th>
                        <th>SP04.1</th>
                        <th>…</th>
                    </tr>
                    <tr>
                        <td>A1BG</td>
                        <td>-5.499</td>
                        <td>-3.017</td>
                        <td>-4.197</td>
                        <td>…</td>
                    </tr>
                    <tr>
                        <td>A1BG-AS1</td>
                        <td>-0.369</td>
                        <td>2.254</td>
                        <td>0.313</td>
                        <td>…</td>
                    </tr>
                    <tr>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                    </tr>
                </table>
            </div>

            <b>3. Sample metadata</b>
            One row per sample. It needs four columns named sample, group, patient, and plate. The names in
            the sample column must match the sample columns in files 1 and 2.
            <div class="scroll">
                <table class="fmt-tbl">
                    <tr>
                        <th>sample</th>
                        <th>group</th>
                        <th>patient</th>
                        <th>plate</th>
                    </tr>
                    <tr>
                        <td>AK01.1</td>
                        <td>AK</td>
                        <td>P1</td>
                        <td>Plate1</td>
                    </tr>
                    <tr>
                        <td>BCC08</td>
                        <td>BCC</td>
                        <td>P8</td>
                        <td>Plate1</td>
                    </tr>
                    <tr>
                        <td>SP04.1</td>
                        <td>SP</td>
                        <td>P4</td>
                        <td>Plate1</td>
                    </tr>
                    <tr>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                        <td>…</td>
                    </tr>
                </table>
            </div>
        </details>

        <div class="upgrid">
            <label>1. Raw gene counts <span>genes × samples; first column = gene id</span>
                <input type="file" accept=".csv" @change="pick('raw', $event)" /></label>
            <label>2. Normalised counts (log2 CPM-TMM) <span>same shape; used for one of the two PCA views</span>
                <input type="file" accept=".csv" @change="pick('cpm', $event)" /></label>
            <label>3. Sample metadata <span>columns: sample, plate, group, patient</span>
                <input type="file" accept=".csv" @change="pick('meta', $event)" /></label>
        </div>

        <div style="margin-top: 16px">
            <button class="btn" :disabled="!canRun || busy" @click="compute('upload')">Compute in the browser</button>
            <button class="btn ghost" style="margin-left: 8px" :disabled="busy" @click="loadExample()">
                Automated Data Link
            </button>
            <button v-for="p in dataSourcePlugins" :key="p.id" class="btn ghost" style="margin-left: 8px"
                :disabled="busy" @click="activePlugin = p">
                Load from {{ p.label }}
            </button>
            <span v-for="p in dataSourcePlugins" :key="p.id + '-status'" class="plugin-status">
                <template v-if="pluginStatus[p.id]">Signed in to {{ p.label }} as <b>{{ pluginStatus[p.id] }}</b></template>
            </span>
        </div>

        <div v-if="logLines.length" class="log">
            <div v-for="(l, i) in logLines" :key="i" :class="l.cls">+{{ l.t }}s&nbsp; {{ l.msg }}</div>
        </div>
    </div>

    <component v-if="activePlugin" :is="activePlugin.BrowserModal" :visible="!!activePlugin"
        @close="activePlugin = null" @loaded="onPluginLoaded" />
</template>

<style scoped>
.plugin-status {
    margin-left: 10px;
    font-size: 12px;
    color: #2f9e63;
}

.howto {
    font-size: 13px;
    color: #3d4757;
    margin: 0 0 14px;
    line-height: 1.65;
}

.upgrid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
}

.upgrid label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: #3d4757;
}

.upgrid label span {
    display: block;
    font-weight: 400;
    font-size: 11.5px;
    color: #8a94a3;
    margin: 2px 0 6px;
}

.upgrid input[type='file'] {
    font-size: 12px;
    font-weight: 400;
}

.log {
    margin-top: 14px;
    font: 12px/1.6 ui-monospace, Menlo, Consolas, monospace;
    color: #3d4757;
    max-height: 220px;
    overflow-y: auto;
}

.log .ok {
    color: #2f9e63;
}

.log .err {
    color: #d64545;
}

.log div {
    padding: 1px 0;
}

/* 数据格式说明 */
.fmt {
    margin: 2px 0 16px;
    font-size: 12.8px;
    color: #3d4757;
}

.fmt summary {
    cursor: pointer;
    color: var(--accent2);
    font-weight: 600;
}

.fmt>p {
    margin: 10px 0;
}

.fmt b {
    display: block;
    margin: 12px 0 3px;
}

.fmt .scroll {
    overflow-x: auto;
    margin: 5px 0 2px;
}

.fmt-tbl {
    border-collapse: collapse;
    font-size: 12px;
}

.fmt-tbl th,
.fmt-tbl td {
    border: 1px solid var(--line);
    padding: 4px 10px;
    text-align: left;
    white-space: nowrap;
}

.fmt-tbl th {
    background: #eef2f7;
    color: #3d4757;
    font-weight: 600;
}

.fmt-tbl td:first-child,
.fmt-tbl th:first-child {
    color: #697586;
    font-weight: 600;
}
</style>