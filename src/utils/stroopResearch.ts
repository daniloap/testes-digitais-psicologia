export const PROTOCOL_VERSION = '3.0.0-pilot'

// Colours of the response keys, with approximately equal luminance in sRGB (CIELAB L* 57,
// D65). Verify on the study tablet. Colour is a response dimension in this task, so every
// session starts with the colour check below and its result is stored with the records.
export const PALETTE = {
  amber: { label: 'Dourado', hex: '#B0803D' },
  blue: { label: 'Azul', hex: '#2C8FD5' },
  green: { label: 'Verde', hex: '#50985B' },
  red: { label: 'Vermelho', hex: '#D06A6C' },
} as const
export type ColorId = keyof typeof PALETTE

// Achromatic colour of the same lightness, shown where the colour must point to no key.
export const NEUTRAL_COLOR = { label: 'Cinza', hex: '#898989' } as const

// Nonsense figures on a 5 x 5 pixel grid: one connected piece of 8 pixels, without holes,
// without symmetry and without a straight bar of 5 pixels. No figure is a rotation or a
// mirror image of another. The bank has five sets of four: in a session one set belongs
// to the response keys and the other sixteen figures carry the colour in neutral trials.
// Within a set, any two figures differ in at least 8 of the 16 pixels they could share.
export const FIGURES = {
  f01: ['01010', '01110', '00110', '00010', '00000'],
  f02: ['00100', '00110', '01100', '11000', '10000'],
  f03: ['01000', '11000', '01110', '00100', '00100'],
  f04: ['10000', '10000', '10000', '11110', '01000'],
  f05: ['01110', '00100', '01110', '01000', '00000'],
  f06: ['00000', '00001', '11011', '01110', '00000'],
  f07: ['00100', '11110', '10010', '10000', '00000'],
  f08: ['10000', '11100', '00100', '00100', '00110'],
  f09: ['00010', '00010', '01110', '01000', '11000'],
  f10: ['01000', '01100', '00110', '00110', '00100'],
  f11: ['00000', '00001', '11101', '00111', '00000'],
  f12: ['10100', '11110', '01000', '01000', '00000'],
  f13: ['00000', '11100', '10000', '11110', '00000'],
  f14: ['00000', '11001', '01111', '00001', '00000'],
  f15: ['00110', '00010', '01110', '00110', '00000'],
  f16: ['01100', '00110', '11100', '10000', '00000'],
  f17: ['10000', '10000', '11000', '01000', '01110'],
  f18: ['00000', '00111', '11110', '00010', '00000'],
  f19: ['00100', '01100', '00100', '11110', '00000'],
  f20: ['11000', '01110', '00011', '00001', '00000'],
} as const
export type FigureId = keyof typeof FIGURES
export type KeyFigure = FigureId
export const FIGURE_SETS: readonly (readonly FigureId[])[] = [
  ['f01', 'f02', 'f03', 'f04'],
  ['f05', 'f06', 'f07', 'f08'],
  ['f09', 'f10', 'f11', 'f12'],
  ['f13', 'f14', 'f15', 'f16'],
  ['f17', 'f18', 'f19', 'f20'],
]

export const TIMING = {
  anticipationMs: 150,
  responseWindowMs: 8000,
  intervalMs: 500,
  trainingFeedbackMs: 750,
} as const

export const TRAINING_CRITERION = 7
export const SWITCHING_TRAINING_CRITERION = 6
export const MIN_PRIMARY_CORRECT_PER_CONDITION = 16
export const MIN_NEUTRAL_CORRECT = 8
export const COLOR_CHECK_REPETITIONS = 2
export const SWITCHING_TRIALS = 48
export const SWITCHING_TRAINING_TRIALS = 8

