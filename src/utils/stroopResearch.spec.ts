import { describe, expect, it } from 'vitest'
import {
  COLOR_CHECK_REPETITIONS,
  FIGURES,
  KEY_FIGURES,
  NEUTRAL_COLOR,
  NEUTRAL_FIGURE,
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
import type { Block, ColorId, FigureId, Rule, SessionPlan, Trial, TrialInput } from './stroopResearch'

const POSITIONS = [0, 1, 2, 3]
const COLORS = Object.keys(PALETTE) as ColorId[]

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

// Position of the key that shares the colour or the figure of the sample (-1 when none).
function keyByColor(plan: SessionPlan, trial: Trial): number {
  return plan.colorByPosition.findIndex((color) => color === trial.sampleColor)
}

function keyByFigure(plan: SessionPlan, trial: Trial): number {
  return plan.figureByPosition.findIndex((figure) => figure === trial.sampleFigure)
}

describe('stimuli', () => {
  const cells = (figure: FigureId) =>
    FIGURES[figure].flatMap((row, line) => [...row].flatMap((value, column) => value === '1' ? [`${line},${column}`] : []))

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

  it('draws every figure as one connected piece of 12 pixels, without holes or symmetry', () => {
    for (const figure of Object.keys(FIGURES) as FigureId[]) {
      const rows = FIGURES[figure]
      expect(rows).toHaveLength(5)
      expect(rows.every((row) => /^[01]{5}$/.test(row))).toBe(true)
      const filled = new Set(cells(figure))
      expect(filled.size).toBe(12)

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
      expect(reach([...filled][0]!, (cell) => filled.has(cell))).toBe(12)
      const framed = (cell: string) => {
        const [line, column] = cell.split(',').map(Number) as [number, number]
        return line >= -1 && line <= 5 && column >= -1 && column <= 5 && !filled.has(cell)
      }
      expect(reach('-1,-1', framed)).toBe(49 - 12)

      const transformed = (flipLine: boolean, flipColumn: boolean, transpose: boolean) =>
        [...filled].map((cell) => {
          let [line, column] = cell.split(',').map(Number) as [number, number]
          if (transpose) [line, column] = [column, line]
          return `${flipLine ? 4 - line : line},${flipColumn ? 4 - column : column}`
        }).sort().join(' ')
      const original = transformed(false, false, false)
      for (const transpose of [false, true]) {
        for (const flipLine of [false, true]) {
          for (const flipColumn of [false, true]) {
            if (transpose || flipLine || flipColumn) {
              expect(transformed(flipLine, flipColumn, transpose)).not.toBe(original)
            }
          }
        }
      }
    }
  })

  it('keeps the figures apart: any two differ in at least 12 of the 25 pixels', () => {
    const figures = Object.keys(FIGURES) as FigureId[]
    expect(figures).toEqual([NEUTRAL_FIGURE, ...KEY_FIGURES])
    for (const first of figures) {
      for (const second of figures) {
        if (first >= second) continue
        const other = new Set(cells(second))
        const shared = cells(first).filter((cell) => other.has(cell)).length
        expect(24 - 2 * shared).toBeGreaterThanOrEqual(12)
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
      ['figure-1', 30],
      ['figure-2', 30],
      ['training-color', 8],
      ['color-1', 30],
      ['color-2', 30],
      ['training-switching', 8],
      ['switching', SWITCHING_TRIALS],
    ])
    expect(retest.blocks.map((block) => block.id)).toEqual(initial.blocks.map((block) => block.id))
    expect(retest.colorByPosition).toEqual(initial.colorByPosition)
    expect(retest.figureByPosition).toEqual(initial.figureByPosition)
    expect(retest.ruleOrder).toEqual(initial.ruleOrder)
    expect([initial.list, retest.list]).toEqual(['A', 'B'])
    expect(retest.seed).not.toBe(initial.seed)
    expect(blockOf(retest, 'color-1').trials).not.toEqual(blockOf(initial, 'color-1').trials)

    const trials = initial.blocks.flatMap((block) => [...block.trials, ...(block.retry?.trials ?? [])])
    expect(new Set(trials.map((trial) => trial.id)).size).toBe(trials.length)
    expect(initial.blocks.filter((block) => block.retry).map((block) => block.retry!.id)).toEqual([
      'training-figure-retry',
      'training-color-retry',
      'training-switching-retry',
    ])
    expect(() => createSessionPlan('P015', 0, 'initial')).toThrow()
    expect(() => createSessionPlan(' ', 1, 'initial')).toThrow()
  })

  it('balances list, rule order, positions and colour-figure pairings over 96 allocations', () => {
    const plans = Array.from({ length: 96 }, (_, index) => createSessionPlan(`P${index + 1}`, index + 1, 'initial'))
    expect(new Set(plans.map((plan) =>
      `${plan.list}/${plan.ruleOrder[0]}/${plan.figureByPosition.join('')}/${plan.colorByPosition.join('')}`,
    )).size).toBe(96)
    expect(countBy(plans, (plan) => `${plan.list}/${plan.ruleOrder[0]}`)).toEqual({
      'A/color': 24, 'B/color': 24, 'A/figure': 24, 'B/figure': 24,
    })

    const figureAt = countBy(plans.flatMap((plan) => plan.figureByPosition.map((figure, position) => `${figure}@${position}`)), String)
    const colorAt = countBy(plans.flatMap((plan) => plan.colorByPosition.map((color, position) => `${color}@${position}`)), String)
    const pairs = countBy(plans.flatMap((plan) => plan.figureByPosition.map((figure, position) => `${figure}+${plan.colorByPosition[position]}`)), String)
    for (const counts of [figureAt, colorAt, pairs]) {
      expect(Object.values(counts)).toEqual(Array(16).fill(24))
    }
    for (const plan of plans) {
      expect([...plan.figureByPosition].sort()).toEqual([...KEY_FIGURES])
      expect([...plan.colorByPosition].sort()).toEqual([...COLORS].sort())
    }
    expect(createSessionPlan('P097', 97, 'initial').figureByPosition).toEqual(plans[0]!.figureByPosition)
  })

  it('shows one dimension alone in the baseline blocks', () => {
    const plan = createSessionPlan('P015', 15, 'initial')
    const simple = blockOf(plan, 'simple')
    expect(simple.keys).toBe('none')
    expect(simple.trials.every((trial) => trial.rule === null && trial.sampleColor === null && trial.sampleFigure === null)).toBe(true)
    expect(Object.values(countBy(simple.trials, (trial) => trial.targetPosition))).toEqual([3, 3, 3, 3])

    const color = blockOf(plan, 'baseline-color')
    expect(color.keys).toBe('color')
    expect(color.trials.every((trial) =>
      trial.rule === 'color' && trial.condition === 'univalent' && trial.sampleFigure === 'patch' &&
      keyByColor(plan, trial) === trial.targetPosition,
    )).toBe(true)

    const figure = blockOf(plan, 'baseline-figure')
    expect(figure.keys).toBe('figure')
    expect(figure.trials.every((trial) =>
      trial.rule === 'figure' && trial.condition === 'univalent' && trial.sampleColor === 'gray' &&
      keyByFigure(plan, trial) === trial.targetPosition,
    )).toBe(true)

    for (const block of [simple, color, figure]) {
      expect(Object.values(countBy(block.trials, (trial) => trial.targetPosition))).toEqual(
        Array(4).fill(block.trials.length / 4),
      )
      block.trials.forEach((trial, index) => {
        expect(trial.targetPosition).not.toBe(block.trials[index - 1]?.targetPosition)
        expect(trial.distractorPosition).toBeNull()
      })
    }
  })

  it('puts the two dimensions in agreement, in conflict or apart in the single-rule blocks', () => {
    for (const allocation of [1, 4, 9, 19, 48, 63, 96, 120, 142]) {
      const plan = createSessionPlan(`P${allocation}`, allocation, 'initial')
      for (const rule of RULES) {
        const relevantKey = rule === 'color' ? keyByColor : keyByFigure
        const ignoredKey = rule === 'color' ? keyByFigure : keyByColor
        const blocks = [1, 2].map((half) => blockOf(plan, `${rule}-${half}`))
        const neutralTargets: number[] = []

        for (const block of blocks) {
          expect(block.keys).toBe('both')
          expect(countBy(block.trials, (trial) => trial.condition)).toEqual({ congruent: 12, incongruent: 12, neutral: 6 })
          const pairs = countBy(
            block.trials.filter((trial) => trial.condition === 'incongruent'),
            (trial) => `${trial.targetPosition}-${trial.distractorPosition}`,
          )
          expect(Object.values(pairs)).toEqual(Array(12).fill(1))
          expect(Object.values(countBy(
            block.trials.filter((trial) => trial.condition === 'congruent'),
            (trial) => trial.targetPosition,
          ))).toEqual([3, 3, 3, 3])

          block.trials.forEach((trial, index) => {
            expect(trial.rule).toBe(rule)
            expect(trial.transition).toBeNull()
            expect(relevantKey(plan, trial)).toBe(trial.targetPosition)
            if (trial.condition === 'congruent') {
              expect(ignoredKey(plan, trial)).toBe(trial.targetPosition)
              expect(trial.distractorPosition).toBeNull()
            } else if (trial.condition === 'incongruent') {
              expect(ignoredKey(plan, trial)).toBe(trial.distractorPosition)
              expect(trial.distractorPosition).not.toBe(trial.targetPosition)
            } else {
              expect(ignoredKey(plan, trial)).toBe(-1)
              expect(rule === 'color' ? trial.sampleFigure : trial.sampleColor).toBe(
                rule === 'color' ? NEUTRAL_FIGURE : 'gray',
              )
              neutralTargets.push(trial.targetPosition)
            }
            const previous = block.trials[index - 1]
            expect(trial.targetPosition).not.toBe(previous?.targetPosition)
            if (previous?.condition === block.trials[index - 2]?.condition) {
              expect(trial.condition).not.toBe(previous?.condition)
            }
          })
        }
        expect(Object.values(countBy(neutralTargets, String))).toEqual([3, 3, 3, 3])

        for (const block of [blockOf(plan, `training-${rule}`), blockOf(plan, `training-${rule}`).retry!]) {
          expect(block.kind).toBe('training')
          expect(countBy(block.trials, (trial) => trial.condition)).toEqual({ congruent: 4, incongruent: 4 })
          expect(Object.values(countBy(block.trials, (trial) => trial.targetPosition))).toEqual([2, 2, 2, 2])
        }
      }
    }
  })

  it('alternates the rule in runs of two, with both places of the run balanced', () => {
    for (const allocation of [1, 2, 3, 4, 27, 58, 96, 131]) {
      const plan = createSessionPlan(`P${allocation}`, allocation, 'retest')
      const block = blockOf(plan, 'switching')
      const second = plan.ruleOrder[1]!
      expect(block.rule).toBe('mixed')
      expect(block.trials).toHaveLength(SWITCHING_TRIALS)

      block.trials.forEach((trial, index) => {
        expect(trial.rule).toBe(Math.floor(index / 2) % 2 === 0 ? plan.ruleOrder[0] : second)
        expect(trial.transition).toBe(index === 0 ? 'start' : index % 2 === 0 ? 'switch' : 'repeat')
        expect(trial.targetPosition).not.toBe(block.trials[index - 1]?.targetPosition)
        expect(['congruent', 'incongruent']).toContain(trial.condition)
        const relevantKey = trial.rule === 'color' ? keyByColor : keyByFigure
        const ignoredKey = trial.rule === 'color' ? keyByFigure : keyByColor
        expect(relevantKey(plan, trial)).toBe(trial.targetPosition)
        expect(ignoredKey(plan, trial)).toBe(trial.condition === 'congruent' ? trial.targetPosition : trial.distractorPosition)
      })

      for (const rule of RULES) {
        const ofRule = block.trials.filter((trial) => trial.rule === rule)
        const pairs = countBy(
          ofRule.filter((trial) => trial.condition === 'incongruent'),
          (trial) => `${trial.targetPosition}-${trial.distractorPosition}`,
        )
        expect(Object.values(pairs)).toEqual(Array(12).fill(1))
        for (const place of [0, 1]) {
          const inPlace = ofRule.filter((trial) => (trial.index - 1) % 2 === place)
          expect(countBy(inPlace, (trial) => trial.condition)).toEqual({ congruent: 6, incongruent: 6 })
          expect(Object.values(countBy(inPlace, (trial) => trial.targetPosition))).toEqual([3, 3, 3, 3])
        }
      }

      const training = blockOf(plan, 'training-switching')
      expect(training.kind).toBe('switching-training')
      expect(training.trials.map((trial) => trial.rule)).toEqual(
        [0, 1, 2, 3, 4, 5, 6, 7].map((index) => Math.floor(index / 2) % 2 === 0 ? plan.ruleOrder[0] : second),
      )
      for (const rule of RULES) {
        expect(countBy(training.trials.filter((trial) => trial.rule === rule), (trial) => trial.condition)).toEqual({
          congruent: 2, incongruent: 2,
        })
      }
    }
  })

  it('generates a plan for a wide range of codes and allocations', () => {
    for (let allocation = 1; allocation <= 400; allocation++) {
      expect(() => createSessionPlan(`P-${allocation}`, allocation, allocation % 2 ? 'initial' : 'retest')).not.toThrow()
    }
  })
})

describe('scoring', () => {
  const plan = createSessionPlan('P007', 7, 'initial')
  const scored = (rule: Rule) => [1, 2].flatMap((half) => blockOf(plan, `${rule}-${half}`).trials)
  const incongruent = scored('color').find((trial) => trial.condition === 'incongruent')!
  const respond = (trial: Trial, latencyMs: number, values: Partial<TrialInput> = {}) =>
    recordTrial(trial, {
      responsePosition: trial.targetPosition,
      onsetMs: 100,
      responseMs: 100 + latencyMs,
      ...values,
    })

  it('distinguishes distractor errors, other errors, omissions, anticipation and invalid trials', () => {
    const otherPosition = POSITIONS.find(
      (position) => position !== incongruent.targetPosition && position !== incongruent.distractorPosition,
    )!
    expect(respond(incongruent, 200, { responsePosition: incongruent.distractorPosition })).toMatchObject({
      outcome: 'distractor-error',
      correct: false,
      eligibleForAccuracy: true,
      eligibleForLatency: false,
    })
    expect(respond(incongruent, 200, { responsePosition: otherPosition }).outcome).toBe('other-error')
    const congruent = scored('figure').find((trial) => trial.condition === 'congruent')!
    expect(respond(congruent, 200, { responsePosition: (congruent.targetPosition + 1) % 4 }).outcome).toBe('other-error')
    expect(respond(incongruent, 200, { responsePosition: null, responseMs: null })).toMatchObject({
      outcome: 'omission',
      correct: false,
      eligibleForAccuracy: true,
      eligibleForLatency: false,
      latencyMs: null,
    })
    expect(respond(incongruent, TIMING.responseWindowMs + 1).outcome).toBe('omission')
    expect(respond(incongruent, TIMING.responseWindowMs).outcome).toBe('correct')
    expect(respond(incongruent, TIMING.anticipationMs - 1)).toMatchObject({
      outcome: 'anticipation',
      correct: null,
      eligibleForAccuracy: false,
      eligibleForLatency: false,
    })
    expect(respond(incongruent, TIMING.anticipationMs).outcome).toBe('correct')
    expect(respond(incongruent, 300, { technicalFlags: ['visibility', 'visibility'] })).toMatchObject({
      outcome: 'invalid',
      correct: null,
      eligibleForAccuracy: false,
      eligibleForLatency: false,
      technicalFlags: ['visibility'],
      latencyMs: 300,
    })
    expect(respond(incongruent, -1).technicalFlags).toContain('clock')
    expect(respond(incongruent, 300, { responsePosition: 4 }).technicalFlags).toContain('wrong-input')
    expect(recordTrial(incongruent, {
      responsePosition: null,
      onsetMs: null,
      responseMs: null,
      technicalFlags: ['visibility'],
    }).technicalFlags).toEqual(['visibility'])
  })

  it('computes the interference of each rule from eligible correct trials only', () => {
    const of = (rule: Rule, condition: string) => scored(rule).filter((trial) => trial.condition === condition)
    const records = [
      ...of('color', 'congruent').slice(0, 16).map((trial, index) => respond(trial, index < 8 ? 400 : 900)),
      ...of('color', 'incongruent').slice(0, 16).map((trial) => respond(trial, 1200)),
      ...of('color', 'neutral').slice(0, 8).map((trial) => respond(trial, 800)),
      respond(of('color', 'congruent')[16]!, 4000, { technicalFlags: ['frame-gap'] }),
      respond(of('color', 'congruent')[17]!, 400, { responsePosition: null, responseMs: null }),
      respond(of('color', 'incongruent')[16]!, 500, {
        responsePosition: of('color', 'incongruent')[16]!.distractorPosition,
      }),
      ...of('figure', 'congruent').slice(0, 16).map((trial) => respond(trial, 500)),
      ...of('figure', 'incongruent').slice(0, 15).map((trial) => respond(trial, 1000)),
    ]

    const summary = summarizeSession(records)
    // Median of the logs: the congruent trials sit at 400 and 900 ms, geometric centre 600 ms.
    expect(summary.interference.color.deltaLogRt).toBeCloseTo(Math.log(2))
    expect(summary.interference.color.percentChange).toBeCloseTo(100)
    expect(summary.interference.color.absoluteDifferenceMs).toBe(550)
    expect(summary.interference.color.interferenceVsNeutralLogRt).toBeCloseTo(Math.log(1200 / 800))
    expect(summary.interference.color.facilitationLogRt).toBeCloseTo(Math.log(800 / 600))
    expect(summary.interference.color).toMatchObject({
      congruentCorrect: 16,
      incongruentCorrect: 16,
      neutralCorrect: 8,
      distractorErrors: 1,
    })
    expect(summary.byCondition.find((row) => row.rule === 'color' && row.condition === 'congruent')).toMatchObject({
      kind: 'scored',
      eligibleCount: 17,
      correctCount: 16,
      accuracy: 16 / 17,
      invalidCount: 1,
      omissionCount: 1,
    })

    // One correct trial short of the minimum: the cost of the figure rule stays undefined.
    expect(summary.interference.figure).toMatchObject({ deltaLogRt: null, percentChange: null, incongruentCorrect: 15 })
    expect(summary.switching).toBeNull()
    expect(summarizeSession([]).interference.color.percentChange).toBeNull()
  })

  it('computes the switch cost and the mixing cost of the alternating block', () => {
    const switching = blockOf(plan, 'switching').trials
    const records = [
      ...scored('color').filter((trial) => trial.condition !== 'neutral').map((trial) => respond(trial, 500)),
      ...switching.map((trial) => respond(trial, trial.transition === 'switch' ? 1500 : 1000)),
    ]
    const summary = summarizeSession(records)
    expect(summary.switching).toMatchObject({ switchCorrect: 23, repeatCorrect: 24 })
    expect(summary.switching?.switchCostLogRt).toBeCloseTo(Math.log(1.5))
    expect(summary.switching?.percentChange).toBeCloseTo(50)
    expect(summary.switching?.mixingCostLogRt).toBeCloseTo(Math.log(2))
    expect(summary.byCondition.filter((row) => row.kind === 'switching').map((row) => row.transition).sort()).toEqual([
      'repeat', 'switch',
    ])
    expect(summary.totalRecordedTrials).toBe(48 + SWITCHING_TRIALS)
  })
})

describe('colour check', () => {
  it('samples every colour equally, offers all colours and never repeats a sample in a row', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const items = createColorCheck(seed)
      expect(items).toHaveLength(COLORS.length * COLOR_CHECK_REPETITIONS)
      expect(Object.values(countBy(items, (item) => item.sample))).toEqual(
        Array(COLORS.length).fill(COLOR_CHECK_REPETITIONS),
      )
      for (const [index, item] of items.entries()) {
        expect([...item.options].sort()).toEqual([...COLORS].sort())
        expect(item.sample).not.toBe(items[index - 1]?.sample)
      }
    }
    expect(createColorCheck(77)).toEqual(createColorCheck(77))
    expect(createColorCheck(77, 2)).not.toEqual(createColorCheck(77))
  })

  it('passes only a complete check without errors and names each confused pair once', () => {
    const right = createColorCheck(31).map(({ sample }) => ({ sample, chosen: sample }))
    expect(scoreColorCheck(right)).toEqual({ total: 8, correct: 8, passed: true, confusions: [] })
    expect(scoreColorCheck(right.slice(1)).passed).toBe(false)
    expect(scoreColorCheck([]).passed).toBe(false)

    const wrong = right.map((response) => {
      if (response.sample === 'green') return { ...response, chosen: 'red' as const }
      if (response.sample === 'red') return { ...response, chosen: 'green' as const }
      if (response.sample === 'blue') return { ...response, chosen: 'amber' as const }
      return response
    })
    expect(scoreColorCheck(wrong)).toEqual({
      total: 8,
      correct: 2,
      passed: false,
      confusions: ['amber~blue', 'green~red'],
    })
  })
})
