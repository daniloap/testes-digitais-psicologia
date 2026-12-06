<script setup lang="ts">
import { computed } from 'vue'
import PixelFigure from './PixelFigure.vue'
import {
  FIGURES,
  NEUTRAL_COLOR,
  PALETTE,
  type Block,
  type ColorId,
  type KeyFigure,
  type Rule,
  type Trial,
} from '@/utils/stroopResearch'

const props = defineProps<{
  block: Block
  colors: readonly ColorId[]
  figures: readonly KeyFigure[]
  trial: Trial | null
  rule: Rule | null
  feedback: boolean | null
}>()

const emit = defineEmits<{
  response: [position: number, time: number, input: string, primary: boolean]
  miss: [input: string]
}>()

// The four response keys keep their colour and their figure for the whole session.
// A baseline block shows only one of the two.
const keys = computed(() =>
  props.colors.map((color, position) => ({
    position,
    color: props.block.keys === 'figure' ? null : color,
    figure: props.block.keys === 'color' ? null : props.figures[position]!,
  })),
)
const sampleColor = computed(() => {
  const color = props.trial?.sampleColor
  if (!color) return null
  return color === 'gray' ? NEUTRAL_COLOR.hex : PALETTE[color].hex
})
const sampleRows = computed(() => {
  const figure = props.trial?.sampleFigure
  return !figure || figure === 'patch' ? null : FIGURES[figure]
})
// Colour behind the sample: one of the key colours, or none (white).
const background = computed(() => {
  const color = props.trial?.sampleBackground
  return color && color !== 'white' ? PALETTE[color].hex : null
})

function pointer(position: number, event: PointerEvent) {
  if (event.button !== 0) return
  if (event.cancelable) event.preventDefault()
  emit('response', position, event.timeStamp, event.pointerType || 'pointer', event.isPrimary)
}

// Touches on the panel that land outside every response area.
function outside(event: PointerEvent) {
  if (event.target instanceof Element && event.target.closest('button')) return
  emit('miss', event.pointerType || 'pointer')
}

function keyboardClick(position: number, event: MouseEvent) {
  if (event.detail === 0) emit('response', position, event.timeStamp, 'keyboard', true)
}
</script>

<template>
  <div class="experiment" :class="{ cued: rule }" :data-rule="rule ?? ''" :data-keys="block.keys" @pointerdown="outside">
    <p v-if="rule" class="rule-cue" :class="rule">
      <span v-if="rule === 'color'" class="cue-dots" aria-hidden="true">
        <i v-for="color in colors" :key="color" :style="{ backgroundColor: PALETTE[color].hex }"></i>
      </span>
      <svg v-else class="cue-pixels" viewBox="0 0 30 20" aria-hidden="true">
        <rect x="0" y="10.5" width="9" height="9" /><rect x="10.5" y="10.5" width="9" height="9" />
        <rect x="10.5" y="0" width="9" height="9" /><rect x="21" y="0" width="9" height="9" />
      </svg>
      <span>{{ rule === 'color' ? 'COR' : 'FIGURA' }}</span>
    </p>
    <template v-if="block.keys !== 'none'">
      <button
        v-for="key in keys"
        :key="key.position"
        class="key"
        :class="`position-${key.position}`"
        :data-position="key.position"
        :data-color="key.color ?? ''"
        :data-figure="key.figure ?? ''"
        :aria-label="`Caixa ${key.position + 1}`"
        :aria-disabled="!trial"
        type="button"
        @pointerdown="pointer(key.position, $event)"
        @click="keyboardClick(key.position, $event)"
      >
        <PixelFigure
          v-if="key.figure"
          class="drawing"
          :rows="FIGURES[key.figure]"
          :color="key.color ? PALETTE[key.color].hex : NEUTRAL_COLOR.hex"
        />
        <span v-else-if="key.color" class="patch" :style="{ backgroundColor: PALETTE[key.color].hex }" aria-hidden="true"></span>
      </button>
    </template>
    <template v-else>
      <span v-for="position in 4" :key="position" class="slot" :class="`position-${position - 1}`" aria-hidden="true"></span>
      <button
        v-if="trial"
        type="button"
        class="simple-target"
        :class="`position-${trial.targetPosition}`"
        aria-label="Alvo"
        :data-position="trial.targetPosition"
        @pointerdown="pointer(trial.targetPosition, $event)"
        @click="keyboardClick(trial.targetPosition, $event)"
      ></button>
    </template>

    <div class="middle">
      <div
        class="sample"
        :data-color="trial?.sampleColor ?? ''"
        :data-figure="trial?.sampleFigure ?? ''"
        :data-background="trial?.sampleBackground ?? ''"
        :style="background && feedback === null ? { backgroundColor: background } : undefined"
      >
        <span v-if="feedback !== null" class="trial-feedback" :class="{ missed: !feedback }" role="status">
          {{ feedback ? 'Acertou' : 'Tente de novo' }}
        </span>
        <PixelFigure
          v-else-if="sampleRows && sampleColor"
          class="drawing"
          :rows="sampleRows"
          :color="sampleColor"
          :outline="background !== null"
        />
        <span v-else-if="sampleColor" class="patch" :style="{ backgroundColor: sampleColor }" aria-hidden="true"></span>
        <span v-else class="fixation" aria-hidden="true">+</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.experiment {
  isolation: isolate;
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(92px, 25%, 170px) minmax(0, 1fr);
  grid-template-rows: repeat(2, auto);
  --first-row: 1;
  gap: clamp(12px, 3vw, 26px);
  width: 100%;
  padding: clamp(12px, 3.2vw, 26px);
  border: 1px solid #cfd7dc;
  border-radius: 24px;
  background: #e4e9ec;
  user-select: none;
  touch-action: manipulation;
}

