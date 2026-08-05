<script setup>
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { store } from '../store'
const qc = store.qc

const tex = (s, display = false) =>
    katex.renderToString(s, { displayMode: display, throwOnError: false })

// String.raw：反斜杠按 LaTeX 原样写
const F = {
    depth: String.raw`\mathbf{t}=(t_1,\ldots,t_N),\qquad \sum_{i=1}^{N} t_i \;=\; T`,
    expr: String.raw`\mathbf{p}_i=(p_{i1},\ldots,p_{iG}),\qquad \sum_{g=1}^{G} p_{ig} \;=\; t_i`,
    closure: String.raw`\mathcal{C}(\mathbf{w})\;=\;\frac{\mathbf{w}}{\mathbf{w}\cdot\mathbf{j}}`,
    gmean: String.raw`g(\mathbf{x})\;=\;\big(x_1x_2\cdots x_D\big)^{1/D}`,
    clr: String.raw`\operatorname{clr}(\mathbf{x})\;=\;\Big(\log\tfrac{x_1}{g(\mathbf{x})},\;\ldots,\;\log\tfrac{x_D}{g(\mathbf{x})}\Big)`,
    clr2: String.raw`\operatorname{clr}(\mathbf{x})_k\;=\;\log x_k\;-\;\frac{1}{D}\sum_{l=1}^{D}\log x_l`,
    singular: String.raw`\Gamma=\big[\operatorname{cov}(y_k,y_l)\big]_{k,l=1}^{D}`,
    alr: String.raw`\operatorname{alr}(\mathbf{x})_k\;=\;\log\frac{x_k}{x_D}`,
    aitch: String.raw`d_A(\mathbf{x}_i,\mathbf{x}_j)\;=\;\big\lVert\operatorname{clr}(\mathbf{x}_i)-\operatorname{clr}(\mathbf{x}_j)\big\rVert_2\;=\;\Big[\sum_{k=1}^{D}\big(\operatorname{clr}(\mathbf{x}_i)_k-\operatorname{clr}(\mathbf{x}_j)_k\big)^{2}\Big]^{1/2}`,
    delta: String.raw`\delta \;=\; \frac{0.55}{\text{total reads}}`,
    def1: String.raw`\mathbf{x}=\operatorname{clr}(\mathbf{t})\in\mathbb{R}^{N}`,
    def1b: String.raw`\text{sample }i\text{ is an outlier}\iff x_i<Q_1-1.5\,\mathrm{IQR}(\mathbf{x})\ \ \text{or}\ \ x_i>Q_3+1.5\,\mathrm{IQR}(\mathbf{x})`,
    rho: String.raw`d_{\pi,i}=\big\lVert\operatorname{clr}(\mathbf{p}_i)-\bar{c}_{\pi(i)}\big\rVert_2,
        \qquad \bar{c}_{\pi}=\frac{1}{n_\pi}\sum_{l\in\pi}\operatorname{clr}(\mathbf{p}_l)`,
    dT: String.raw`d_{\mathcal{T},i}=\big\lVert\operatorname{clr}(\mathbf{p}_i)-\bar{c}_{\mathcal{T}}\big\rVert_2,
        \qquad \mathcal{T}=\{\,i:\ t_i\ \text{in the top quartile}\,\}`,
}
</script>

