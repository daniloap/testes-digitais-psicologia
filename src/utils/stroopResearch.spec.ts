import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  COLOR_CHECK_REPETITIONS,
  PALETTE,
  TIMING,
  createColorCheck,
  createSessionPlan,
  recordTrial,
  scoreColorCheck,
  summarizeSession,
} from './stroopResearch'
import type { ColorId, Trial, TrialInput } from './stroopResearch'

function scoredTrials(trials: Trial[], scenario: Trial['scenario']): Trial[] {
  return trials.filter((trial) => trial.kind === 'scored' && trial.scenario === scenario)
}

function countBy<T>(values: T[], keyFor: (value: T) => string | number): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const value of values) {
    const key = keyFor(value)
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}

function matrixEntry(trial: Trial): string {
  return JSON.stringify([
    trial.category,
    trial.condition,
    trial.targetPosition,
    trial.distractorPosition,
    trial.stimulusColor,
    trial.colorsByPosition,
  ])
}

describe('Stroop research design', () => {
  it('creates reproducible balanced lists, with parallel retest and stable positions', () => {
    const initial = createSessionPlan('P019', 19, 'initial')
    const retest = createSessionPlan('P019', 19, 'retest')

    expect(initial).toEqual(createSessionPlan('P019', 19, 'initial'))
    expect(initial.blocks.map((block) => block.trials.length)).toEqual([12, 16, 8, 30, 30, 30, 30])
    expect(retest.blocks.map((block) => block.trials.length)).toEqual([12, 16, 8, 30, 30])
    expect(retest.scenarioOrder).toEqual(['wardrobe'])
    expect(retest.categoryByPosition).toEqual(initial.categoryByPosition)
    expect(retest.seed).not.toBe(initial.seed)
    expect(retest.list).toBe('B')
    expect(initial.list).toBe('A')
    expect(initial.repeatTraining.id).not.toBe(initial.blocks[2]!.id)
    const initialTrials = initial.blocks.flatMap((block) => block.trials)
    const retestTrials = retest.blocks.flatMap((block) => block.trials)
    expect(scoredTrials(initialTrials, 'wardrobe').map(matrixEntry)).not.toEqual(
      scoredTrials(retestTrials, 'wardrobe').map(matrixEntry),
    )
  })

  it('balances list, scenario order and each spatial permutation across sequential allocations', () => {
    const labels = Array.from({ length: 96 }, (_, index) => {
      const { list, scenarioOrder, categoryByPosition } = createSessionPlan(
        `P${index + 1}`,
        index + 1,
        'initial',
      )
      return `${list}/${scenarioOrder[0]}/${categoryByPosition.join('/')}`
    })
    expect(new Set(labels).size).toBe(96)
    expect(createSessionPlan('P097', 97, 'initial').categoryByPosition).toEqual(
      createSessionPlan('P001', 1, 'initial').categoryByPosition,
    )
  })

  it('balances conditions, target positions, distractor pairs and stimulus colors in both scenarios', () => {
    for (const allocation of [1, 4, 9, 19, 48, 63, 96, 120, 142]) {
      const plan = createSessionPlan(`P${allocation}`, allocation, 'initial')
      const trials = plan.blocks.flatMap((block) => block.trials)
      expect(new Set(trials.map((trial) => trial.id)).size).toBe(trials.length)
      const wardrobe = scoredTrials(trials, 'wardrobe')
      const neutral = scoredTrials(trials, 'neutral')
      expect(wardrobe.map(matrixEntry).sort()).toEqual(neutral.map(matrixEntry).sort())

      for (const [condition, count, perTarget] of [
        ['congruent', 24, 6],
        ['incongruent', 24, 6],
        ['neutral', 12, 3],
      ] as const) {
        const conditionTrials = wardrobe.filter((trial) => trial.condition === condition)
        expect(conditionTrials).toHaveLength(count)
        expect(Object.values(countBy(conditionTrials, (trial) => trial.targetPosition))).toEqual(
          Array(CATEGORIES.length).fill(perTarget),
        )
        const stimulusCounts = Object.values(
          countBy(conditionTrials, (trial) => trial.stimulusColor!),
        )
        expect(stimulusCounts).toHaveLength(Object.keys(PALETTE).length)
        expect(Math.max(...stimulusCounts) - Math.min(...stimulusCounts)).toBeLessThanOrEqual(1)
      }

      for (const block of plan.blocks.filter((entry) => entry.kind === 'scored')) {
        expect(countBy(block.trials, (trial) => trial.condition)).toEqual({
          congruent: 12,
          incongruent: 12,
          neutral: 6,
        })
        const pairCounts = countBy(
          block.trials.filter((trial) => trial.condition === 'incongruent'),
          (trial) => `${trial.targetPosition}-${trial.distractorPosition}`,
        )
        expect(Object.values(pairCounts)).toEqual(Array(12).fill(1))

        for (const [index, trial] of block.trials.entries()) {
          expect(trial.category).toBe(plan.categoryByPosition[trial.targetPosition])
          expect(trial.colorsByPosition).not.toContain(null)
          expect(new Set(trial.colorsByPosition).size).toBe(CATEGORIES.length)
          const colorMatchPosition = trial.colorsByPosition.indexOf(trial.stimulusColor)
          if (trial.condition === 'congruent') {
            expect(colorMatchPosition).toBe(trial.targetPosition)
          } else if (trial.condition === 'incongruent') {
            expect(colorMatchPosition).toBe(trial.distractorPosition)
            expect(colorMatchPosition).not.toBe(trial.targetPosition)
          } else {
            expect(colorMatchPosition).toBe(-1)
            expect(trial.distractorPosition).toBeNull()
          }
          const previous = block.trials[index - 1]
          expect(trial.targetPosition).not.toBe(previous?.targetPosition)
          expect(trial.stimulusColor).not.toBe(previous?.stimulusColor)
          if (previous?.condition === block.trials[index - 2]?.condition) {
            expect(trial.condition).not.toBe(previous?.condition)
          }
        }
      }
    }
  })

  it('covers every control position and requires positive integer allocations', () => {
    const plan = createSessionPlan('P015', 15, 'initial')
    const [simple, baseline, training] = plan.blocks
    expect(simple?.trials.every((trial) => trial.category === null && trial.condition === 'simple')).toBe(true)
    expect(Object.values(countBy(simple!.trials, (trial) => trial.targetPosition))).toEqual([3, 3, 3, 3])
    expect(Object.values(countBy(baseline!.trials, (trial) => trial.targetPosition))).toEqual([4, 4, 4, 4])
    expect(baseline?.trials.every((trial) => trial.colorsByPosition.every((color) => color === null))).toBe(true)
    expect(countBy(training!.trials, (trial) => trial.condition)).toEqual({ congruent: 4, incongruent: 4 })
    expect(() => createSessionPlan('P015', 0, 'initial')).toThrow()
    expect(() => createSessionPlan(' ', 1, 'initial')).toThrow()
  })
})

