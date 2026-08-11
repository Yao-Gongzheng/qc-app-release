// 把当前结果导出成一个可以直接分享的静态 HTML。
//
// 报告里保留图表的交互（悬停看数值、缩放、图例开关），所以要带上 Plotly 和每张图的规格。
// 不带的是那些"重"的东西：WebR、R 管线、上传逻辑、内嵌的示例 CSV、完整的 QC 数据。
// 用的是 cartesian 分发包（1.36MB），不是完整版（4.6MB）——我们只画柱状图、散点、热图、箱线图。
// 字体也内联成 base64，所以断网打开一样完整。
//
// 和 demo 的区别：Vue 一次只挂载一个路由，所以这里要逐页跳过去、等图画完再取。

import { nextTick } from 'vue'
import Plotly from 'plotly.js-dist-min'
import plotlySrc from 'plotly.js-cartesian-dist-min/plotly-cartesian.min.js?raw'
import router from './router'
import { store } from './store'

const wait = ms => new Promise(r => setTimeout(r, ms))

// 报告里的页面顺序，和左侧导航一致（不含 Upload）
const PAGES = [
  { path: '/overview', id: 'm-overview', label: 'Overview' },
  { path: '/library-size', id: 'm-libsize', label: '1 · Library size' },
  { path: '/sample-distance', id: 'm-distance', label: '2 · Sample distance' },
  { path: '/pca', id: 'm-pca', label: '3 · PCA structure' },
  { path: '/within-plate-clr', id: 'm-clr', label: '4 · Within-plate CLR' },
  { path: '/batch', id: 'm-batch', label: '5 · Batch / ComBat' },
  { path: '/method', id: 'm-method', label: 'Method & framing' },
]

// ---- 取图表规格 ----
// Plotly 会往 data / layout 上挂一堆 _ 开头的内部字段，带不走也不该带，这里剥掉。
const clean = v => {
  if (Array.isArray(v)) return v.map(clean)
  if (ArrayBuffer.isView(v)) return Array.from(v) // 类型化数组转普通数组，才能 JSON 化
  if (v && typeof v === 'object') {
    const o = {}
    for (const k of Object.keys(v)) if (!k.startsWith('_')) o[k] = clean(v[k])
    return o
  }
  return v
}

const specOf = gd => {
  const layout = clean(gd.layout)
  // 画完之后 Plotly 会把当时的像素宽高写进 layout；删掉，报告里的图才会跟着容器走
  delete layout.width
  delete layout.height
  return { data: clean(gd.data), layout }
}

