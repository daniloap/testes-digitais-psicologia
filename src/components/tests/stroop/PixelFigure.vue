<script setup lang="ts">
import { computed } from 'vue'

// A figure drawn pixel by pixel from rows of '0' and '1'.
const props = defineProps<{
  rows: readonly string[]
  color: string
}>()

const CELL = 10
const GAP = 0.9

const size = computed(() => (props.rows[0]?.length ?? 0) * CELL)
const pixels = computed(() =>
  props.rows.flatMap((row, line) =>
    [...row].flatMap((value, column) => (value === '1' ? [{ x: column * CELL, y: line * CELL }] : [])),
  ),
)
</script>

<template>
  <svg class="pixel-figure" :viewBox="`0 0 ${size} ${rows.length * CELL}`" aria-hidden="true">
    <rect
      v-for="pixel in pixels"
      :key="`${pixel.x}-${pixel.y}`"
      :x="pixel.x + GAP / 2"
      :y="pixel.y + GAP / 2"
      :width="CELL - GAP"
      :height="CELL - GAP"
      :fill="color"
    />
  </svg>
</template>

<style scoped>
.pixel-figure {
  display: block;
}
</style>
