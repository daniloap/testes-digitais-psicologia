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
  <div class="experiment" :data-rule="rule ?? ''" :data-keys="block.keys" @pointerdown="outside">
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
      <div class="sample" :data-color="trial?.sampleColor ?? ''" :data-figure="trial?.sampleFigure ?? ''">
        <span v-if="feedback !== null" class="trial-feedback" :class="{ missed: !feedback }" role="status">
          {{ feedback ? 'Acertou' : 'Tente de novo' }}
        </span>
        <PixelFigure v-else-if="sampleRows && sampleColor" class="drawing" :rows="sampleRows" :color="sampleColor" />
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
  gap: clamp(12px, 3vw, 26px);
  width: min(100%, 680px);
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

.drawing {
  width: 74%;
  height: 74%;
  pointer-events: none;
}

.patch {
  width: 62%;
  aspect-ratio: 1;
  border-radius: 16%;
  pointer-events: none;
}

.position-0 { grid-area: 1 / 1; }
.position-1 { grid-area: 1 / 3; }
.position-2 { grid-area: 2 / 1; }
.position-3 { grid-area: 2 / 3; }

.middle {
  grid-area: 1 / 2 / 3 / 3;
  display: grid;
  grid-template-rows: 1fr auto 1fr;
  justify-items: center;
  align-items: center;
  min-width: 0;
  pointer-events: none;
}

/* The rule of the trial: a round label for colour, a square one for figure. */
.rule-cue {
  grid-row: 1;
  align-self: start;
  display: grid;
  justify-items: center;
  gap: 5px;
  padding: 7px 12px 6px;
  border: 2px solid #56616a;
  border-radius: 999px;
  background: #fafafa;
  color: #203844;
  font-size: clamp(.84rem, 2.5vw, 1.2rem);
  font-weight: 800;
  letter-spacing: .06em;
  line-height: 1;
  white-space: nowrap;
  align-content: start;
}

.rule-cue.figure {
  border-radius: 7px;
}

.cue-dots {
  display: flex;
  gap: 4px;
}

.cue-dots i {
  width: clamp(9px, 2vw, 13px);
  height: clamp(9px, 2vw, 13px);
  border-radius: 50%;
}

.cue-pixels {
  display: block;
  width: clamp(26px, 6vw, 38px);
  height: clamp(17px, 4vw, 25px);
  fill: #56616a;
}

.sample {
  grid-row: 2;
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