export async function generateReport(onProgress = () => {}) {
  if (!store.qc) throw new Error('Load data first.')

  const back = router.currentRoute.value.fullPath
  const main = document.querySelector('main')
  if (!main) throw new Error('Page is not ready.')

  const specs = {}
  let nChart = 0

  // 把页面上画好的图取成规格，并给容器编个 id，报告里照这个 id 重新画
  const takeCharts = async () => {
    const plots = [...main.querySelectorAll('.plot')]
    plots.forEach(p => { try { Plotly.Plots.resize(p) } catch (e) { /* 还没画的跳过 */ } })
    await wait(280)
    return plots.map(p => {
      const id = `rp-chart-${++nChart}`
      specs[id] = specOf(p)
      return id
    })
  }

  // 克隆当前页，把图容器换成空的带 id 的占位（原来的 SVG 要清掉）
  const cloneWithIds = ids => {
    const c = main.cloneNode(true)
    ;[...c.querySelectorAll('.plot')].forEach((p, i) => {
      if (!ids[i]) return
      p.id = ids[i]
      p.className = 'plot' // Plotly 会加 js-plotly-plot 之类的类，去掉
      p.innerHTML = ''
    })
    return c.innerHTML
  }

  // PCA 有 log-CPM / CLR 两种表示法，报告里两种都放
  const capturePca = async () => {
    const btns = [...main.querySelectorAll('button.btn')]
    const cpmBtn = btns.find(b => b.textContent.trim().startsWith('log-CPM'))
    const clrBtn = btns.find(b => b.textContent.trim().startsWith('CLR'))
    if (!cpmBtn || !clrBtn) return cloneWithIds(await takeCharts()) // 模板变了就按普通页处理

    const wasCpm = !cpmBtn.classList.contains('ghost') // 选中的那个没有 ghost 类
    const grab = async () => {
      const ids = await takeCharts()
      return { ids, interp: (main.querySelector('.interp') || {}).outerHTML || '' }
    }

    cpmBtn.click(); await nextTick(); await wait(420)
    const cpm = await grab()
    clrBtn.click(); await nextTick(); await wait(420)
    const clr = await grab()
    ;(wasCpm ? cpmBtn : clrBtn).click() // 还原成原来那种

    const head = ['h2', 'p.lead', '.why']
      .map(s => (main.querySelector(s) || {}).outerHTML || '')
      .join('\n')
    const titles = [...main.querySelectorAll('.grid2 .card h3')].map(h => h.outerHTML)
    const block = (name, o) => `
      <h3 class="rp-h">${name}</h3>
      <div class="grid2">
        <div class="card">${titles[0] || ''}<div class="plot" id="${o.ids[0]}" style="height:420px"></div></div>
        <div class="card">${titles[1] || ''}<div class="plot" id="${o.ids[1]}" style="height:420px"></div></div>
      </div>
      ${o.interp}`
    return head + block('log-CPM', cpm) + block('CLR (compositional)', clr)
  }

  try {
    const secs = []
    for (let i = 0; i < PAGES.length; i++) {
      const p = PAGES[i]
      onProgress(`${i + 1}/${PAGES.length} · ${p.label}`)
      await router.push(p.path)
      await nextTick()
      await wait(420) // 等组件挂载 + Plotly 画完
      const html = p.path === '/pca' ? await capturePca() : cloneWithIds(await takeCharts())
      secs.push(`<section class="rp-sec" id="${p.id}">\n${html}\n</section>`)
    }

    onProgress('packing styles and fonts')
    const css = await collectCss()

    // 顶栏：去掉按钮，加一条生成时间
    const bar = document.querySelector('.bar').cloneNode(true)
    bar.querySelectorAll('button').forEach(b => b.remove())
    ;(bar.querySelector('div') || bar).insertAdjacentHTML('beforeend',
      `<span class="badge">Report generated: <b>${new Date().toLocaleString()}</b></span>`)

    // 导航：改成锚点，去掉 Upload
    const nav = `<nav>
      <div class="tag">Quality control</div>
      ${PAGES.slice(0, 6).map(p => `<a href="#${p.id}">${p.label}</a>`).join('\n      ')}
      <div class="tag">About</div>
      <a href="#m-method">Method &amp; framing</a>
    </nav>`

    const header = document.querySelector('header.top')
    const name = store.source === 'example' ? 'Example data (SkinPPG)' : 'Uploaded data'
    // 内联的脚本里不能出现 </script>，否则会把外面的 <script> 提前截断
    const safe = s => String(s).replace(/<\/script>/gi, '<\\/script>')

    const html = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CIP-Net Bulk RNA-seq QC — Report</title>
<style>${css}</style>
<style>
  /* 报告版：所有模块一次全部显示，左边导航变成锚点 */
  html{scroll-behavior:smooth}
  .rp-sec{margin-bottom:40px;scroll-margin-top:14px}
  .rp-sec + .rp-sec{border-top:1px solid var(--line);padding-top:26px}
  .rp-h{margin:18px 0 8px;font-size:14px;color:var(--accent2)}
  nav{position:sticky;top:0;align-self:flex-start;max-height:100vh;overflow-y:auto}
  nav a{cursor:pointer;text-decoration:none}
  @media print{nav{display:none}}
</style></head>
<body>
${header ? header.outerHTML : ''}
${bar.outerHTML}
<div class="frame">
${nav}
<main>
${secs.join('\n')}
</main>
</div>
<div class="foot">
  CIP-Net Bulk RNA-seq QC · ${name} ·
  ${store.qc.meta.n_samples} samples on ${store.qc.meta.plates.length} plates ·
  ${store.qc.meta.n_genes.toLocaleString()} genes used for CLR and PCA.
  &nbsp;&middot;&nbsp; Static report. Hover a chart to read its values.
</div>
<script>${safe(plotlySrc)}</script>
<script>
(function () {
  var S = ${safe(JSON.stringify(specs))};
  var cfg = { responsive: true, displayModeBar: false };
  Object.keys(S).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) Plotly.newPlot(el, S[id].data, S[id].layout, cfg);
  });
})();
</script>
</body></html>`

    const filename = `CIP-Net_QC_report_${new Date().toISOString().slice(0, 10)}.html`
    return { html, filename, bytes: html.length, charts: nChart }
  } finally {
    await router.push(back) // 不管成没成功，都回到原来那一页
  }
}

// Saving is intentionally separate from generation above -- generateReport()
// just builds the HTML string; where it ends up (local download, a
// connected data-source plugin, etc.) is the caller's decision.
export function downloadReportLocally(html, filename) {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// ---- 样式：收集页面上的 CSS，把字体内联进去 ----
const toBase64 = buf => {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const CHUNK = 0x8000 // 一次转太多会爆栈
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

const mimeOf = u =>
  /\.woff2/i.test(u) ? 'font/woff2'
    : /\.woff/i.test(u) ? 'font/woff'
      : /\.ttf/i.test(u) ? 'font/ttf'
        : /\.svg/i.test(u) ? 'image/svg+xml'
          : 'application/octet-stream'

async function collectCss() {
  const parts = []
  for (const el of document.querySelectorAll('style')) {
    const txt = el.textContent || ''
    // Plotly 运行时会往 head 里插自己的样式（含 66KB 地图 CSS），报告用不到
    if ((el.id || '').startsWith('plotly')) continue
    if (/^\s*\.maplibregl-/.test(txt)) continue
    parts.push(txt)
  }
  // 开发模式下部分样式是 <link> 引进来的
  for (const el of document.querySelectorAll('link[rel="stylesheet"]')) {
    try {
      const r = await fetch(el.href)
      if (r.ok) parts.push(await r.text())
    } catch (e) { /* 拿不到就算了 */ }
  }
  let css = parts.join('\n')

  // 每个 @font-face 只留 woff2：ttf 和 woff 是给老浏览器的冗余，
  // 三份都内联的话报告要多出 800KB。base64 里不会出现 } 和 )，所以这两个正则是安全的。
  css = css.replace(/@font-face\s*\{[^}]*\}/gi, block =>
    /woff2/i.test(block)
      ? block.replace(/,?\s*url\([^)]*\)\s*format\((["']?)(woff|truetype|opentype)\1\)/gi, '')
      : block
  )

  // 还剩的外链资源（开发模式下的字体等）抓下来转成 base64，保证断网也能看
  const urls = [...new Set(
    [...css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map(m => m[2])
  )].filter(u => !/^data:/i.test(u) && !u.startsWith('#'))

  for (const u of urls) {
    try {
      const r = await fetch(new URL(u, document.baseURI).href)
      if (!r.ok) continue
      const uri = `data:${mimeOf(u)};base64,${toBase64(await r.arrayBuffer())}`
      css = css.split(u).join(uri)
    } catch (e) { /* 抓不到就保持原样 */ }
  }
  return css
}
