<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { RadarChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([RadarChart, TooltipComponent, CanvasRenderer])

const props = defineProps({
  dimensions: {
    type: Array,
    default: () => [],
  },
})

const el = ref(null)
let chart = null

function render() {
  if (!chart || !props.dimensions.length) return
  chart.setOption(
    {
      tooltip: { trigger: 'item' },
      radar: {
        indicator: props.dimensions.map((item) => ({
          name: item.name,
          max: 100,
        })),
        radius: '64%',
        splitNumber: 4,
        axisName: { color: '#606266' },
        splitLine: { lineStyle: { color: '#e4e7ed' } },
        splitArea: { areaStyle: { color: ['#fafafa', '#ffffff'] } },
      },
      series: [
        {
          type: 'radar',
          symbolSize: 6,
          data: [
            {
              name: '能力得分',
              value: props.dimensions.map((item) => item.score),
              areaStyle: { opacity: 0.18 },
              lineStyle: { width: 2 },
            },
          ],
        },
      ],
    },
    true,
  )
}

function resize() {
  chart?.resize()
}

onMounted(() => {
  chart = init(el.value)
  render()
  window.addEventListener('resize', resize)
})

watch(() => props.dimensions, render, { deep: true })

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="el" class="score-radar"></div>
</template>
