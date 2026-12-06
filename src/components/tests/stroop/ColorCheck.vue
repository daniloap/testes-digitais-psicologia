<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  PALETTE,
  type ColorCheckItem,
  type ColorCheckResponse,
  type ColorId,
} from '@/utils/stroopResearch'

const props = defineProps<{ items: readonly ColorCheckItem[] }>()

const emit = defineEmits<{
  done: [responses: ColorCheckResponse[]]
}>()

const GAP_MS = 350

const index = ref(0)
const waiting = ref(false)
const responses: ColorCheckResponse[] = []
const item = computed(() => props.items[index.value] ?? null)
let timer = 0

function choose(chosen: ColorId, atMs: number) {
  const current = item.value
  if (!current || waiting.value) return
  responses.push({ sample: current.sample, chosen, atMs })
  waiting.value = true
  timer = window.setTimeout(() => {
    waiting.value = false
    index.value++
    if (index.value >= props.items.length) emit('done', [...responses])
  }, GAP_MS)
}

function pointer(color: ColorId, event: PointerEvent) {
  if (event.button !== 0) return
  if (event.cancelable) event.preventDefault()
  choose(color, event.timeStamp)
}

function keyboardClick(color: ColorId, event: MouseEvent) {
  if (event.detail === 0) choose(color, event.timeStamp)
}

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <div class="color-check">
    <p class="color-counter" aria-label="Progresso">{{ Math.min(index + 1, items.length) }} / {{ items.length }}</p>
    <div class="sample-frame">
      <span
        v-if="item && !waiting"
        class="sample"
        :style="{ backgroundColor: PALETTE[item.sample].hex }"
        aria-hidden="true"
      ></span>
    </div>
    <div class="options" role="group" aria-label="Cores para comparar" :style="{ '--options': item?.options.length ?? 4 }">
      <button
        v-for="(color, position) in item?.options ?? []"
        :key="`${index}-${color}`"
        type="button"
        class="option"
        :disabled="waiting"
        :style="{ backgroundColor: PALETTE[color].hex }"
        :aria-label="`Cor ${position + 1}`"
        @pointerdown="pointer(color, $event)"
        @click="keyboardClick(color, $event)"
      ></button>
    </div>
  </div>
</template>

<style scoped>
.color-check {
  display: grid;
  justify-items: center;
  gap: clamp(18px, 4vw, 34px);
  width: min(100%, 680px);
  padding: clamp(18px, 4vw, 36px) clamp(12px, 3vw, 32px) clamp(22px, 5vw, 44px);
  border: 1px solid #cfd7dc;
  border-radius: 24px;
  background: #e4e9ec;
  user-select: none;
  touch-action: manipulation;
}

.color-counter {
  justify-self: end;
  color: #465c67;
  font-size: .92rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.sample-frame {
  display: grid;
  place-items: center;
  width: clamp(120px, 26vw, 176px);
  height: clamp(120px, 26vw, 176px);
  border: 1px solid #bbc7cf;
  border-radius: 22px;
  background: #fafafa;
}

.sample {
  width: 72%;
  height: 72%;
  border-radius: 14px;
}

.options {
  display: grid;
  grid-template-columns: repeat(var(--options, 4), minmax(0, 1fr));
  gap: clamp(8px, 2.2vw, 20px);
  width: min(100%, 560px);
}

.option {
  aspect-ratio: 1;
  min-height: 52px;
  border: 2px solid #9baab3;
  border-radius: 14px;
  box-shadow: 0 3px 0 #2439471e;
  cursor: pointer;
  touch-action: manipulation;
}

.option:disabled {
  cursor: default;
}

.option:focus-visible {
  outline: 3px solid #174986;
  outline-offset: 3px;
}

@media (max-width: 490px) {
  .color-check {
    border-radius: 14px;
  }
}
</style>