// The rule names the stimulus dimension that selects the key; the other one is ignored.
export type Rule = 'color' | 'figure'
export type Condition = 'congruent' | 'incongruent' | 'neutral' | 'univalent' | 'simple'
export type Transition = 'start' | 'repeat' | 'switch'
export type ParallelList = 'A' | 'B'
export type SessionKind = 'initial' | 'retest'
export type BlockKind = 'simple' | 'baseline' | 'training' | 'scored' | 'switching-training' | 'switching'
export type KeyDisplay = 'none' | 'color' | 'figure' | 'both'
export type SampleColor = ColorId | 'gray'
export type SampleFigure = FigureId | 'patch'
// Colour behind the sample: white, or the colour of one of the keys.
export type SampleBackground = ColorId | 'white'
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

interface TrialDesign {
  rule: Rule | null
  condition: Condition
  transition: Transition | null
  sampleColor: SampleColor | null
  sampleFigure: SampleFigure | null
  sampleBackground: SampleBackground | null
  targetPosition: number
  // Key of the other attribute of the figure, and key that has the colour of the
  // background; both are set only in incongruent trials.
  distractorPosition: number | null
  backgroundPosition: number | null
}

export interface Trial extends TrialDesign {
  id: string
  blockId: string
  index: number
  kind: BlockKind
}

export interface Block {
  id: string
  kind: BlockKind
  rule: Rule | 'mixed' | null
  keys: KeyDisplay
  trials: Trial[]
  retry?: Block
}

export interface SessionPlan {
  participantCode: string
  allocationNumber: number
  sessionKind: SessionKind
  list: ParallelList
  seed: number
  colorByPosition: ColorId[]
  figureByPosition: KeyFigure[]
  figureSet: number
  ruleOrder: Rule[]
  blocks: Block[]
}

export interface TrialInput {
  responsePosition: number | null
  onsetMs: number | null
  responseMs: number | null
  technicalFlags?: TechnicalFlag[]
}

export type TrialOutcome =
  | 'correct'
  | 'distractor-error'
  | 'background-error'
  | 'other-error'
  | 'omission'
  | 'anticipation'
  | 'invalid'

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

// One row of the summary. A null rule, condition or transition means "pooled".
export interface ConditionSummary {
  kind: BlockKind
  rule: Rule | null
  condition: Condition | null
  transition: Transition | null
  recordedCount: number
  eligibleCount: number
  correctCount: number
  distractorErrorCount: number
  backgroundErrorCount: number
  otherErrorCount: number
  omissionCount: number
  anticipationCount: number
  invalidCount: number
  accuracy: number | null
  medianRtMs: number | null
  medianLogRt: number | null
  medianAbsoluteDeviationMs: number | null
}

export interface InterferenceSummary {
  deltaLogRt: number | null
  percentChange: number | null
  absoluteDifferenceMs: number | null
  interferenceVsNeutralLogRt: number | null
  facilitationLogRt: number | null
  congruentCorrect: number
  incongruentCorrect: number
  neutralCorrect: number
  distractorErrors: number
}

export interface SwitchingSummary {
  switchCostLogRt: number | null
  percentChange: number | null
  mixingCostLogRt: number | null
  switchCorrect: number
  repeatCorrect: number
}

export interface SessionSummary {
  interference: Record<Rule, InterferenceSummary>
  switching: SwitchingSummary | null
  byCondition: ConditionSummary[]
  totalRecordedTrials: number
}

const POSITIONS = [0, 1, 2, 3] as const
const COLORS = Object.keys(PALETTE) as ColorId[]
export const RULES: Rule[] = ['color', 'figure']
const BIVALENT_CONDITIONS: Condition[] = ['congruent', 'incongruent', 'neutral']

type Random = () => number

interface Keys {
  colors: readonly ColorId[]
  figures: readonly FigureId[]
  neutral: readonly FigureId[]
}

// Place of each figure of the set and colour of each key.
interface KeyArrangement {
  figures: number[]
  colors: ColorId[]
}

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