.key, .slot {
  aspect-ratio: 1;
  min-width: 0;
}

.key {
  display: grid;
  place-items: center;
  padding: 0;
  background: #fafafa;
  border: 2px solid #9baab3;
  border-radius: 14px;
  box-shadow: 0 3px 0 #2439471e;
  cursor: pointer;
  touch-action: manipulation;
}

.key:focus-visible, .simple-target:focus-visible {
  outline: 3px solid #174986;
  outline-offset: 3px;
}

.experiment.cued {
  grid-template-rows: auto repeat(2, auto);
  --first-row: 2;
}

.drawing {
  width: 86%;
  height: 86%;
  pointer-events: none;
}

.patch {
  width: 62%;
  aspect-ratio: 1;
  border-radius: 16%;
  pointer-events: none;
}

.position-0 { grid-area: var(--first-row) / 1; }
.position-1 { grid-area: var(--first-row) / 3; }
.position-2 { grid-area: calc(var(--first-row) + 1) / 1; }
.position-3 { grid-area: calc(var(--first-row) + 1) / 3; }

.middle {
  grid-area: var(--first-row) / 2 / calc(var(--first-row) + 2) / 3;
  display: grid;
  justify-items: center;
  align-items: center;
  min-width: 0;
  pointer-events: none;
}

/* The rule in force, across the whole panel: a light round band for colour, a dark
   square band for figure, so a change of rule is seen without looking for it. */
.rule-cue {
  grid-area: 1 / 1 / 2 / 4;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(10px, 2.4vw, 16px);
  margin: 0;
  padding: clamp(9px, 2.2vw, 14px) 16px;
  border: 3px solid #203844;
  border-radius: 999px;
  background: #fafafa;
  color: #203844;
  font-size: clamp(1.25rem, 4.6vw, 1.9rem);
  font-weight: 800;
  letter-spacing: .08em;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
}

.rule-cue.figure {
  border-radius: 10px;
  background: #203844;
  color: #fafafa;
}

.cue-dots {
  display: flex;
  gap: 5px;
}

.cue-dots i {
  width: clamp(14px, 3.4vw, 20px);
  height: clamp(14px, 3.4vw, 20px);
  border-radius: 50%;
}

.cue-pixels {
  display: block;
  width: clamp(34px, 8vw, 48px);
  height: clamp(23px, 5.4vw, 32px);
  fill: currentColor;
}

.sample {
  width: 100%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  background: #fafafa;
  border: 1px solid #bbc7cf;
  border-radius: 18px;
}

.fixation {
  font-size: 2.2rem;
  font-weight: 600;
  color: #465764;
}

.simple-target {
  place-self: center;
  width: 72px;
  height: 72px;
  border: 3px solid #0f4a60;
  border-radius: 50%;
  background: #1a7586;
  cursor: pointer;
  touch-action: manipulation;
}

.trial-feedback {
  max-width: 94%;
  padding: 8px 6px;
  border: 2px solid #39774c;
  border-radius: 10px;
  background: #edf6eb;
  color: #265036;
  font-size: clamp(.8rem, 2.3vw, 1rem);
  font-weight: 800;
  line-height: 1.15;
  text-align: center;
}

.trial-feedback.missed {
  border-color: #a26826;
  background: #fdf4e7;
  color: #704919;
}

@media (max-width: 490px) {
  .experiment {
    border-radius: 14px;
  }
}
</style>
