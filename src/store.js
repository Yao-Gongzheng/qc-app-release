// 全 app 共享的当前数据。null = 还没加载任何数据。
// 和 demo 一样：算好的结果存在 sessionStorage，刷新后仍在，各视图从这里读。
import { reactive } from 'vue'

function load() {
  try {
    const s = sessionStorage.getItem('qc_uploaded')
    if (s) return { qc: JSON.parse(s), source: sessionStorage.getItem('qc_source') || 'upload' }
  } catch (e) {}
  return { qc: null, source: null }
}

export const store = reactive(load())

// 存结果。store 是响应式的，直接改就行，不用刷新页面。
// （早先这里是 location.reload()：刷新后路由是从 URL 的 # 读回来的，会停在 Upload 页不动，
//   所以算完还得手点一下 Overview。改成不刷新，由调用方跳转。）
export function setQC(jsonText, source) {
  sessionStorage.setItem('qc_uploaded', jsonText)
  sessionStorage.setItem('qc_source', source)
  store.qc = JSON.parse(jsonText)
  store.source = source
}

// 清空，回到"没数据"状态
export function clearQC() {
  sessionStorage.removeItem('qc_uploaded')
  sessionStorage.removeItem('qc_source')
  store.qc = null
  store.source = null
}