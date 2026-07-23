<script setup>
// 占位模块：还没有计算。
</script>

<template>
    <h2 class="mt">5 · Batch effect &amp; ComBat</h2>
    <p class="lead">Do we need a batch correction? And does it help?</p>

    <div class="why">
        <b>Why we show this.</b>
        A batch is a plate here. If the plate changes the numbers, that is a technical effect, and we
        would like to remove it. The plan: run <b>ComBat</b> with <code>batch = plate</code>, and keep the
        tissue type so that real differences between tissues are not removed. Then run the earlier checks
        again on the corrected data. If the numbers barely move, the correction is not needed.
    </div>

    <div class="note">
        <b>Not yet implemented.</b>
        Module 3 shows no strong plate effect with either representation. So this dataset probably does
        not need a correction. This module will check that with a number, not by eye.
    </div>
</template>