// Counterbalancing of the keys. In each cycle of 24 arrangements every figure and every
// colour takes every position 6 times, and every figure shares a key with every colour
// 6 times. The search pairs each order of the figures with one figure-to-colour pairing
// so that the resulting orders of the colours are also all different.
function balancedKeyAssignments(random: Random): KeyArrangement[] {
  const figureOrders = shuffle(permutations(POSITIONS), random)
  const pairings = shuffle(permutations(POSITIONS), random)
  const usedPairings = new Set<string>()
  const usedColorOrders = new Set<string>()
  const colorOrders: number[][] = []

  function place(index: number): boolean {
    const figures = figureOrders[index]
    if (!figures) return true
    for (const pairing of pairings) {
      const colors = figures.map((figure) => pairing[figure]!)
      const pairingKey = pairing.join('')
      const colorKey = colors.join('')
      if (usedPairings.has(pairingKey) || usedColorOrders.has(colorKey)) continue
      usedPairings.add(pairingKey)
      usedColorOrders.add(colorKey)
      colorOrders[index] = colors
      if (place(index + 1)) return true
      usedPairings.delete(pairingKey)
      usedColorOrders.delete(colorKey)
    }
    return false
  }

  if (!place(0)) throw new Error('Não foi possível balancear as caixas de resposta.')
  return figureOrders.map((figures, index) => ({
    figures: [...figures],
    colors: colorOrders[index]!.map((color) => COLORS[color]!),
  }))
}

const KEY_ASSIGNMENTS = balancedKeyAssignments(seededRandom(hash(`${PROTOCOL_VERSION}/keys`)))

// Figures that belong to no key, in shuffled rounds, so that the neutral trials of a
// session show as many different figures as the bank allows.
function neutralSupply(keys: Keys, random: Random): () => FigureId {
  let round: FigureId[] = []
  return () => {
    if (round.length === 0) round = shuffle(keys.neutral, random)
    return round.pop()!
  }
}

interface StimulusOptions {
  distractor?: number | undefined
  background?: number | undefined
  neutralFigure?: FigureId | undefined
}

// A sample with three attributes: the figure, its colour and the colour of the background.
// Congruent: the three belong to the target key. Neutral: the ignored attributes belong
// to no key (a figure of the neutral pool under the colour rule, grey under the figure
// rule) and the background is white. Incongruent: the three attributes belong to three
// different keys. The other attribute of the figure points to the distractor key and the
// background to a third key, so the same kind of sample serves both rules.
function stimulus(
  rule: Rule,
  condition: 'congruent' | 'incongruent' | 'neutral',
  target: number,
  keys: Keys,
  options: StimulusOptions = {},
): TrialDesign {
  const base = { rule, condition, transition: null, targetPosition: target }
  if (condition === 'congruent') {
    return {
      ...base,
      sampleColor: keys.colors[target]!,
      sampleFigure: keys.figures[target]!,
      sampleBackground: keys.colors[target]!,
      distractorPosition: null,
      backgroundPosition: null,
    }
  }
  if (condition === 'neutral') {
    if (rule === 'color' && !options.neutralFigure) throw new Error('Falta a figura neutra.')
    return {
      ...base,
      sampleColor: rule === 'color' ? keys.colors[target]! : 'gray',
      sampleFigure: rule === 'color' ? options.neutralFigure! : keys.figures[target]!,
      sampleBackground: 'white',
      distractorPosition: null,
      backgroundPosition: null,
    }
  }
  const { distractor, background } = options
  if (distractor === undefined || background === undefined || new Set([target, distractor, background]).size !== 3) {
    throw new Error('Estímulo incongruente mal definido.')
  }
  return {
    ...base,
    sampleColor: keys.colors[rule === 'color' ? target : distractor]!,
    sampleFigure: keys.figures[rule === 'color' ? distractor : target]!,
    sampleBackground: keys.colors[background]!,
    distractorPosition: distractor,
    backgroundPosition: background,
  }
}

type Pair = [distractor: number, background: number]

// The six ordered pairs of distractor and background for a target, in two cycles of
// three. In each cycle every other key is once the distractor and once the background.
function incongruentCycles(target: number): [Pair[], Pair[]] {
  const [first, second, third] = POSITIONS.filter((position) => position !== target) as [number, number, number]
  return [
    [[first, second], [second, third], [third, first]],
    [[second, first], [third, second], [first, third]],
  ]
}

