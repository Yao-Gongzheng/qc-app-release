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

// 存结果 + 刷新，让所有视图用新数据重画（和 demo 的 location.reload 一致）
export function setQC(jsonText, source) {
  sessionStorage.setItem('qc_uploaded', jsonText)
  sessionStorage.setItem('qc_source', source)
  location.reload()
}

// 清空，回到"没数据"状态
export function clearQC() {
  sessionStorage.removeItem('qc_uploaded')
  sessionStorage.removeItem('qc_source')
  location.reload()
}