describe('Stroop research scoring', () => {
  const trials = scoredTrials(
    createSessionPlan('P007', 7, 'initial').blocks.flatMap((block) => block.trials),
    'wardrobe',
  )
  const incorrect = trials.find((trial) => trial.condition === 'incongruent')!
  const respond = (trial: Trial, latencyMs: number, values: Partial<TrialInput> = {}) =>
    recordTrial(trial, {
      responsePosition: trial.targetPosition,
      onsetMs: 100,
      responseMs: 100 + latencyMs,
      ...values,
    })

  it('distinguishes color interference errors, omissions, anticipation and technical invalidity', () => {
    const otherPosition = [0, 1, 2, 3].find(
      (position) => position !== incorrect.targetPosition && position !== incorrect.distractorPosition,
    )!
    expect(respond(incorrect, 200, { responsePosition: incorrect.distractorPosition })).toMatchObject({
      outcome: 'color-error',
      correct: false,
      eligibleForAccuracy: true,
      eligibleForLatency: false,
    })
    expect(respond(incorrect, 200, { responsePosition: otherPosition }).outcome).toBe('other-error')
    expect(respond(incorrect, 200, { responsePosition: null, responseMs: null })).toMatchObject({
      outcome: 'omission',
      correct: false,
      eligibleForAccuracy: true,
      eligibleForLatency: false,
      latencyMs: null,
    })
    expect(respond(incorrect, TIMING.responseWindowMs + 1).outcome).toBe('omission')
    expect(respond(incorrect, TIMING.responseWindowMs).outcome).toBe('correct')
    expect(respond(incorrect, TIMING.anticipationMs - 1)).toMatchObject({
      outcome: 'anticipation',
      correct: null,
      eligibleForAccuracy: false,
      eligibleForLatency: false,
    })
    expect(respond(incorrect, TIMING.anticipationMs).outcome).toBe('correct')
    expect(respond(incorrect, 300, { technicalFlags: ['visibility', 'visibility'] })).toMatchObject({
      outcome: 'invalid',
      correct: null,
      eligibleForAccuracy: false,
      eligibleForLatency: false,
      technicalFlags: ['visibility'],
      latencyMs: 300,
    })
    expect(respond(incorrect, -1).technicalFlags).toContain('clock')
    expect(respond(incorrect, 300, { responsePosition: 4 }).technicalFlags).toContain('wrong-input')
    expect(recordTrial(incorrect, {
      responsePosition: null,
      onsetMs: null,
      responseMs: null,
      technicalFlags: ['visibility'],
    }).technicalFlags).toEqual(['visibility'])
  })

  it('calculates the difference of median log latencies only from eligible correct trials', () => {
    const congruent = trials.filter((trial) => trial.condition === 'congruent')
    const incongruent = trials.filter((trial) => trial.condition === 'incongruent')
    const complete = [
      ...congruent.slice(0, 16).map((trial, index) => respond(trial, index < 8 ? 400 : 900)),
      ...incongruent.slice(0, 16).map((trial) => respond(trial, 1200)),
      respond(congruent[16]!, 4000, { technicalFlags: ['frame-gap'] }),
      respond(congruent[17]!, 400, { responsePosition: null, responseMs: null }),
    ]

    const summary = summarizeSession(complete)
    expect(summary.primary.deltaLogRt).toBeCloseTo(Math.log(2))
    expect(summary.primary.percentChange).toBeCloseTo(100)
    expect(summary.primary.absoluteDifferenceMs).toBe(550)
    expect(summary.primary.congruentCorrect).toBe(16)
    expect(summary.primary.incongruentCorrect).toBe(16)
    expect(summary.byCondition.find((entry) => entry.condition === 'congruent')).toMatchObject({
      eligibleCount: 17,
      correctCount: 16,
      accuracy: 16 / 17,
      invalidCount: 1,
      omissionCount: 1,
    })
    expect(summarizeSession(complete.slice(1)).primary.deltaLogRt).toBeNull()
    expect(summarizeSession([]).primary.percentChange).toBeNull()
  })
})

