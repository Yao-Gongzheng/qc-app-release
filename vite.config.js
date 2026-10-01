import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [vue(), viteSingleFile()],
  // 相对路径。默认的 '/' 会让 index.html 写死 src="/assets/..."，只有域名根目录能用。
  base: './',
  build: {
    // 打包出来 5MB（主要是 Plotly），超过默认 500kB 的警告线。不是问题，把线抬高别刷屏。
    chunkSizeWarningLimit: 6000,
    // 字体也内联，否则 HTML 还是会去外面找 KaTeX 的 .woff2，双击照样白屏。
    assetsInlineLimit: 100_000_000,
    // Don't wipe dist/ on rebuild: deployments keep a hand-edited
    // cyverse-config.json there (see README). The single-file build only
    // writes index.html + public/ files, so nothing stale accumulates.
    emptyOutDir: false,
  },
})