<template>
    <h2 class="mt">Method &amp; framing</h2>
    <p class="lead">What each number is, and where it comes from.</p>

    <div class="card">
        <h3>1 · Two compositions, not one</h3>
        <p>
            A sequencing run has a fixed number of reads. The samples in the run share them. So a read
            count is a share, not an amount. This happens <b>twice</b>, at two levels, and the two levels
            must not be mixed up.
        </p>
        <p>
            First, the run's reads are split among the <span v-html="tex('N')"></span> samples.
            Write <span v-html="tex('t_i')"></span> for the total reads of sample <span v-html="tex('i')"></span>:
        </p>
        <div class="eq" v-html="tex(F.depth, true)"></div>
        <p>Second, each sample's own reads are split among the <span v-html="tex('G')"></span> genes:</p>
        <div class="eq" v-html="tex(F.expr, true)"></div>
        <p class="last">Module 1 works on the first one. Modules 2 to 4 work on the second one.</p>
        <p class="src">LaRoche et al. (2019), p. 302.</p>
    </div>

    <div class="card">
        <h3>2 · The simplex, and closure</h3>
        <p>
            A vector whose parts are positive and add up to a fixed total lives in a space called the
            <b>simplex</b>, written <span v-html="tex('\\mathcal{S}^{D-1}')"></span> for
            <span v-html="tex('D')"></span> parts. The operation that turns absolute amounts
            <span v-html="tex('\\mathbf{w}')"></span> into shares is <b>closure</b>
            (<span v-html="tex('\\mathbf{j}')"></span> is a column of ones):
        </p>
        <div class="eq" v-html="tex(F.closure, true)"></div>
        <p class="last">
            Closure is why a plain difference between two raw count vectors is not meaningful: two samples
            can differ only because one was sequenced deeper. A useful comparison has to give the same
            answer for <span v-html="tex('\\mathbf{x}')"></span> and
            <span v-html="tex('c\\,\\mathbf{x}')"></span>.
        </p>
        <p class="src">Lovell et al. (2010), Def. 3.</p>
    </div>

    <div class="card">
        <h3>3 · The centred log-ratio</h3>
        <p>
            Divide each part by the <b>geometric mean</b> of its own sample, then take the log. The
            geometric mean is the <span v-html="tex('D')"></span>-th root of the product of all parts:
        </p>
        <div class="eq" v-html="tex(F.gmean, true)"></div>
        <p>That gives the <b>centred log-ratio</b>:</p>
        <div class="eq" v-html="tex(F.clr, true)"></div>
        <p>Written out, it is: take the log, then subtract the sample's own mean log.</p>
        <div class="eq" v-html="tex(F.clr2, true)"></div>
        <p>This is done <b>inside one sample</b>. It is never done across samples or across plates.</p>
        <p class="last">
            One consequence matters later. The covariance matrix of the
            <span v-html="tex('\\operatorname{clr}')"></span> values,
            <span v-html="tex(F.singular)"></span>, is singular, so care is needed with general
            multivariate methods. The additive log-ratio avoids this by dividing by one chosen part
            instead, at the cost of treating that part differently from the rest:
            <span v-html="tex(F.alr)"></span>.
        </p>
        <p class="src">LaRoche et al. (2019), Eqs. 4–6. Geometric mean: Lovell et al. (2010), Def. 5.</p>
    </div>

    <div class="card">
        <h3>4 · Distance</h3>
        <p>
            Once samples are on the <span v-html="tex('\\operatorname{clr}')"></span> scale, ordinary
            straight-line distance is meaningful again. It is called the <b>Aitchison distance</b>:
        </p>
        <div class="eq" v-html="tex(F.aitch, true)"></div>
        <p class="last">
            This is the only distance in this tool. Every heatmap, every centre, and both distances in
            section 6 are this quantity.
        </p>
        <p class="src">LaRoche et al. (2019), Eqs. 7–8.</p>
    </div>

    <div class="card">
        <h3>5 · Zeros</h3>
        <p>
            <span v-html="tex('\\log 0')"></span> is undefined, and count matrices hold many zeros. Here
            they are <b>2.4%</b> of the entries. Zeros are replaced first, and
            <span v-html="tex('\\operatorname{clr}')"></span> is applied afterwards, to data that has none.
            The replacement changes <b>only the zeros</b>, then scales the other parts down so the total
            still holds. The ratios between the non-zero parts do not move at all. That matters, because
            those ratios are what <span v-html="tex('\\operatorname{clr}')"></span> is made of.
            The value put in place of a zero is
        </p>
        <div class="eq" v-html="tex(F.delta, true)"></div>
        <p>
            One read is the smallest thing the machine can see, so
            <span v-html="tex('1/\\text{total reads}')"></span> is the smallest share it can report. The
            rule puts a zero at 55% of that limit. A deeper sample sees more, so its limit is lower.
        </p>
        <p class="last">
            Adding <span v-html="tex('\\tfrac12')"></span> to every count is a common alternative. It is a
            different operation, because it moves the ratios between the non-zero parts. On this dataset
            the two agree: every flag is identical, and the two sets of distances match at
            <span v-html="tex('r=0.9999')"></span>.
        </p>
        <p class="src">
            LaRoche et al. (2019), pp. 303–304, following Martín-Fernández et al.
            Implemented with <code>zCompositions::multRepl</code>.
        </p>
    </div>

    <div class="card">
        <h3>6 · The three checks</h3>

        <p>
            <b>Library size.</b> Take the depth composition
            <span v-html="tex('\\mathbf{t}')"></span> from section 1 and put it on the
            <span v-html="tex('\\operatorname{clr}')"></span> scale:
        </p>
        <div class="eq" v-html="tex(F.def1, true)"></div>
        <p>Then apply Tukey's rule to that, inside each plate:</p>
        <div class="eq" v-html="tex(F.def1b, true)"></div>
        <p>
            The quartiles are those of <span v-html="tex('\\mathbf{x}')"></span>, the transformed vector,
            not of the raw totals. The transform is the point: without it this is an ordinary boxplot.
            The rule works in both directions, so a sample with unusually many reads is flagged too.
            The paper calls this a quality-control failure; this tool reports it as an <b>outlier</b>,
            because no threshold for excluding a sample has been agreed yet.
        </p>
        <p class="src">LaRoche et al. (2019), Definition 1.</p>

        <p>
            <b>Distance to the plate centre.</b> A plate's centre is the average of its own samples'
            <span v-html="tex('\\operatorname{clr}')"></span> vectors. Sample
            <span v-html="tex('i')"></span> sits on plate <span v-html="tex('\\pi(i)')"></span>:
        </p>
        <div class="eq" v-html="tex(F.rho, true)"></div>
        <p>
            A large <span v-html="tex('d_{\\pi}')"></span> is marked <b>watch</b>, again by Tukey's rule
            inside the plate. Comparing inside the plate is deliberate: a plate that is low overall should
            not make its own samples look bad.
        </p>

        <p>
            <b>Distance to the deep centre.</b> The reference is the quarter of samples with the most reads:
        </p>
        <div class="eq" v-html="tex(F.dT, true)"></div>
        <p class="last">
            <span v-html="tex('d_{\\mathcal{T}}')"></span> never flags a sample. It answers a different
            question: does the gene mix change when a sample is sequenced deeper? If it does not, the dots
            stay level. Note that the reference set is itself the deepest quarter, so a small downward tilt
            is there by construction.
        </p>
        <p class="src">LaRoche et al. (2019), Sect. 4.</p>
    </div>

    <div class="card">
        <h3>7 · Choices we made</h3>
        <p>These are not set by the paper. They are listed here so that you can disagree with them.</p>
        <ul>
            <li>
                <b>Log base.</b> We use <span v-html="tex('\\log_2')"></span>. This multiplies every distance
                by the same constant, so no quartile and no fence changes.
            </li>
            <li>
                <b>The deep centre</b> is taken across all plates, to match the heatmap beside it, which is
                also across plates.
            </li>
            <li>
                <b>The distance to the plate centre</b> is our own addition. It gives a within-plate view.
            </li>
        </ul>
        <p class="last">
            <b>Design.</b> Any expression matrix with its metadata can be loaded. The whole pipeline is one
            R script, so every number here can be rebuilt from the raw counts. Open-source, and built to
            the FAIR principles.
        </p>
    </div>

    <div class="card">
        <h3>References</h3>
        <ol class="ref">
            <li>
                LaRoche D, Billheimer D, Michels K, LaFleur B (2019). Quality control metrics for
                extraction-free targeted RNA-seq under a compositional framework. In: Liu R, Tsong Y (eds),
                <i>Pharmaceutical Statistics</i>, Springer Proceedings in Mathematics &amp; Statistics 218,
                299–314.
            </li>
            <li>
                Lovell D, Müller W, Taylor J, Zwart A, Helliwell C (2010). Caution! Compositions! Can
                constraints on omics data lead analyses astray? <i>CSIRO Report</i> EP10994.
            </li>
            <li>
                Li G, Li Y, Chen K (2023). It's all relative: regression analysis with compositional
                predictors. <i>Biometrics</i> 79(2), 1318–1329.
            </li>
        </ol>
    </div>

    <div class="note">
        This build: <b>{{ qc.meta.n_samples }}</b> samples on <b>{{ qc.meta.plates.length }}</b> plates.
        Library size uses the raw counts (<b>{{ qc.meta.n_genes_raw.toLocaleString() }}</b> genes).
        <span v-html="tex('\\operatorname{clr}')"></span> and PCA use the filtered set of
        <b>{{ qc.meta.n_genes.toLocaleString() }}</b> genes.
    </div>
</template>

<style scoped>
h3 {
    margin: 0 0 10px;
    font-size: 15px;
    color: var(--accent2);
}

p {
    font-size: 13.4px;
    line-height: 1.7;
    color: #3d4757;
    margin: 0 0 11px;
}

p.last {
    margin-bottom: 0;
}

ul {
    font-size: 13.4px;
    line-height: 1.7;
    color: #3d4757;
    margin: 0 0 11px;
    padding-left: 20px;
}

li {
    margin-bottom: 6px;
}

ol.ref {
    font-size: 12.8px;
    line-height: 1.65;
    color: #3d4757;
    margin: 0;
    padding-left: 20px;
}

ol.ref li {
    margin-bottom: 8px;
}

/* 行间公式：留白，窄屏可横向滚，不撑破卡片 */
.eq {
    margin: 14px 0 15px;
    overflow-x: auto;
    overflow-y: hidden;
}

/* 出处：一行，和正文分开 */
p.src {
    margin: 9px 0 0;
    font-size: 12px;
    color: #8a94a3;
}
</style>