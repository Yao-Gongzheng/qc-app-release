import { createRouter, createWebHashHistory } from 'vue-router'

import OverviewView from './views/OverviewView.vue'
import LibrarySizeView from './views/LibrarySizeView.vue'
import DistanceView from './views/DistanceView.vue'
import PcaView from './views/PcaView.vue'
import PlateClrView from './views/PlateClrView.vue'
import BatchView from './views/BatchView.vue'
import MethodView from './views/MethodView.vue'
import UploadView from './views/UploadView.vue'          // ← 新增
import { store } from './store'   

const routes = [
  { path: '/', redirect: '/overview' },
  { path: '/upload', component: UploadView },
  { path: '/overview', component: OverviewView },
  { path: '/library-size', component: LibrarySizeView },
  { path: '/sample-distance', component: DistanceView },
  { path: '/pca', component: PcaView },
  { path: '/within-plate-clr', component: PlateClrView },
  { path: '/batch', component: BatchView },
  { path: '/method', component: MethodView },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  linkActiveClass: 'active',
})

// 还没有数据时，不管点哪一页都先回到上传页
router.beforeEach(to => {
  if (!store.qc && to.path !== '/upload') return '/upload'
})

export default router