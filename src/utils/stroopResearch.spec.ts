import { describe, expect, it } from 'vitest'
import {
  COLOR_CHECK_REPETITIONS,
  FIGURES,
  FIGURE_SETS,
  NEUTRAL_COLOR,
  PALETTE,
  RULES,
  SWITCHING_TRIALS,
  TIMING,
  createColorCheck,
  createSessionPlan,
  recordTrial,
  scoreColorCheck,
  summarizeSession,
} from './stroopResearch'
import type {
  Block, BlockKind, ColorId, Condition, FigureId, Rule, SessionPlan, Transition, Trial, TrialRecord,
} from './stroopResearch'

const POSITIONS = [0, 1, 2, 3]
const COLORS = Object.keys(PALETTE) as ColorId[]
const ALL_FIGURES = Object.keys(FIGURES) as FigureId[]

function countBy<T>(values: T[], keyFor: (value: T) => string | number): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const value of values) {
    const key = keyFor(value)
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}

function blockOf(plan: SessionPlan, id: string): Block {
  const block = plan.blocks.find((entry) => entry.id === id)
  if (!block) throw new Error(`Bloco ausente: ${id}`)
  return block
}

// Position of the key that shares an attribute of the sample (-1 when none).
const keyByColor = (plan: SessionPlan, trial: Trial) => plan.colorByPosition.findIndex((color) => color === trial.sampleColor)
const keyByFigure = (plan: SessionPlan, trial: Trial) => plan.figureByPosition.findIndex((figure) => figure === trial.sampleFigure)
const keyByBackground = (plan: SessionPlan, trial: Trial) => plan.colorByPosition.findIndex((color) => color === trial.sampleBackground)

// The key each attribute points to, as the participant sees it.
function expectIncongruent(plan: SessionPlan, trial: Trial) {
  const byRule = trial.rule === 'color' ? keyByColor(plan, trial) : keyByFigure(plan, trial)
  const byOther = trial.rule === 'color' ? keyByFigure(plan, trial) : keyByColor(plan, trial)
  expect(byRule).toBe(trial.targetPosition)
  expect(byOther).toBe(trial.distractorPosition)
  expect(keyByBackground(plan, trial)).toBe(trial.backgroundPosition)
  expect(new Set([trial.targetPosition, trial.distractorPosition, trial.backgroundPosition]).size).toBe(3)
}

function expectCongruent(plan: SessionPlan, trial: Trial) {
  expect([keyByColor(plan, trial), keyByFigure(plan, trial), keyByBackground(plan, trial)]).toEqual(
    [trial.targetPosition, trial.targetPosition, trial.targetPosition],
  )
  expect([trial.distractorPosition, trial.backgroundPosition]).toEqual([null, null])
}

