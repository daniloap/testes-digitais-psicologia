export const PROTOCOL_VERSION = '1.1.0-pilot'

export const CATEGORIES = ['blusa', 'calca', 'meias', 'tenis'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABELS: Record<Category, string> = {
  blusa: 'Blusa',
  calca: 'Calça',
  meias: 'Meias',
  tenis: 'Tênis',
}

// Approximate equal luminance in sRGB (CIELAB L* 57, D65). Verify on the study tablet.
// Equal luminance leaves hue as the only cue: under simulated red-green or blue-yellow
// colour vision deficiency some pairs become nearly identical, so every session starts
// with the colour check below and its result is stored with the records.
export const PALETTE = {
  amber: { label: 'Dourado', hex: '#B0803D' },
  blue: { label: 'Azul', hex: '#2C8FD5' },
  green: { label: 'Verde', hex: '#50985B' },
  purple: { label: 'Roxo', hex: '#947CC8' },
  red: { label: 'Vermelho', hex: '#D06A6C' },
} as const
export type ColorId = keyof typeof PALETTE

export const TIMING = {
  anticipationMs: 150,
  responseWindowMs: 8000,
  intervalMs: 500,
  trainingFeedbackMs: 750,
} as const

export const TRAINING_CRITERION = 7
export const MIN_PRIMARY_CORRECT_PER_CONDITION = 16
export const COLOR_CHECK_REPETITIONS = 2

export type Scenario = 'wardrobe' | 'neutral'
export type Condition = 'congruent' | 'incongruent' | 'neutral' | 'achromatic' | 'simple'
export type ParallelList = 'A' | 'B'
export type SessionKind = 'initial' | 'retest'
export type BlockKind = 'simple' | 'baseline' | 'training' | 'scored'
export type TechnicalFlag =
  | 'visibility'
  | 'blur'
  | 'frame-gap'
  | 'duplicate'
  | 'interrupted'
  | 'resize'
  | 'wrong-input'
  | 'clock'
  | 'fullscreen'

type PositionColors = [ColorId | null, ColorId | null, ColorId | null, ColorId | null]

interface TrialDesign {
  condition: Condition
  category: Category | null
  stimulusColor: ColorId | null
  targetPosition: number
  distractorPosition: number | null
  colorsByPosition: PositionColors
}

export interface Trial extends TrialDesign {
  id: string
  blockId: string
  index: number
  kind: BlockKind
  scenario: Scenario | null
}

export interface Block {
  id: string
  kind: BlockKind
  scenario: Scenario | null
  trials: Trial[]
}

export interface SessionPlan {
  participantCode: string
  allocationNumber: number
  sessionKind: SessionKind
  list: ParallelList
  seed: number
  categoryByPosition: Category[]
  scenarioOrder: Scenario[]
  blocks: Block[]
  repeatTraining: Block
}

export interface TrialInput {
  responsePosition: number | null
  onsetMs: number | null
  responseMs: number | null
  technicalFlags?: TechnicalFlag[]
}

export type TrialOutcome = 'correct' | 'color-error' | 'other-error' | 'omission' | 'anticipation' | 'invalid'

export interface TrialRecord extends Trial {
  responsePosition: number | null
  onsetMs: number | null
  responseMs: number | null
  latencyMs: number | null
  outcome: TrialOutcome
  correct: boolean | null
  eligibleForAccuracy: boolean
  eligibleForLatency: boolean
  technicalFlags: TechnicalFlag[]
}

export interface ColorCheckItem {
  sample: ColorId
  options: ColorId[]
}

export interface ColorCheckResponse {
  sample: ColorId
  chosen: ColorId
  atMs?: number
}

export interface ColorCheckResult {
  total: number
  correct: number
  passed: boolean
  confusions: string[]
}

export interface ConditionSummary {
  kind: BlockKind
  scenario: Scenario | null
  condition: Condition
  recordedCount: number
  eligibleCount: number
  correctCount: number
  colorErrorCount: number
  otherErrorCount: number
  omissionCount: number
  anticipationCount: number
  invalidCount: number
  accuracy: number | null
  medianRtMs: number | null
  medianLogRt: number | null
  medianAbsoluteDeviationMs: number | null
}

export interface SessionSummary {
  primary: {
    deltaLogRt: number | null
    percentChange: number | null
    absoluteDifferenceMs: number | null
    congruentCorrect: number
    incongruentCorrect: number
  }
  byCondition: ConditionSummary[]
  totalRecordedTrials: number
}

const POSITIONS = [0, 1, 2, 3] as const
const COLORS = Object.keys(PALETTE) as ColorId[]
const NO_COLORS: PositionColors = [null, null, null, null]
const COLOR_CONDITIONS: Condition[] = ['congruent', 'incongruent', 'neutral']

type Random = () => number

function hash(text: string): number {
  let seed = 2166136261
  for (let index = 0; index < text.length; index++) {
    seed = Math.imul(seed ^ text.charCodeAt(index), 16777619)
  }
  return seed >>> 0
}

function seededRandom(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(values: readonly T[], random: Random): T[] {
  const result = [...values]
  for (let index = result.length - 1; index > 0; index--) {
    const chosen = Math.floor(random() * (index + 1))
    const item = result[index]!
    result[index] = result[chosen]!
    result[chosen] = item
  }
  return result
}

function permutations<T>(values: readonly T[]): T[][] {
  if (values.length === 0) return [[]]
  return values.flatMap((value, index) => {
    const remaining = values.filter((_, itemIndex) => itemIndex !== index)
    return permutations(remaining).map((tail) => [value, ...tail])
  })
}

const CATEGORY_ASSIGNMENTS = shuffle(
  permutations(CATEGORIES),
  seededRandom(hash(`${PROTOCOL_VERSION}/allocation`)),
)

interface ColorDesign {
  condition: Condition
  targetPosition: number
  distractorPosition: number | null
  stimulusColor: ColorId
}

function paintBlock(
  designs: ColorDesign[],
  categories: Category[],
  colorOrder: ColorId[],
  random: Random,
): TrialDesign[] {
  const colorUse = POSITIONS.map(() => Object.fromEntries(COLORS.map((color) => [color, 0])) as Record<ColorId, number>)
  const omittedUse = Object.fromEntries(COLORS.map((color) => [color, 0])) as Record<ColorId, number>

  return shuffle(designs, random).map((design) => {
    const { stimulusColor, targetPosition, distractorPosition } = design
    const otherColors = colorOrder.filter((color) => color !== stimulusColor)
    // The stimulus color is the missing color in neutral trials, and is present at
    // the unique congruent/competitor response location in every other trial.
    const omittedColor =
      distractorPosition === null
        ? stimulusColor
        : shuffle(otherColors, random).reduce((least, color) =>
            omittedUse[color] < omittedUse[least] ? color : least,
          )
    omittedUse[omittedColor]++

    const availableColors = colorOrder.filter(
      (color) => color !== omittedColor && (distractorPosition === null || color !== stimulusColor),
    )
    const colorsByPosition: PositionColors = [...NO_COLORS]
    if (distractorPosition !== null) {
      colorsByPosition[distractorPosition] = stimulusColor
      colorUse[distractorPosition]![stimulusColor]++
    }
    for (const position of shuffle(POSITIONS, random)) {
      if (position === distractorPosition) continue
      const usage = colorUse[position]!
      const color = shuffle(availableColors, random).reduce((least, candidate) =>
        usage[candidate] < usage[least] ? candidate : least,
      )
      colorsByPosition[position] = color
      usage[color]++
      availableColors.splice(availableColors.indexOf(color), 1)
    }

    return { ...design, category: categories[targetPosition]!, colorsByPosition }
  })
}

function scoredMatrix(categories: Category[], random: Random): TrialDesign[][] {
  const colorOrder = shuffle(COLORS, random)
  const doubleNeutralPositions = shuffle(POSITIONS, random)
  return [0, 1].map((half) => {
    const designs: ColorDesign[] = []
    for (const targetPosition of POSITIONS) {
      for (let rank = 0; rank < 3; rank++) {
        const stimulusColor = colorOrder[(targetPosition + rank + half * 3) % COLORS.length]!
        designs.push({
          condition: 'congruent',
          targetPosition,
          distractorPosition: targetPosition,
          stimulusColor,
        })
        designs.push({
          condition: 'incongruent',
          targetPosition,
          distractorPosition: (targetPosition + rank + 1) % POSITIONS.length,
          stimulusColor,
        })
      }
    }

    const neutralTargets = [...POSITIONS, ...doubleNeutralPositions.slice(half * 2, half * 2 + 2)]
    for (const [rank, targetPosition] of shuffle(neutralTargets, random).entries()) {
      designs.push({
        condition: 'neutral',
        targetPosition,
        distractorPosition: null,
        stimulusColor: colorOrder[(rank + half * neutralTargets.length) % COLORS.length]!,
      })
    }
    return paintBlock(designs, categories, colorOrder, random)
  })
}

function transitionCost(sequence: TrialDesign[]): number {
  const opportunities = sequence.length - 1
  let cost = 0
  for (const from of COLOR_CONDITIONS) {
    for (const to of COLOR_CONDITIONS) {
      const outgoing = sequence.slice(0, -1).filter((trial) => trial.condition === from).length
      const incoming = sequence.slice(1).filter((trial) => trial.condition === to).length
      const expected = (outgoing * incoming) / opportunities
      const observed = sequence.slice(1).filter(
        (trial, index) => trial.condition === to && sequence[index]!.condition === from,
      ).length
      cost += (observed - expected) ** 2 / Math.max(1, expected)
    }
  }
  return cost
}

function orderScoredTrials(trials: TrialDesign[], random: Random): TrialDesign[] {
  let best: TrialDesign[] | null = null
  let bestCost = Infinity
  // Generate several orders satisfying the repetition constraints, then retain
  // the one whose condition transitions most closely match the block margins.
  for (let attempt = 0; attempt < 60; attempt++) {
    const remaining = shuffle(trials, random)
    const candidate: TrialDesign[] = []
    while (remaining.length) {
      const previous = candidate[candidate.length - 1]
      const beforePrevious = candidate[candidate.length - 2]
      const next = remaining.findIndex((trial) =>
        trial.targetPosition !== previous?.targetPosition &&
        trial.stimulusColor !== previous?.stimulusColor &&
        !(trial.condition === previous?.condition && trial.condition === beforePrevious?.condition),
      )
      if (next < 0) break
      candidate.push(remaining.splice(next, 1)[0]!)
    }

    if (candidate.length !== trials.length) continue
    const cost = transitionCost(candidate)
    if (cost < bestCost) {
      best = candidate
      bestCost = cost
    }
  }
  if (best) return best

  // The fixed 30-trial matrix has feasible orders; a failure indicates a design
  // regression. Do not run an unbalanced or undocumented fallback schedule.
  throw new Error('Não foi possível gerar uma sequência balanceada.')
}

function makeBlock(id: string, kind: BlockKind, scenario: Scenario | null, designs: TrialDesign[]): Block {
  return {
    id,
    kind,
    scenario,
    trials: designs.map((design, offset) => ({
      ...design,
      id: `${id}-${offset + 1}`,
      blockId: id,
      index: offset + 1,
      kind,
      scenario,
    })),
  }
}

function controlBlock(kind: 'simple' | 'baseline', categories: Category[], random: Random): Block {
  const targetRepetitions = kind === 'simple' ? 3 : 4
  const positions = Array.from({ length: targetRepetitions }, () => shuffle(POSITIONS, random)).flat()
  const designs: TrialDesign[] = positions.map((targetPosition) => ({
    condition: kind === 'simple' ? 'simple' : 'achromatic',
    category: kind === 'simple' ? null : categories[targetPosition]!,
    stimulusColor: null,
    targetPosition,
    distractorPosition: null,
    colorsByPosition: [...NO_COLORS],
  }))
  return makeBlock(kind, kind, kind === 'baseline' ? 'wardrobe' : null, designs)
}

function trainingBlock(id: string, categories: Category[], random: Random): Block {
  const colorOrder = shuffle(COLORS, random)
  const designs: ColorDesign[] = POSITIONS.flatMap((targetPosition) => [
    {
      condition: 'congruent',
      targetPosition,
      distractorPosition: targetPosition,
      stimulusColor: colorOrder[targetPosition]!,
    },
    {
      condition: 'incongruent',
      targetPosition,
      distractorPosition: (targetPosition + 1) % POSITIONS.length,
      stimulusColor: colorOrder[(targetPosition + 1) % COLORS.length]!,
    },
  ])
  return makeBlock(
    id,
    'training',
    'wardrobe',
    shuffle(paintBlock(designs, categories, colorOrder, random), random),
  )
}

export function createSessionPlan(
  participantCode: string,
  allocationNumber: number,
  sessionKind: SessionKind,
): SessionPlan {
  if (!Number.isSafeInteger(allocationNumber) || allocationNumber < 1) {
    throw new Error('Informe um número de alocação inteiro e positivo.')
  }
  if (sessionKind !== 'initial' && sessionKind !== 'retest') {
    throw new Error('Selecione aplicação inicial ou reteste.')
  }
  const code = participantCode.trim()
  if (code.length === 0) throw new Error('Informe um código de participante.')

  const allocationIndex = allocationNumber - 1
  const initialList: ParallelList = allocationIndex % 2 === 0 ? 'A' : 'B'
  const list = sessionKind === 'initial' ? initialList : initialList === 'A' ? 'B' : 'A'
  const categoryByPosition = [...CATEGORY_ASSIGNMENTS[Math.floor(allocationIndex / 4) % CATEGORY_ASSIGNMENTS.length]!]
  const scenarioOrder: Scenario[] = sessionKind === 'retest'
    ? ['wardrobe']
    : allocationIndex % 4 < 2 ? ['wardrobe', 'neutral'] : ['neutral', 'wardrobe']

  const seed = hash(JSON.stringify([PROTOCOL_VERSION, code, allocationNumber, list]))
  const randomFor = (purpose: string) => seededRandom(hash(`${seed}/${purpose}`))
  const matrix = scoredMatrix(categoryByPosition, randomFor('matrix'))
  const scoredBlocks = scenarioOrder.flatMap((scenario) => matrix.map((trials, half) => {
    const id = `${scenario}-${half + 1}`
    return makeBlock(id, 'scored', scenario, orderScoredTrials(trials, randomFor(id)))
  }))

  return {
    participantCode: code,
    allocationNumber,
    sessionKind,
    list,
    seed,
    categoryByPosition,
    scenarioOrder,
    blocks: [
      controlBlock('simple', categoryByPosition, randomFor('simple')),
      controlBlock('baseline', categoryByPosition, randomFor('baseline')),
      trainingBlock('training-1', categoryByPosition, randomFor('training-1')),
      ...scoredBlocks,
    ],
    repeatTraining: trainingBlock('training-2', categoryByPosition, randomFor('training-2')),
  }
}

// Untimed matching-to-sample screen for the task palette. Each colour is the sample
// COLOR_CHECK_REPETITIONS times and all five colours are offered at every item, so a
// pair the person cannot tell apart shows up as a wrong choice.
export function createColorCheck(seed: number, attempt = 1): ColorCheckItem[] {
  const random = seededRandom(hash(`${seed}/color-check/${attempt}`))
  const items: ColorCheckItem[] = []
  for (let repetition = 0; repetition < COLOR_CHECK_REPETITIONS; repetition++) {
    let samples = shuffle(COLORS, random)
    const previous = items[items.length - 1]?.sample
    if (samples[0] === previous) samples = [...samples.slice(1), samples[0]!]
    for (const sample of samples) items.push({ sample, options: shuffle(COLORS, random) })
  }
  return items
}

export function scoreColorCheck(responses: readonly ColorCheckResponse[]): ColorCheckResult {
  const errors = responses.filter(({ sample, chosen }) => sample !== chosen)
  const confusions = [...new Set(errors.map(({ sample, chosen }) => [sample, chosen].sort().join('~')))].sort()
  const expected = COLORS.length * COLOR_CHECK_REPETITIONS
  return {
    total: responses.length,
    correct: responses.length - errors.length,
    passed: responses.length === expected && errors.length === 0,
    confusions,
  }
}

export function recordTrial(trial: Trial, input: TrialInput): TrialRecord {
  const flags = new Set(input.technicalFlags)
  const { responsePosition, onsetMs, responseMs } = input
  const elapsed = onsetMs !== null && responseMs !== null ? responseMs - onsetMs : null
  const latencyMs = elapsed !== null && Number.isFinite(elapsed) ? elapsed : null
  const missingOnset = onsetMs === null && (flags.size === 0 || responseMs !== null)
  const invalidOnset = onsetMs !== null && (!Number.isFinite(onsetMs) || onsetMs < 0)

  if (
    missingOnset ||
    invalidOnset ||
    (responsePosition === null) !== (responseMs === null) ||
    (elapsed !== null && (latencyMs === null || latencyMs < 0))
  ) {
    flags.add('clock')
  }
  if (
    responsePosition !== null &&
    (!Number.isInteger(responsePosition) || responsePosition < 0 || responsePosition >= POSITIONS.length)
  ) {
    flags.add('wrong-input')
  }

  let outcome: TrialOutcome
  if (flags.size) outcome = 'invalid'
  else if (latencyMs === null || latencyMs > TIMING.responseWindowMs) outcome = 'omission'
  else if (latencyMs < TIMING.anticipationMs) outcome = 'anticipation'
  else if (responsePosition === trial.targetPosition) outcome = 'correct'
  else if (trial.condition === 'incongruent' && responsePosition === trial.distractorPosition) outcome = 'color-error'
  else outcome = 'other-error'

  const eligibleForAccuracy = outcome !== 'invalid' && outcome !== 'anticipation'
  const eligibleForLatency = outcome === 'correct'
  return {
    ...trial,
    responsePosition,
    onsetMs,
    responseMs,
    technicalFlags: [...flags],
    latencyMs,
    outcome,
    correct: eligibleForAccuracy ? eligibleForLatency : null,
    eligibleForAccuracy,
    eligibleForLatency,
  }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = values.slice().sort((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!
}

function summarizeCondition(records: TrialRecord[]): ConditionSummary {
  const { kind, scenario, condition } = records[0]!
  const latencies = records.flatMap((record) =>
    record.eligibleForLatency && record.latencyMs !== null ? [record.latencyMs] : [],
  )
  const eligibleCount = records.filter((record) => record.eligibleForAccuracy).length
  const count = (outcome: TrialOutcome) => records.filter((record) => record.outcome === outcome).length
  const correctCount = count('correct')
  const medianRtMs = median(latencies)
  return {
    kind,
    scenario,
    condition,
    recordedCount: records.length,
    eligibleCount,
    correctCount,
    colorErrorCount: count('color-error'),
    otherErrorCount: count('other-error'),
    omissionCount: count('omission'),
    anticipationCount: count('anticipation'),
    invalidCount: count('invalid'),
    accuracy: eligibleCount > 0 ? correctCount / eligibleCount : null,
    medianRtMs,
    medianLogRt: median(latencies.map((latency) => Math.log(latency))),
    medianAbsoluteDeviationMs: medianRtMs === null
      ? null
      : median(latencies.map((latency) => Math.abs(latency - medianRtMs))),
  }
}

export function summarizeSession(records: TrialRecord[]): SessionSummary {
  const groups = new Map<string, TrialRecord[]>()
  for (const record of records) {
    const key = `${record.kind}/${record.scenario}/${record.condition}`
    const group = groups.get(key)
    if (group) group.push(record)
    else groups.set(key, [record])
  }
  const byCondition = [...groups.values()].map(summarizeCondition)
  const wardrobeScored = byCondition.filter((summary) => summary.kind === 'scored' && summary.scenario === 'wardrobe')
  const congruent = wardrobeScored.find((summary) => summary.condition === 'congruent')
  const incongruent = wardrobeScored.find((summary) => summary.condition === 'incongruent')
  const enoughCorrect = congruent && incongruent
    && congruent.correctCount >= MIN_PRIMARY_CORRECT_PER_CONDITION
    && incongruent.correctCount >= MIN_PRIMARY_CORRECT_PER_CONDITION
  const deltaLogRt = enoughCorrect && congruent.medianLogRt !== null && incongruent.medianLogRt !== null
    ? incongruent.medianLogRt - congruent.medianLogRt
    : null
  const absoluteDifferenceMs = enoughCorrect && congruent.medianRtMs !== null && incongruent.medianRtMs !== null
    ? incongruent.medianRtMs - congruent.medianRtMs
    : null
  return {
    primary: {
      deltaLogRt,
      percentChange: deltaLogRt === null ? null : 100 * Math.expm1(deltaLogRt),
      absoluteDifferenceMs,
      congruentCorrect: congruent?.correctCount ?? 0,
      incongruentCorrect: incongruent?.correctCount ?? 0,
    },
    byCondition,
    totalRecordedTrials: records.length,
  }
}
