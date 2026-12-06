<script setup lang="ts">
import type { Scene } from '@/utils/stroopReport'

defineProps<{ scene: Scene }>()
</script>

<template>
  <svg class="scene" :viewBox="`0 0 ${scene.width} ${scene.height}`" role="img" :aria-label="scene.description">
    <template v-for="(shape, index) in scene.shapes" :key="index">
      <line
        v-if="shape.kind === 'line'"
        :x1="shape.x1" :y1="shape.y1" :x2="shape.x2" :y2="shape.y2"
        :stroke="shape.color" :stroke-width="shape.width"
      />
      <rect
        v-else-if="shape.kind === 'rect'"
        :x="shape.x" :y="shape.y" :width="shape.w" :height="shape.h"
        :fill="shape.color" :fill-opacity="shape.opacity"
      />
      <circle
        v-else-if="shape.kind === 'circle'"
        :cx="shape.x" :cy="shape.y" :r="shape.r" :fill="shape.color" :fill-opacity="shape.opacity"
      >
        <title v-if="shape.title">{{ shape.title }}</title>
      </circle>
      <g v-else-if="shape.kind === 'cross'" :stroke="shape.color" :stroke-width="shape.width" stroke-linecap="round">
        <title v-if="shape.title">{{ shape.title }}</title>
        <line :x1="shape.x - shape.r" :y1="shape.y - shape.r" :x2="shape.x + shape.r" :y2="shape.y + shape.r" />
        <line :x1="shape.x - shape.r" :y1="shape.y + shape.r" :x2="shape.x + shape.r" :y2="shape.y - shape.r" />
      </g>
      <text
        v-else
        :x="shape.x" :y="shape.y" :font-size="shape.size" :fill="shape.color"
        :text-anchor="shape.anchor" :font-weight="shape.bold ? 650 : 400"
      >{{ shape.text }}</text>
    </template>
  </svg>
</template>

<style scoped>
.scene {
  display: block;
  width: 100%;
  min-width: 640px;
  height: auto;
  background: #fff;
}
</style>