describe('Stroop research colour check', () => {
  const colors = Object.keys(PALETTE) as ColorId[]

  // CIELAB lightness (D65) of an sRGB colour.
  function lightness(hex: string): number {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const channel = parseInt(hex.slice(start, start + 2), 16) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    const luminance = 0.2126729 * red! + 0.7151522 * green! + 0.072175 * blue!
    return luminance > 216 / 24389 ? 116 * Math.cbrt(luminance) - 16 : (24389 / 27) * luminance
  }

  it('keeps the palette at equal lightness, so hue is the only cue', () => {
    for (const { hex } of Object.values(PALETTE)) {
      expect(Math.abs(lightness(hex) - 57)).toBeLessThan(0.5)
    }
  })

  it('samples every colour equally, offers all colours and never repeats a sample in a row', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const items = createColorCheck(seed)
      expect(items).toHaveLength(colors.length * COLOR_CHECK_REPETITIONS)
      expect(Object.values(countBy(items, (item) => item.sample))).toEqual(
        Array(colors.length).fill(COLOR_CHECK_REPETITIONS),
      )
      for (const [index, item] of items.entries()) {
        expect([...item.options].sort()).toEqual([...colors].sort())
        expect(item.sample).not.toBe(items[index - 1]?.sample)
      }
    }
    expect(createColorCheck(77)).toEqual(createColorCheck(77))
    expect(createColorCheck(77, 2)).not.toEqual(createColorCheck(77))
  })

  it('passes only a complete check without errors and names each confused pair once', () => {
    const items = createColorCheck(31)
    const right = items.map(({ sample }) => ({ sample, chosen: sample }))
    expect(scoreColorCheck(right)).toEqual({ total: 10, correct: 10, passed: true, confusions: [] })
    expect(scoreColorCheck(right.slice(1)).passed).toBe(false)
    expect(scoreColorCheck([]).passed).toBe(false)

    const wrong = right.map((response) => {
      if (response.sample === 'blue') return { ...response, chosen: 'purple' as const }
      if (response.sample === 'purple') return { ...response, chosen: 'blue' as const }
      if (response.sample === 'red') return { ...response, chosen: 'green' as const }
      return response
    })
    expect(scoreColorCheck(wrong)).toEqual({
      total: 10,
      correct: 4,
      passed: false,
      confusions: ['blue~purple', 'green~red'],
    })
  })
})
