<script setup lang="ts">
import { computed } from 'vue'
import {
  CATEGORY_LABELS,
  PALETTE,
  type Block,
  type Category,
  type Trial,
} from '@/utils/stroopResearch'
import ShirtIcon from '@/assets/svg/shirt.svg?component'
import PantsIcon from '@/assets/svg/pants.svg?component'
import SocksIcon from '@/assets/svg/socks.svg?component'
import ShoesIcon from '@/assets/svg/shoes.svg?component'

const props = defineProps<{
  block: Block
  categories: readonly Category[]
  trial: Trial | null
  feedback: boolean | null
}>()

const emit = defineEmits<{
  response: [position: number, time: number, input: string, primary: boolean]
  miss: [input: string]
}>()

const icons = { blusa: ShirtIcon, calca: PantsIcon, meias: SocksIcon, tenis: ShoesIcon }
const simple = computed(() => props.block.kind === 'simple')
const stimulusIcon = computed(() => props.trial?.category ? icons[props.trial.category] : null)
const stimulusColor = computed(() => props.trial?.stimulusColor ? PALETTE[props.trial.stimulusColor].hex : '#64748b')

function colorAt(position: number) {
  const id = props.trial?.colorsByPosition[position]
  return id ? PALETTE[id].hex : '#b9c1c8'
}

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
  <div class="experiment" :class="{ wardrobe: block.scenario === 'wardrobe' }" @pointerdown="outside">
    <div class="experiment-backdrop" aria-hidden="true"></div>

    <template v-if="!simple">
      <button
        v-for="(category, position) in categories"
        :key="category"
        class="compartment"
        :class="`position-${position}`"
        :data-position="position"
        :aria-disabled="!trial"
        type="button"
        @pointerdown="pointer(position, $event)"
        @click="keyboardClick(position, $event)"
      >
        <span class="swatch" :style="{ backgroundColor: colorAt(position) }" aria-hidden="true"></span>
        <span class="compartment-label">
          <component :is="icons[category]" class="compartment-icon" aria-hidden="true" />
          <span>{{ CATEGORY_LABELS[category] }}</span>
        </span>
      </button>
    </template>

    <button
      v-if="simple && trial"
      type="button"
      class="simple-target"
      :class="`position-${trial.targetPosition}`"
      aria-label="Alvo"
      :data-position="trial.targetPosition"
      @pointerdown="pointer(trial.targetPosition, $event)"
      @click="keyboardClick(trial.targetPosition, $event)"
    ></button>

    <div class="stimulus">
      <span v-if="feedback !== null" class="trial-feedback" :class="{ missed: !feedback }" role="status">
        {{ feedback ? 'Acertou' : 'Tente de novo' }}
      </span>
      <component
        :is="stimulusIcon"
        v-else-if="stimulusIcon"
        class="garment"
        :style="{ color: stimulusColor }"
        aria-hidden="true"
      />
      <span v-else class="fixation" aria-hidden="true">+</span>
    </div>
  </div>
</template>

<style scoped>
.experiment {
  isolation: isolate;
  position: relative;
  display: grid;
  grid-template: repeat(2, 1fr) / repeat(2, 1fr);
  align-items: stretch;
  gap: clamp(72px, 16vw, 134px) clamp(72px, 18vw, 178px);
  width: min(100%, 680px);
  min-height: clamp(320px, 54vh, 490px);
  padding: clamp(16px, 4vw, 40px);
  overflow: hidden;
  border: 1px solid #cfd7dc;
  border-radius: 24px;
  background: #e4e9ec;
  user-select: none;
  touch-action: manipulation;
}

.experiment-backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

.wardrobe .experiment-backdrop {
  inset: 9px;
  border: 10px solid #ac8e76;
  border-radius: 14px;
  background:
    linear-gradient(90deg, transparent calc(50% - 3px), #ad9077 calc(50% - 3px) calc(50% + 3px), transparent calc(50% + 3px)),
    linear-gradient(0deg, transparent calc(50% - 3px), #ad9077 calc(50% - 3px) calc(50% + 3px), transparent calc(50% + 3px)),
    repeating-linear-gradient(92deg, #e4d4c4, #e4d4c4 16px, #dfcdbb 18px, #e5d5c6 27px);
}

.compartment {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 4px;
  min-width: 0;
  min-height: 72px;
  padding: 5px;
  background: #fafafa;
  color: #172b38;
  border: 2px solid #9baab3;
  border-radius: 14px;
  box-shadow: 0 3px 0 #2439471e;
  line-height: 1.12;
  font-family: inherit;
  font-weight: 700;
  font-size: clamp(.85rem, 2.25vw, 1.3rem);
  cursor: pointer;
  touch-action: manipulation;
}

.compartment:focus-visible, .simple-target:focus-visible {
  outline: 3px solid #174986;
  outline-offset: 3px;
}

.swatch {
  position: absolute;
  inset: 0;
  border-radius: 11px;
}

.compartment-label {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 3px;
  min-width: 68px;
  padding: 6px 9px;
  background: #fafafa;
  border: 1px solid #bdc8cf;
  border-radius: 8px;
  pointer-events: none;
}

.compartment-icon {
  width: clamp(26px, 5.6vw, 48px);
  height: clamp(26px, 5.6vw, 48px);
  color: #203844;
}

.stimulus {
  position: absolute;
  top: 50%;
  left: 50%;
  width: clamp(60px, 13vw, 104px);
  height: clamp(60px, 13vw, 104px);
  display: grid;
  place-items: center;
  transform: translate(-50%, -50%);
  background: #fafafa;
  border: 1px solid #bbc7cf;
  border-radius: 18px;
  pointer-events: none;
}

.garment {
  width: 74%;
  height: 74%;
}

.fixation {
  font-size: 2.2rem;
  font-weight: 600;
  color: #465764;
}

.position-0 { grid-area: 1 / 1; }
.position-1 { grid-area: 1 / 2; }
.position-2 { grid-area: 2 / 1; }
.position-3 { grid-area: 2 / 2; }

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
  width: max-content;
  max-width: 172px;
  padding: 10px 12px;
  border: 2px solid #39774c;
  border-radius: 10px;
  background: #edf6eb;
  color: #265036;
  font-weight: 800;
}

.trial-feedback.missed {
  border-color: #a26826;
  background: #fdf4e7;
  color: #704919;
}

@media (max-width: 490px) {
  .experiment {
    gap: 70px 62px;
    border-radius: 14px;
  }

  .wardrobe .experiment-backdrop {
    inset: 5px;
    border-width: 6px;
  }
}
</style>
