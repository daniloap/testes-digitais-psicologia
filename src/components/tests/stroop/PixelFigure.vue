<script setup lang="ts">
import { computed } from 'vue'

// A figure drawn pixel by pixel from rows of '0' and '1'. On a coloured background the
// figure gets a white outline, so its shape and its colour stay as clear as on white.
const props = defineProps<{
  rows: readonly string[]
  color: string
  outline?: boolean
}>()

const CELL = 10
const GAP = 0.9
const HALO = 3.6
const MARGIN = 4

const columns = computed(() => props.rows[0]?.length ?? 0)
const pixels = computed(() =>
  props.rows.flatMap((row, line) =>
    [...row].flatMap((value, column) => (value === '1' ? [{ x: column * CELL, y: line * CELL }] : [])),
  ),
)
</script>

<template>
  <svg
    class="pixel-figure"
    :viewBox="`${-MARGIN} ${-MARGIN} ${columns * CELL + 2 * MARGIN} ${rows.length * CELL + 2 * MARGIN}`"
    aria-hidden="true"
  >
    <template v-if="outline">
      <rect
        v-for="pixel in pixels"
        :key="`halo-${pixel.x}-${pixel.y}`"
        :x="pixel.x - HALO"
        :y="pixel.y - HALO"
        :width="CELL + 2 * HALO"
        :height="CELL + 2 * HALO"
        rx="1.6"
        fill="#fafafa"
      />
    </template>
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