describe('stimuli', () => {
  const cells = (figure: FigureId) =>
    FIGURES[figure].flatMap((row, line) => [...row].flatMap((value, column) => value === '1' ? [[line, column] as [number, number]] : []))
  // The shape alone: moved to the corner, so position in the grid does not count.
  const shape = (points: [number, number][]) => {
    const top = Math.min(...points.map(([line]) => line))
    const left = Math.min(...points.map(([, column]) => column))
    return points.map(([line, column]) => `${line - top},${column - left}`).sort().join(' ')
  }
  const variants = (figure: FigureId) => {
    const all: string[] = []
    for (const transpose of [false, true]) {
      for (const flipLine of [false, true]) {
        for (const flipColumn of [false, true]) {
          all.push(shape(cells(figure).map(([line, column]) => {
            const [first, second] = transpose ? [column, line] : [line, column]
            return [flipLine ? -first : first, flipColumn ? -second : second]
          })))
        }
      }
    }
    return all
  }

  // CIELAB lightness (D65) of an sRGB colour.
  function lightness(hex: string): number {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const channel = parseInt(hex.slice(start, start + 2), 16) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    const luminance = 0.2126729 * red! + 0.7151522 * green! + 0.072175 * blue!
    return luminance > 216 / 24389 ? 116 * Math.cbrt(luminance) - 16 : (24389 / 27) * luminance
  }

  it('keeps the key colours and the neutral grey at equal lightness', () => {
    for (const { hex } of [...Object.values(PALETTE), NEUTRAL_COLOR]) {
      expect(Math.abs(lightness(hex) - 57)).toBeLessThan(0.5)
    }
  })

  it('draws every figure as one connected piece of 8 pixels, without holes, symmetry or a bar of 5', () => {
    expect(ALL_FIGURES).toHaveLength(20)
    for (const figure of ALL_FIGURES) {
      const rows: readonly string[] = FIGURES[figure]
      expect(rows).toHaveLength(5)
      expect(rows.every((row) => /^[01]{5}$/.test(row))).toBe(true)
      const filled = new Set(cells(figure).map(([line, column]) => `${line},${column}`))
      expect(filled.size).toBe(8)

      // Flood fill from one pixel reaches all of them, and the background around the
      // figure (with a one-pixel frame) is a single region.
      const reach = (start: string, inside: (cell: string) => boolean) => {
        const seen = new Set([start])
        const queue = [start]
        while (queue.length) {
          const [line, column] = queue.pop()!.split(',').map(Number) as [number, number]
          for (const [dl, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const next = `${line + dl},${column + dc}`
            if (!seen.has(next) && inside(next)) {
              seen.add(next)
              queue.push(next)
            }
          }
        }
        return seen.size
      }
      expect(reach([...filled][0]!, (cell) => filled.has(cell))).toBe(8)
      const framed = (cell: string) => {
        const [line, column] = cell.split(',').map(Number) as [number, number]
        return line >= -1 && line <= 5 && column >= -1 && column <= 5 && !filled.has(cell)
      }
      expect(reach('-1,-1', framed)).toBe(49 - 8)

      expect(new Set(variants(figure)).size, `${figure} tem simetria`).toBe(8)
      expect(rows.some((row) => row === '11111')).toBe(false)
      expect([0, 1, 2, 3, 4].some((column) => rows.every((row) => row[column] === '1'))).toBe(false)
    }
  })

  it('has no figure that is a rotation or a mirror image of another', () => {
    const seen = new Map<string, FigureId>()
    for (const figure of ALL_FIGURES) {
      for (const variant of variants(figure)) {
        expect(seen.get(variant) ?? figure, `${figure} repete ${seen.get(variant)}`).toBe(figure)
        seen.set(variant, figure)
      }
    }
  })

  it('groups the bank in five sets of four figures that look apart', () => {
    expect(FIGURE_SETS).toHaveLength(5)
    expect(FIGURE_SETS.flat().sort()).toEqual([...ALL_FIGURES].sort())
    for (const set of FIGURE_SETS) {
      expect(set).toHaveLength(4)
      for (const first of set) {
        for (const second of set) {
          if (first >= second) continue
          const other = new Set(cells(second).map(String))
          const shared = cells(first).filter((cell) => other.has(String(cell))).length
          expect(16 - 2 * shared, `${first} e ${second}`).toBeGreaterThanOrEqual(8)
        }
      }
    }
  })
})

describe('session plan', () => {
  it('builds the same reproducible structure for the initial session and the retest', () => {
    const initial = createSessionPlan('P019', 19, 'initial')
    const retest = createSessionPlan('P019', 19, 'retest')

    expect(initial).toEqual(createSessionPlan('P019', 19, 'initial'))
    expect(initial.ruleOrder).toEqual(['figure', 'color'])
    expect(initial.blocks.map((block) => [block.id, block.trials.length])).toEqual([
      ['simple', 12],
      ['baseline-figure', 16],
      ['baseline-color', 16],
      ['training-figure', 8],
      ['figure-1', 36],
      ['figure-2', 36],
      ['training-color', 8],
      ['color-1', 36],
      ['color-2', 36],
      ['training-switching', 8],
      ['switching', 48],
    ])
    expect(initial.blocks.reduce((sum, block) => sum + block.trials.length, 0)).toBe(260)
    expect(retest.blocks.map((block) => [block.id, block.kind, block.trials.length])).toEqual(
      initial.blocks.map((block) => [block.id, block.kind, block.trials.length]),
    )

    // The retest changes the list and the figures of the keys, and keeps the rest.
    expect([initial.list, retest.list]).toEqual(['A', 'B'])
    expect(retest.ruleOrder).toEqual(initial.ruleOrder)
    expect(retest.colorByPosition).toEqual(initial.colorByPosition)
    expect([initial.figureSet, retest.figureSet]).toEqual([4, 5])
    expect(initial.figureByPosition.filter((figure) => retest.figureByPosition.includes(figure))).toEqual([])
    const places = (plan: SessionPlan) => plan.figureByPosition.map((figure) => FIGURE_SETS[plan.figureSet - 1]!.indexOf(figure))
    expect([...places(initial)].sort()).toEqual([0, 1, 2, 3])
    expect(places(retest)).toEqual(places(initial))
    expect(retest.seed).not.toBe(initial.seed)

    for (const kind of ['initial', 'retest'] as const) {
      const plan = createSessionPlan('P019', 19, kind)
      for (const id of ['training-figure', 'training-color', 'training-switching']) {
        const block = blockOf(plan, id)
        expect(block.retry?.id).toBe(`${id}-retry`)
        expect(block.retry?.trials).toHaveLength(8)
        expect(block.retry?.trials.map((trial) => trial.id)).not.toEqual(block.trials.map((trial) => trial.id))
      }
    }
  })

  it('balances list, rule order, figure set and key arrangement over 480 allocations', () => {
    const plans = Array.from({ length: 480 }, (_, index) => createSessionPlan(`P${index + 1}`, index + 1, 'initial'))
    expect(countBy(plans, (plan) => `${plan.list}/${plan.ruleOrder[0]}/${plan.figureSet}`)).toEqual(
      Object.fromEntries(['A', 'B'].flatMap((list) => RULES.flatMap((rule) => [1, 2, 3, 4, 5].map((set) => [`${list}/${rule}/${set}`, 24])))),
    )
    const figureAt = countBy(plans.flatMap((plan) => plan.figureByPosition.map((figure, position) => `${figure}@${position}`)), String)
    const colorAt = countBy(plans.flatMap((plan) => plan.colorByPosition.map((color, position) => `${color}@${position}`)), String)
    const pairing = countBy(plans.flatMap((plan) => plan.figureByPosition.map((figure, position) => `${figure}+${plan.colorByPosition[position]}`)), String)
    expect(Object.keys(figureAt)).toHaveLength(80)
    expect(new Set(Object.values(figureAt))).toEqual(new Set([24]))
    expect(Object.keys(colorAt)).toHaveLength(16)
    expect(new Set(Object.values(colorAt))).toEqual(new Set([120]))
    expect(Object.keys(pairing)).toHaveLength(80)
    expect(new Set(Object.values(pairing))).toEqual(new Set([24]))
    for (const plan of plans) {
      expect(FIGURE_SETS[plan.figureSet - 1]).toEqual(expect.arrayContaining(plan.figureByPosition))
      expect([...plan.colorByPosition].sort()).toEqual([...COLORS].sort())
    }
  })

  it('shows one dimension alone in the baseline blocks', () => {
    const plan = createSessionPlan('P021', 21, 'initial')
    expect(blockOf(plan, 'simple').trials.every((trial) =>
      trial.rule === null && trial.sampleColor === null && trial.sampleFigure === null && trial.sampleBackground === null,
    )).toBe(true)
    for (const rule of RULES) {
      const block = blockOf(plan, `baseline-${rule}`)
      expect(block.keys).toBe(rule)
      expect(countBy(block.trials, (trial) => trial.targetPosition)).toEqual({ 0: 4, 1: 4, 2: 4, 3: 4 })
      for (const [index, trial] of block.trials.entries()) {
        expect(trial).toMatchObject({ rule, condition: 'univalent', sampleBackground: 'white', distractorPosition: null, backgroundPosition: null })
        if (rule === 'color') expect([trial.sampleFigure, keyByColor(plan, trial)]).toEqual(['patch', trial.targetPosition])
        else expect([trial.sampleColor, keyByFigure(plan, trial)]).toEqual(['gray', trial.targetPosition])
        if (index > 0) expect(trial.targetPosition).not.toBe(block.trials[index - 1]!.targetPosition)
      }
    }
  })

  it('gives each rule 24 congruent, 24 neutral and 24 incongruent trials with three attributes', () => {
    for (const [code, allocation] of [['P019', 19], ['P020', 20], ['P077', 77]] as const) {
      const plan = createSessionPlan(code, allocation, 'initial')
      const neutralPool = ALL_FIGURES.filter((figure) => !plan.figureByPosition.includes(figure))
      expect(neutralPool).toHaveLength(16)
      for (const rule of RULES) {
        const combinations = new Set<string>()
        const neutralFigures = new Set<string>()
        for (const half of [1, 2]) {
          const block = blockOf(plan, `${rule}-${half}`)
          expect(block).toMatchObject({ kind: 'scored', rule, keys: 'both' })
          expect(countBy(block.trials, (trial) => `${trial.condition}/${trial.targetPosition}`)).toEqual(
            Object.fromEntries(['congruent', 'neutral', 'incongruent'].flatMap((condition) => POSITIONS.map((position) => [`${condition}/${position}`, 3]))),
          )
          for (const [index, trial] of block.trials.entries()) {
            expect(trial.rule).toBe(rule)
            if (index > 0) expect(trial.targetPosition).not.toBe(block.trials[index - 1]!.targetPosition)
            if (index > 1) {
              expect(new Set([trial.condition, block.trials[index - 1]!.condition, block.trials[index - 2]!.condition]).size).toBeGreaterThan(1)
            }
            if (trial.condition === 'congruent') expectCongruent(plan, trial)
            else if (trial.condition === 'incongruent') {
              expectIncongruent(plan, trial)
              combinations.add(`${trial.targetPosition}/${trial.distractorPosition}/${trial.backgroundPosition}`)
            } else {
              expect(trial).toMatchObject({ sampleBackground: 'white', distractorPosition: null, backgroundPosition: null })
              if (rule === 'color') {
                expect(keyByColor(plan, trial)).toBe(trial.targetPosition)
                expect(neutralPool).toContain(trial.sampleFigure)
                neutralFigures.add(trial.sampleFigure!)
              } else {
                expect([trial.sampleColor, keyByFigure(plan, trial)]).toEqual(['gray', trial.targetPosition])
              }
            }
          }
          // In each block, for every target, each other key is once the distractor and once the background.
          for (const target of POSITIONS) {
            const own = block.trials.filter((trial) => trial.condition === 'incongruent' && trial.targetPosition === target)
            const others = POSITIONS.filter((position) => position !== target)
            expect(own.map((trial) => trial.distractorPosition).sort()).toEqual(others)
            expect(own.map((trial) => trial.backgroundPosition).sort()).toEqual(others)
          }
        }
        // Over the two blocks every combination of target, distractor and background appears once.
        expect(combinations.size).toBe(24)
        if (rule === 'color') expect(neutralFigures.size).toBe(16)
      }
    }
  })

  it('trains each rule with every condition and every key', () => {
    const plan = createSessionPlan('P019', 19, 'initial')
    for (const rule of RULES) {
      for (const block of [blockOf(plan, `training-${rule}`), blockOf(plan, `training-${rule}`).retry!]) {
        expect(block.kind).toBe('training')
        expect(countBy(block.trials, (trial) => trial.condition)).toEqual({ incongruent: 4, congruent: 2, neutral: 2 })
        expect(countBy(block.trials, (trial) => trial.targetPosition)).toEqual({ 0: 2, 1: 2, 2: 2, 3: 2 })
        for (const trial of block.trials) {
          if (trial.condition === 'incongruent') expectIncongruent(plan, trial)
          if (trial.condition === 'congruent') expectCongruent(plan, trial)
        }
      }
    }
  })

  it('alternates the rules in runs of two, with balanced conditions, in the switching block', () => {
    for (const [code, allocation] of [['P019', 19], ['P020', 20], ['P101', 101]] as const) {
      const plan = createSessionPlan(code, allocation, 'initial')
      const block = blockOf(plan, 'switching')
      expect(block).toMatchObject({ kind: 'switching', rule: 'mixed', keys: 'both' })
      expect(block.trials).toHaveLength(SWITCHING_TRIALS)
      const second: Rule = plan.ruleOrder[0] === 'color' ? 'figure' : 'color'
      for (const [index, trial] of block.trials.entries()) {
        expect(trial.rule).toBe(Math.floor(index / 2) % 2 === 0 ? plan.ruleOrder[0] : second)
        expect(trial.transition).toBe(index === 0 ? 'start' : index % 2 === 0 ? 'switch' : 'repeat')
        if (index > 0) expect(trial.targetPosition).not.toBe(block.trials[index - 1]!.targetPosition)
        if (trial.condition === 'incongruent') expectIncongruent(plan, trial)
        else expectCongruent(plan, trial)
      }
      expect(countBy(block.trials, (trial) => `${trial.rule}/${block.trials.indexOf(trial) % 2}/${trial.condition}`)).toEqual(
        Object.fromEntries(RULES.flatMap((rule) => [0, 1].flatMap((place) => ['congruent', 'incongruent'].map((condition) => [`${rule}/${place}/${condition}`, 6])))),
      )
      for (const rule of RULES) {
        for (const target of POSITIONS) {
          const own = block.trials.filter((trial) => trial.rule === rule && trial.targetPosition === target)
          expect(countBy(own, (trial) => trial.condition)).toEqual({ congruent: 3, incongruent: 3 })
          const others = POSITIONS.filter((position) => position !== target)
          const incongruent = own.filter((trial) => trial.condition === 'incongruent')
          expect(incongruent.map((trial) => trial.distractorPosition).sort()).toEqual(others)
          expect(incongruent.map((trial) => trial.backgroundPosition).sort()).toEqual(others)
        }
      }
      const training = blockOf(plan, 'training-switching')
      expect(training.kind).toBe('switching-training')
      expect(countBy(training.trials, (trial) => `${trial.rule}/${trial.condition}`)).toEqual({
        'color/congruent': 2, 'color/incongruent': 2, 'figure/congruent': 2, 'figure/incongruent': 2,
      })
    }
  })

  it('generates a plan for a wide range of codes and allocations', () => {
    for (let allocation = 1; allocation <= 200; allocation++) {
      for (const kind of ['initial', 'retest'] as const) {
        const plan = createSessionPlan(`COD-${allocation * 7}`, allocation, kind)
        expect(plan.blocks.reduce((sum, block) => sum + block.trials.length, 0)).toBe(260)
      }
    }
    expect(() => createSessionPlan('P001', 0, 'initial')).toThrow()
    expect(() => createSessionPlan('  ', 1, 'initial')).toThrow()
  })
})

const sample: Trial = {
  id: 'figure-1-1',
  blockId: 'figure-1',
  index: 1,
  kind: 'scored',
  rule: 'figure',
  condition: 'incongruent',
  transition: null,
  sampleColor: 'red',
  sampleFigure: 'f01',
  sampleBackground: 'green',
  targetPosition: 0,
  distractorPosition: 2,
  backgroundPosition: 3,
}

describe('trial records', () => {
  it('classifies each response', () => {
    const respond = (responsePosition: number | null, latency: number | null, flags: TrialRecord['technicalFlags'] = []) =>
      recordTrial(sample, {
        responsePosition,
        onsetMs: 1000,
        responseMs: latency === null ? null : 1000 + latency,
        technicalFlags: flags,
      })
    expect(respond(0, 800)).toMatchObject({ outcome: 'correct', correct: true, latencyMs: 800, eligibleForLatency: true, eligibleForAccuracy: true })
    expect(respond(2, 800)).toMatchObject({ outcome: 'distractor-error', correct: false, eligibleForLatency: false, eligibleForAccuracy: true })
    expect(respond(3, 800)).toMatchObject({ outcome: 'background-error', correct: false, eligibleForLatency: false, eligibleForAccuracy: true })
    expect(respond(1, 800)).toMatchObject({ outcome: 'other-error', correct: false })
    expect(respond(null, null)).toMatchObject({ outcome: 'omission', correct: false, eligibleForAccuracy: true })
    expect(respond(0, TIMING.responseWindowMs + 1).outcome).toBe('omission')
    expect(respond(0, TIMING.anticipationMs - 1)).toMatchObject({ outcome: 'anticipation', correct: null, eligibleForAccuracy: false })
    expect(respond(0, 800, ['blur'])).toMatchObject({ outcome: 'invalid', correct: null, eligibleForAccuracy: false, eligibleForLatency: false })
    expect(respond(7, 800)).toMatchObject({ outcome: 'invalid', technicalFlags: ['wrong-input'] })
    // A neutral or congruent trial has no distractor and no background key.
    const neutral = { ...sample, condition: 'neutral' as const, sampleColor: 'gray' as const, sampleBackground: 'white' as const, distractorPosition: null, backgroundPosition: null }
    expect(recordTrial(neutral, { responsePosition: 2, onsetMs: 0, responseMs: 500 }).outcome).toBe('other-error')
  })
})

describe('session summary', () => {
  let counter = 0
  function record(
    kind: BlockKind, rule: Rule | null, condition: Condition, latency: number,
    options: { transition?: Transition; response?: number } = {},
  ): TrialRecord {
    counter += 1
    const incongruent = condition === 'incongruent'
    const trial: Trial = {
      ...sample,
      id: `t-${counter}`,
      blockId: kind,
      index: counter,
      kind,
      rule,
      condition,
      transition: options.transition ?? null,
      distractorPosition: incongruent ? 2 : null,
      backgroundPosition: incongruent ? 3 : null,
    }
    return recordTrial(trial, { responsePosition: options.response ?? 0, onsetMs: 0, responseMs: latency })
  }
  const repeat = (count: number, make: (index: number) => TrialRecord) => Array.from({ length: count }, (_, index) => make(index))

  it('measures interference and facilitation for each rule from the median log latency', () => {
    const records = [
      ...repeat(16, (index) => record('scored', 'figure', 'congruent', index < 8 ? 400 : 900)),
      ...repeat(16, (index) => record('scored', 'figure', 'incongruent', index < 8 ? 800 : 1800)),
      ...repeat(8, () => record('scored', 'figure', 'neutral', 800)),
      record('scored', 'figure', 'incongruent', 700, { response: 2 }),
      record('scored', 'figure', 'incongruent', 700, { response: 3 }),
      ...repeat(16, () => record('scored', 'color', 'congruent', 500)),
      ...repeat(15, () => record('scored', 'color', 'incongruent', 600)),
    ]
    const summary = summarizeSession(records)
    const figure = summary.interference.figure
    expect(figure.deltaLogRt).toBeCloseTo(Math.log(2), 12)
    expect(figure.percentChange).toBeCloseTo(100, 9)
    expect(figure.absoluteDifferenceMs).toBe(1300 - 650)
    expect(figure.interferenceVsNeutralLogRt).toBeCloseTo(Math.log(1200 / 800), 12)
    expect(figure.facilitationLogRt).toBeCloseTo(Math.log(800 / 600), 12)
    expect(figure).toMatchObject({ congruentCorrect: 16, incongruentCorrect: 16, neutralCorrect: 8, distractorErrors: 1 })
    const row = summary.byCondition.find((entry) => entry.kind === 'scored' && entry.rule === 'figure' && entry.condition === 'incongruent')!
    expect(row).toMatchObject({ recordedCount: 18, correctCount: 16, distractorErrorCount: 1, backgroundErrorCount: 1, otherErrorCount: 0 })
    // Fifteen correct incongruent trials are one short of the minimum.
    expect(summary.interference.color).toMatchObject({ deltaLogRt: null, percentChange: null, incongruentCorrect: 15 })
    expect(summary.switching).toBeNull()
    expect(summary.totalRecordedTrials).toBe(records.length)
  })

  it('measures the switch cost and the mixing cost in the switching block', () => {
    const records = [
      ...repeat(32, () => record('scored', 'color', 'congruent', 500)),
      record('switching', 'color', 'congruent', 5000, { transition: 'start' }),
      ...repeat(16, () => record('switching', 'figure', 'incongruent', 1500, { transition: 'switch' })),
      ...repeat(16, () => record('switching', 'color', 'congruent', 1000, { transition: 'repeat' })),
    ]
    const switching = summarizeSession(records).switching!
    expect(switching.switchCostLogRt).toBeCloseTo(Math.log(1.5), 12)
    expect(switching.percentChange).toBeCloseTo(50, 9)
    expect(switching.mixingCostLogRt).toBeCloseTo(Math.log(2), 12)
    expect(switching).toMatchObject({ switchCorrect: 16, repeatCorrect: 16 })
  })
})

describe('colour check', () => {
  it('asks for every colour the same number of times, with all colours on offer', () => {
    const items = createColorCheck(1234)
    expect(items).toHaveLength(COLORS.length * COLOR_CHECK_REPETITIONS)
    expect(countBy(items, (item) => item.sample)).toEqual(Object.fromEntries(COLORS.map((color) => [color, COLOR_CHECK_REPETITIONS])))
    for (const [index, item] of items.entries()) {
      expect([...item.options].sort()).toEqual([...COLORS].sort())
      if (index > 0) expect(item.sample).not.toBe(items[index - 1]!.sample)
    }
    expect(createColorCheck(1234)).toEqual(items)
    expect(createColorCheck(1234, 2)).not.toEqual(items)
  })

  it('passes only when every comparison is right and names the confused pairs', () => {
    const items = createColorCheck(99)
    const right = items.map((item) => ({ sample: item.sample, chosen: item.sample }))
    expect(scoreColorCheck(right)).toEqual({ total: 8, correct: 8, passed: true, confusions: [] })
    const wrong = right.map((response, index) =>
      index === 0 ? { ...response, chosen: COLORS.find((color) => color !== response.sample)! } : response,
    )
    const result = scoreColorCheck(wrong)
    expect(result).toMatchObject({ total: 8, correct: 7, passed: false })
    expect(result.confusions).toHaveLength(1)
    expect(scoreColorCheck(right.slice(0, 7)).passed).toBe(false)
  })
})