function randomPair(target: number, random: Random): Pair {
  return incongruentCycles(target)[Math.floor(random() * 2)]![Math.floor(random() * 3)]!
}

// Two blocks of 36 trials for one rule. Each block has 12 congruent, 12 neutral and
// 12 incongruent trials, with every target 3 times in each condition. Over the two
// blocks every combination of target, distractor and background appears once.
function scoredMatrix(rule: Rule, keys: Keys, random: Random): TrialDesign[][] {
  const nextNeutral = neutralSupply(keys, random)
  const firstCycle = POSITIONS.map(() => (random() < 0.5 ? 0 : 1))
  return [0, 1].map((half) => {
    const designs: TrialDesign[] = []
    for (const target of POSITIONS) {
      const cycle = incongruentCycles(target)[half === 0 ? firstCycle[target]! : 1 - firstCycle[target]!]!
      for (const [distractor, background] of cycle) {
        designs.push(stimulus(rule, 'congruent', target, keys))
        designs.push(stimulus(rule, 'neutral', target, keys, { neutralFigure: rule === 'color' ? nextNeutral() : undefined }))
        designs.push(stimulus(rule, 'incongruent', target, keys, { distractor, background }))
      }
    }
    return designs
  })
}

function transitionCost(sequence: TrialDesign[]): number {
  const opportunities = sequence.length - 1
  let cost = 0
  for (const from of BIVALENT_CONDITIONS) {
    for (const to of BIVALENT_CONDITIONS) {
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

// Orders a block so that the target key never repeats and no condition appears three
// times in a row; among the orders found, keeps the one whose condition transitions
// are closest to the block margins.
function orderTrials(trials: TrialDesign[], random: Random): TrialDesign[] {
  let best: TrialDesign[] | null = null
  let bestCost = Infinity
  for (let attempt = 0; attempt < 60; attempt++) {
    const remaining = shuffle(trials, random)
    const candidate: TrialDesign[] = []
    while (remaining.length) {
      const previous = candidate[candidate.length - 1]
      const beforePrevious = candidate[candidate.length - 2]
      const next = remaining.findIndex((trial) =>
        trial.targetPosition !== previous?.targetPosition &&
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

  // The fixed matrices have feasible orders; a failure indicates a design regression.
  // Do not run an unbalanced or undocumented fallback schedule.
  throw new Error('Não foi possível gerar uma sequência balanceada.')
}

function makeBlock(
  id: string,
  kind: BlockKind,
  rule: Block['rule'],
  keys: KeyDisplay,
  designs: TrialDesign[],
): Block {
  return {
    id,
    kind,
    rule,
    keys,
    trials: designs.map((design, offset) => ({
      ...design,
      id: `${id}-${offset + 1}`,
      blockId: id,
      index: offset + 1,
      kind,
    })),
  }
}

// Every position the same number of times, never twice in a row.
function positionSequence(repetitions: number, random: Random): number[] {
  const sequence: number[] = []
  for (let repetition = 0; repetition < repetitions; repetition++) {
    let next = shuffle(POSITIONS, random)
    while (next[0] === sequence[sequence.length - 1]) next = shuffle(POSITIONS, random)
    sequence.push(...next)
  }
  return sequence
}

function simpleBlock(random: Random): Block {
  const designs: TrialDesign[] = positionSequence(3, random).map((targetPosition) => ({
    rule: null,
    condition: 'simple',
    transition: null,
    sampleColor: null,
    sampleFigure: null,
    sampleBackground: null,
    targetPosition,
    distractorPosition: null,
    backgroundPosition: null,
  }))
  return makeBlock('simple', 'simple', null, 'none', designs)
}

// One dimension alone: colour patches on keys that show only colours, or grey figures on
// keys that show only figures.
function baselineBlock(rule: Rule, keys: Keys, random: Random): Block {
  const designs: TrialDesign[] = positionSequence(4, random).map((targetPosition) => ({
    rule,
    condition: 'univalent',
    transition: null,
    sampleColor: rule === 'color' ? keys.colors[targetPosition]! : 'gray',
    sampleFigure: rule === 'color' ? 'patch' : keys.figures[targetPosition]!,
    sampleBackground: 'white',
    targetPosition,
    distractorPosition: null,
    backgroundPosition: null,
  }))
  return makeBlock(`baseline-${rule}`, 'baseline', rule, rule, designs)
}

// Eight trials with every key as the target twice: four incongruent, two congruent and
// two neutral trials.
function trainingBlock(id: string, rule: Rule, keys: Keys, random: Random): Block {
  const nextNeutral = neutralSupply(keys, random)
  const designs: TrialDesign[] = []
  shuffle(POSITIONS, random).forEach((target, index) => {
    const [distractor, background] = randomPair(target, random)
    designs.push(stimulus(rule, 'incongruent', target, keys, { distractor, background }))
    designs.push(index < 2
      ? stimulus(rule, 'congruent', target, keys)
      : stimulus(rule, 'neutral', target, keys, { neutralFigure: rule === 'color' ? nextNeutral() : undefined }))
  })
  return makeBlock(id, 'training', rule, 'both', orderTrials(designs, random))
}

// Alternating runs of two trials per rule (AABBAABB...). The first trial of a run is a
// switch, the second a repetition. In the scored block each rule has 12 congruent trials
// (every target 3 times) and 12 incongruent trials (every target 3 times, with every
// other key once as the distractor and once as the background), divided so that both
// places of the run get 6 of each and every target 3 times.
function switchingPools(rule: Rule, full: boolean, keys: Keys, random: Random): [TrialDesign[], TrialDesign[]] {
  const pools: [TrialDesign[], TrialDesign[]] = [[], []]
  const incongruent = (target: number, [distractor, background]: Pair) =>
    stimulus(rule, 'incongruent', target, keys, { distractor, background })
  if (!full) {
    shuffle(POSITIONS, random).forEach((target, index) => {
      pools[index % 2]!.push(index < 2
        ? stimulus(rule, 'congruent', target, keys)
        : incongruent(target, randomPair(target, random)))
    })
    return pools
  }
  const twoCongruentFirst = new Set(shuffle(POSITIONS, random).slice(0, 2))
  for (const target of POSITIONS) {
    const congruentFirst = twoCongruentFirst.has(target) ? 2 : 1
    for (let copy = 0; copy < 3; copy++) {
      pools[copy < congruentFirst ? 0 : 1].push(stimulus(rule, 'congruent', target, keys))
    }
    const cycle = incongruentCycles(target)[Math.floor(random() * 2)]!
    shuffle(cycle, random).forEach((pair, index) => {
      pools[index < 3 - congruentFirst ? 0 : 1].push(incongruent(target, pair))
    })
  }
  return pools
}

function switchingDesigns(startRule: Rule, total: number, keys: Keys, random: Random): TrialDesign[] {
  const rules: Rule[] = [startRule, startRule === 'color' ? 'figure' : 'color']
  for (let attempt = 0; attempt < 500; attempt++) {
    const pools = rules.map((rule) => switchingPools(rule, total === SWITCHING_TRIALS, keys, random))
    const sequence: TrialDesign[] = []
    for (let index = 0; index < total; index++) {
      const place = index % 2
      const pool = pools[Math.floor(index / 2) % 2]![place]!
      const previous = sequence.slice(-3)
      const options = pool.filter((design) =>
        design.targetPosition !== previous[previous.length - 1]?.targetPosition &&
        !(previous.length === 3 && previous.every((trial) => trial.condition === design.condition)),
      )
      const design = options[Math.floor(random() * options.length)]
      if (!design) break
      pool.splice(pool.indexOf(design), 1)
      sequence.push({ ...design, transition: index === 0 ? 'start' : place === 0 ? 'switch' : 'repeat' })
    }
    if (sequence.length === total) return sequence
  }
  throw new Error('Não foi possível gerar a sequência de alternância.')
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
  const arrangement = KEY_ASSIGNMENTS[Math.floor(allocationIndex / 4) % KEY_ASSIGNMENTS.length]!
  // The retest takes the next set of figures, so no key figure is seen twice.
  const initialSet = allocationIndex % FIGURE_SETS.length
  const figureSet = sessionKind === 'initial' ? initialSet : (initialSet + 1) % FIGURE_SETS.length
  const setFigures = FIGURE_SETS[figureSet]!
  const keys: Keys = {
    colors: arrangement.colors,
    figures: arrangement.figures.map((place) => setFigures[place]!),
    neutral: (Object.keys(FIGURES) as FigureId[]).filter((figure) => !setFigures.includes(figure)),
  }
  const ruleOrder: Rule[] = allocationIndex % 4 < 2 ? ['color', 'figure'] : ['figure', 'color']

  const seed = hash(JSON.stringify([PROTOCOL_VERSION, code, allocationNumber, list]))
  const randomFor = (purpose: string) => seededRandom(hash(`${seed}/${purpose}`))

  const ruleBlocks = ruleOrder.flatMap((rule) => {
    const training = trainingBlock(`training-${rule}`, rule, keys, randomFor(`training-${rule}`))
    training.retry = trainingBlock(`training-${rule}-retry`, rule, keys, randomFor(`training-${rule}-retry`))
    const scored = scoredMatrix(rule, keys, randomFor(`matrix-${rule}`)).map((designs, half) => {
      const id = `${rule}-${half + 1}`
      return makeBlock(id, 'scored', rule, 'both', orderTrials(designs, randomFor(id)))
    })
    return [training, ...scored]
  })

  const switchingBlock = (id: string, kind: BlockKind, total: number) =>
    makeBlock(id, kind, 'mixed', 'both', switchingDesigns(ruleOrder[0]!, total, keys, randomFor(id)))
  const switchingTraining = switchingBlock('training-switching', 'switching-training', SWITCHING_TRAINING_TRIALS)
  switchingTraining.retry = switchingBlock(
    'training-switching-retry',
    'switching-training',
    SWITCHING_TRAINING_TRIALS,
  )

  return {
    participantCode: code,
    allocationNumber,
    sessionKind,
    list,
    seed,
    colorByPosition: [...keys.colors],
    figureByPosition: [...keys.figures],
    figureSet: figureSet + 1,
    ruleOrder,
    blocks: [
      simpleBlock(randomFor('simple')),
      ...ruleOrder.map((rule) => baselineBlock(rule, keys, randomFor(`baseline-${rule}`))),
      ...ruleBlocks,
      switchingTraining,
      switchingBlock('switching', 'switching', SWITCHING_TRIALS),
    ],
  }
}

// Untimed matching-to-sample screen for the key colours. Each colour is the sample
// COLOR_CHECK_REPETITIONS times and all colours are offered at every item, so a pair the
// person cannot tell apart shows up as a wrong choice.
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
  else if (trial.distractorPosition !== null && responsePosition === trial.distractorPosition) {
    // The key that matches the other attribute of the figure.
    outcome = 'distractor-error'
  } else if (trial.backgroundPosition !== null && responsePosition === trial.backgroundPosition) {
    // The key that has the colour of the background.
    outcome = 'background-error'
  } else outcome = 'other-error'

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

function summarize(
  records: TrialRecord[],
  group: Pick<ConditionSummary, 'kind' | 'rule' | 'condition' | 'transition'>,
): ConditionSummary {
  const latencies = records.flatMap((record) =>
    record.eligibleForLatency && record.latencyMs !== null ? [record.latencyMs] : [],
  )
  const eligibleCount = records.filter((record) => record.eligibleForAccuracy).length
  const count = (outcome: TrialOutcome) => records.filter((record) => record.outcome === outcome).length
  const correctCount = count('correct')
  const medianRtMs = median(latencies)
  return {
    ...group,
    recordedCount: records.length,
    eligibleCount,
    correctCount,
    distractorErrorCount: count('distractor-error'),
    backgroundErrorCount: count('background-error'),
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

function difference(
  later: ConditionSummary | undefined,
  earlier: ConditionSummary | undefined,
  minimumLater: number,
  minimumEarlier: number,
): number | null {
  if (!later || !earlier || later.medianLogRt === null || earlier.medianLogRt === null) return null
  if (later.correctCount < minimumLater || earlier.correctCount < minimumEarlier) return null
  return later.medianLogRt - earlier.medianLogRt
}

function interferenceFor(rule: Rule, rows: ConditionSummary[]): InterferenceSummary {
  const row = (condition: Condition) =>
    rows.find((entry) => entry.kind === 'scored' && entry.rule === rule && entry.condition === condition)
  const congruent = row('congruent')
  const incongruent = row('incongruent')
  const neutral = row('neutral')
  const minimum = MIN_PRIMARY_CORRECT_PER_CONDITION
  const deltaLogRt = difference(incongruent, congruent, minimum, minimum)
  return {
    deltaLogRt,
    percentChange: deltaLogRt === null ? null : 100 * Math.expm1(deltaLogRt),
    absoluteDifferenceMs: deltaLogRt === null ? null : incongruent!.medianRtMs! - congruent!.medianRtMs!,
    interferenceVsNeutralLogRt: difference(incongruent, neutral, minimum, MIN_NEUTRAL_CORRECT),
    facilitationLogRt: difference(neutral, congruent, MIN_NEUTRAL_CORRECT, minimum),
    congruentCorrect: congruent?.correctCount ?? 0,
    incongruentCorrect: incongruent?.correctCount ?? 0,
    neutralCorrect: neutral?.correctCount ?? 0,
    distractorErrors: incongruent?.distractorErrorCount ?? 0,
  }
}

// Interference: difference between the medians of the log latency of correct incongruent
// and congruent trials, for each rule. Switching: the same difference between the first
// (switch) and the second (repetition) trial of the runs; the mixing cost compares the
// repetitions with the two-dimension trials of the single-rule blocks.
export function summarizeSession(records: TrialRecord[]): SessionSummary {
  const groups = new Map<string, { group: Pick<ConditionSummary, 'kind' | 'rule' | 'condition' | 'transition'>; records: TrialRecord[] }>()
  for (const record of records) {
    const pooled = record.kind === 'switching' || record.kind === 'switching-training'
    if (record.kind === 'switching' && record.transition === 'start') continue
    const group = {
      kind: record.kind,
      rule: pooled ? null : record.rule,
      condition: pooled ? null : record.condition,
      transition: record.kind === 'switching' ? record.transition : null,
    }
    const key = `${group.kind}/${group.rule}/${group.condition}/${group.transition}`
    const entry = groups.get(key)
    if (entry) entry.records.push(record)
    else groups.set(key, { group, records: [record] })
  }
  const byCondition = [...groups.values()].map((entry) => summarize(entry.records, entry.group))

  const switchRow = byCondition.find((entry) => entry.kind === 'switching' && entry.transition === 'switch')
  const repeatRow = byCondition.find((entry) => entry.kind === 'switching' && entry.transition === 'repeat')
  const minimum = MIN_PRIMARY_CORRECT_PER_CONDITION
  const switchCost = difference(switchRow, repeatRow, minimum, minimum)
  const singleRule = summarize(
    records.filter((record) =>
      record.kind === 'scored' && (record.condition === 'congruent' || record.condition === 'incongruent'),
    ),
    { kind: 'scored', rule: null, condition: null, transition: null },
  )
  return {
    interference: { color: interferenceFor('color', byCondition), figure: interferenceFor('figure', byCondition) },
    switching: switchRow || repeatRow
      ? {
          switchCostLogRt: switchCost,
          percentChange: switchCost === null ? null : 100 * Math.expm1(switchCost),
          mixingCostLogRt: difference(repeatRow, singleRule, minimum, 2 * minimum),
          switchCorrect: switchRow?.correctCount ?? 0,
          repeatCorrect: repeatRow?.correctCount ?? 0,
        }
      : null,
    byCondition,
    totalRecordedTrials: records.length,
  }
}

