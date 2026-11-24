// WebR 在浏览器里跑的 R 管线。
// 和 qc-app/scripts/precompute.R 的模块 1-4 逐字段等价（本地验证过，最大差 0）。
// 只用 base R + zCompositions + jsonlite，不做 ComBat（sva 不在 WebR 的包仓库里）。
// RAW_PATH / CPM_PATH / META_PATH 三个路径由调用方在前面写好。
export const PIPELINE_R = `
suppressMessages(library(zCompositions))

read_matrix = function(path) as.matrix(read.csv(path, check.names = FALSE, row.names = 1))

raw = read_matrix(RAW_PATH)
cpm = read_matrix(CPM_PATH)
meta_df = read.csv(META_PATH, check.names = FALSE, stringsAsFactors = FALSE)

samples = colnames(cpm)
raw = raw[, samples]
meta_df = meta_df[match(samples, meta_df$sample), ]
plate = meta_df$plate
group = meta_df$group
patient = if ("patient" %in% names(meta_df)) meta_df$patient else rep(NA, length(samples))
n = length(samples)

libM = colSums(raw) / 1e6
detected = colSums(cpm > 0)

common = intersect(rownames(cpm), rownames(raw))
X = raw[common, ]
tot = colSums(X)
P = t(sweep(X, 2, tot, "/"))
dl = matrix(1 / tot, nrow = nrow(P), ncol = ncol(P))
P0 = as.matrix(multRepl(P, label = 0, dl = dl, frac = 0.55, z.delete = FALSE))
rownames(P0) = rownames(P)
Lg = log2(P0)
C = sweep(Lg, 1, rowMeans(Lg))
D = unname(as.matrix(dist(C)))

var_expl = function(p) round(head((p$sdev^2 / sum(p$sdev^2)) * 100, 5), 1)
pca_cpm = prcomp(t(cpm), center = TRUE, scale. = FALSE)
pca_clr = prcomp(C, center = TRUE, scale. = FALSE)

ord = order(libM)
rnk = integer(n); rnk[ord] = 0:(n - 1)
top = ord[(ceiling(0.75 * n) + 1):n]
dist_to = function(M, center) sqrt(rowSums(sweep(M, 2, center)^2))
dist_center = dist_to(C, colMeans(C[top, ]))

pcd = numeric(n)
for (pl in unique(plate)) { idx = which(plate == pl); pcd[idx] = dist_to(C[idx, ], colMeans(C[idx, ])) }

libsize_status = character(n)
for (pl in unique(plate)) {
  idx = which(plate == pl)
  x = log(libM[idx]) - mean(log(libM[idx]))
  lo = quantile(x, 0.25) - 1.5 * IQR(x); hi = quantile(x, 0.75) + 1.5 * IQR(x)
  libsize_status[idx] = ifelse(x < lo | x > hi, "outlier", "pass")
}
dist_status = character(n)
for (pl in unique(plate)) {
  idx = which(plate == pl)
  hi = quantile(pcd[idx], 0.75) + 1.5 * IQR(pcd[idx])
  dist_status[idx] = ifelse(pcd[idx] > hi, "watch", "pass")
}
# 这一阶段不做剔除判定：库大小的 outlier 和 CLR 的 watch 同级，汇总后都是 watch。
# （fail 这一级留着，将来定下阈值再用。）
sev = c(pass = 0, outlier = 1, watch = 1, fail = 2); inv = c("pass", "watch", "fail")
status = inv[pmax(sev[libsize_status], sev[dist_status]) + 1]

pal_group = c("#4E79A7","#F28E2B","#59A14F","#E15759","#B07AA1","#76B7B2","#EDC948","#FF9DA7","#9C755F","#BAB0AC")
# 板的配色。前 6 个不动（Plate1-6 从 8 月起一直是这些颜色）。第 8 个原来是 #A50F15，
# 在红绿色盲模拟下和第 5 个 #993404 几乎一样（CIEDE2000 只有 1.2），9 块板时两者会同时出现，
# 所以换成 #9922FF，再补第 9 个 #BB6600。9 色里最近的一对仍是原来就有的 Plate1/Plate6
# （正常视觉和两种红绿色盲模拟下 CIEDE2000 都 >= 14）。板多于 9 块时循环取用。
pal_plate = c("#56B4E9","#009E73","#E69F00","#54278F","#993404","#CC79A7","#636363","#9922FF","#BB6600")
groups = sort(unique(group)); plates = sort(unique(plate))
group_colors = as.list(setNames(pal_group[(seq_along(groups) - 1) %% length(pal_group) + 1], groups))
plate_colors = as.list(setNames(pal_plate[(seq_along(plates) - 1) %% length(pal_plate) + 1], plates))

samples_list = lapply(seq_len(n), function(i) list(
  id = samples[i], group = group[i], patient = patient[i], plate = plate[i],
  libsize_M = round(libM[i], 2), detected = as.integer(detected[i]), signal_rank = as.integer(rnk[i]),
  dist_to_center = round(dist_center[i], 2), plate_centroid_dist = round(pcd[i], 2),
  libsize_status = libsize_status[i], dist_status = dist_status[i], status = status[i],
  pc1 = pca_cpm$x[i, 1], pc2 = pca_cpm$x[i, 2], pc3 = pca_cpm$x[i, 3],
  pc1_clr = pca_clr$x[i, 1], pc2_clr = pca_clr$x[i, 2], pc3_clr = pca_clr$x[i, 3]
))
plate_summary = lapply(plates, function(pl) {
  idx = which(plate == pl)
  list(plate = pl, n = length(idx),
    median_libsize_M = round(median(libM[idx]), 1), median_centroid_dist = round(median(pcd[idx]), 1),
    n_watch = sum(status[idx] == "watch"), n_fail = sum(status[idx] == "fail"))
})

qc = list(
  meta = list(n_samples = n, n_genes = length(common), n_genes_raw = nrow(raw),
    groups = groups, plates = plates, group_colors = group_colors, plate_colors = plate_colors),
  samples = samples_list,
  var_explained_cpm = var_expl(pca_cpm), var_explained_clr = var_expl(pca_clr),
  distance_matrix = list(order_by_libsize = samples[order(libM)], matrix = round(D, 2), labels = samples),
  plate_summary = plate_summary
)
`