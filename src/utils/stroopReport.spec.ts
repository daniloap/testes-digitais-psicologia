import { describe, expect, it } from 'vitest'
import { createSessionPlan, recordTrial, type Trial } from './stroopResearch'
import {
  BOOTSTRAP_RESAMPLES,
  bootstrapInterval,
  buildSessionReport,
  formatInterval,
  formatSigned,
} from './stroopReport'
import { createReportPdf } from './stroopReportPdf'
import {
  appendResearchEvent,
  appendResearchTrial,
  completeResearchSession,
  createResearchSession,
  type ResearchDevice,
  type ResearchSession,
} from './stroopResearchData'

const device: ResearchDevice = {
  deviceCode: 'TAB-01',
  browser: 'Chrome',
  browserMajor: 140,
  viewportWidthCssPx: 1024,
  viewportHeightCssPx: 768,
  screenWidthCssPx: 1024,
  screenHeightCssPx: 768,
  devicePixelRatio: 2,
  orientation: 'landscape',
  maxTouchPoints: 5,
}

// Latency set by condition, with a small spread that depends only on the trial order.
function latencyOf(trial: Trial): number {
  const spread = ((trial.index * 37) % 11 - 5) * 6
  if (trial.kind === 'simple') return 400 + spread
  if (trial.kind === 'baseline') return (trial.rule === 'color' ? 600 : 900) + spread
  const base = trial.rule === 'color' ? 700 : 1000
  const condition = trial.condition === 'incongruent' ? 300 : trial.condition === 'neutral' ? 150 : 0
  const switching = trial.kind === 'switching' ? (trial.transition === 'switch' ? 400 : 200) : 0
  return base + condition + switching + spread
}

function isSwitchingSlip(trial: Trial): boolean {
  return trial.kind === 'switching' && trial.condition === 'incongruent' && trial.index % 4 === 0
}

function runSession(limit = Number.POSITIVE_INFINITY, equipment = device): ResearchSession {
  const plan = createSessionPlan('P-777', 3, 'initial')
  const session = createResearchSession({ plan, version: 'teste', device: equipment })
  let clock = 1000
  let recorded = 0
  for (const block of plan.blocks) {
    appendResearchEvent(session, { type: 'block-started', blockId: block.id, atMs: clock })
    for (const trial of block.trials) {
      if (recorded >= limit) break
      const responsePosition = isSwitchingSlip(trial) ? trial.distractorPosition : trial.targetPosition
      const record = recordTrial(trial, { responsePosition, onsetMs: clock, responseMs: clock + latencyOf(trial) })
      appendResearchTrial(session, record, { committedAtMs: clock + latencyOf(trial) + 5, frameDelayMs: 16, pointerType: 'touch' })
      clock += latencyOf(trial) + 500
      recorded += 1
    }
    appendResearchEvent(session, { type: 'block-ended', blockId: block.id, atMs: clock })
    if (recorded >= limit) break
  }
  completeResearchSession(session, recorded >= limit ? 'interrupted' : 'completed')
  return session
}

function median(values: number[]): number {
  const sorted = [...values].sort((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

describe('individual report', () => {
  const session = runSession()
  const report = buildSessionReport(session)
  const latencies = (match: (trial: ResearchSession['recordedTrials'][number]) => boolean) =>
    session.recordedTrials.filter((trial) => match(trial) && trial.outcome === 'correct').map((trial) => trial.latencyMs!)

  it('summarizes each condition from the recorded trials', () => {
    const cell = (key: string) => report.cells.find((entry) => entry.key === key)!
    expect(report.cells.map((entry) => entry.key)).toEqual([
      'simple', 'baseline-color', 'baseline-figure',
      'training-color', 'color-congruent', 'color-neutral', 'color-incongruent',
      'training-figure', 'figure-congruent', 'figure-neutral', 'figure-incongruent',
      'training-switching', 'switching-repeat', 'switching-switch',
    ])
    expect(cell('figure-incongruent')).toMatchObject({ eligible: 24, correct: 24, distractorErrors: 0 })
    expect(cell('figure-neutral').eligible).toBe(12)
    expect(cell('figure-incongruent').medianMs).toBe(
      median(latencies((trial) => trial.kind === 'scored' && trial.rule === 'figure' && trial.condition === 'incongruent')),
    )
    expect(cell('simple').medianMs).toBe(median(latencies((trial) => trial.kind === 'simple')))
    expect(cell('switching-repeat').recorded + cell('switching-switch').recorded).toBe(47)
    expect(report.quality).toMatchObject({ recorded: 236, omissions: 0, excluded: 0, pauses: 0 })
  })

  it('reports each contrast as a percent change with a bootstrap interval', () => {
    expect(report.contrasts.map((contrast) => contrast.id)).toEqual([
      'choice-color', 'dominance',
      'interference-color', 'facilitation-color', 'congruency-color',
      'interference-figure', 'facilitation-figure', 'congruency-figure',
      'switch-cost', 'mixing-cost',
    ])
    const interference = report.contrasts.find((contrast) => contrast.id === 'interference-figure')!
    const incongruent = latencies((trial) => trial.kind === 'scored' && trial.rule === 'figure' && trial.condition === 'incongruent')
    const neutral = latencies((trial) => trial.kind === 'scored' && trial.rule === 'figure' && trial.condition === 'neutral')
    const expected = 100 * Math.expm1(median(incongruent.map(Math.log)) - median(neutral.map(Math.log)))
    expect(interference.percent).toBeCloseTo(expected, 9)
    expect(interference.differenceMs).toBe(median(incongruent) - median(neutral))
    expect(interference.lowPercent!).toBeLessThanOrEqual(interference.percent!)
    expect(interference.highPercent!).toBeGreaterThanOrEqual(interference.percent!)
    expect(interference.reading).toBe('above')
    for (const contrast of report.contrasts) {
      expect(contrast.reading, contrast.id).not.toBe('insufficient')
      expect(contrast.lowPercent!, contrast.id).toBeLessThanOrEqual(contrast.highPercent!)
    }
    // The same session always gives the same interval.
    expect(buildSessionReport(session).contrasts).toEqual(report.contrasts)
  })

  it('gives a zero-width interval when there is no variation to resample', () => {
    const later = Array<number>(20).fill(Math.log(1000))
    const earlier = Array<number>(20).fill(Math.log(500))
    const [low, high] = bootstrapInterval(later, earlier, 7)
    expect(low).toBeCloseTo(Math.log(2), 12)
    expect(high).toBeCloseTo(Math.log(2), 12)
    expect(BOOTSTRAP_RESAMPLES).toBeGreaterThanOrEqual(2000)
  })

  it('counts answers given by the rule that was not in force', () => {
    const slips = session.recordedTrials.filter((trial) => trial.outcome === 'distractor-error')
    expect(slips.length).toBeGreaterThan(0)
    const total = report.errors.find((row) => row.key === 'switching')!
    expect(total.distractorErrors).toBe(slips.length)
    expect(total.rate).toBeCloseTo((100 * slips.length) / total.incongruent, 9)
    expect(report.errors.find((row) => row.key === 'figure')).toMatchObject({ incongruent: 24, distractorErrors: 0 })
    expect(report.quality.distractorErrors).toBe(slips.length)
  })

  it('writes the reading in plain text and draws every charted trial', () => {
    const text = [...report.narrative, ...report.warnings, report.caution, ...report.guide.map((item) => item.value)].join(' ')
    expect(text).not.toMatch(/[‒-―−]/)
    expect(report.narrative.length).toBeGreaterThanOrEqual(5)
    expect(report.narrative.join(' ')).toContain('Interferência (incongruente frente a neutra)')
    const charted = ['simple', 'baseline-color', 'baseline-figure', 'color-congruent', 'color-neutral', 'color-incongruent', 'figure-congruent', 'figure-neutral', 'figure-incongruent', 'switching-repeat', 'switching-switch']
    const correct = report.cells.filter((cell) => charted.includes(cell.key)).reduce((sum, cell) => sum + cell.latencies.length, 0)
    // One circle for each correct trial, plus the legend key.
    expect(report.distribution!.shapes.filter((shape) => shape.kind === 'circle')).toHaveLength(correct + 1)
    expect(report.sequence!.shapes.filter((shape) => shape.kind === 'circle')).toHaveLength(report.quality.correct + 1)
    expect(report.sequence!.shapes.filter((shape) => shape.kind === 'cross' && shape.title)).toHaveLength(report.quality.distractorErrors)
    // The slips placed in the switching block lower the accuracy of one of its conditions.
    expect(report.warnings.every((warning) => warning.includes('% de acertos'))).toBe(true)
  })

  it('formats signed values without a signed zero', () => {
    expect(formatSigned(14.84, '%')).toBe('+14,8%')
    expect(formatSigned(-4.6)).toBe('-4,6')
    expect(formatSigned(-0.04)).toBe('0,0')
    expect(formatSigned(null)).toBe('')
    const contrast = report.contrasts[0]!
    expect(formatInterval(contrast)).toBe(`${formatSigned(contrast.lowPercent)} a ${formatSigned(contrast.highPercent)}`)
  })

  it('flags what limits the reading of a session', () => {
    const phone = buildSessionReport(runSession(60, { ...device, viewportWidthCssPx: 402, viewportHeightCssPx: 660, orientation: 'portrait' }))
    expect(phone.warnings.some((warning) => warning.startsWith('Tela pequena (402 x 660 px)'))).toBe(true)
    expect(phone.warnings.some((warning) => warning.startsWith('Sessão interrompida'))).toBe(true)
    // 60 trials: baselines and part of the first rule, with too few correct trials for its indices.
    expect(phone.contrasts.map((contrast) => contrast.id)).toContain('dominance')
    expect(phone.contrasts.filter((contrast) => contrast.reading === 'insufficient').length).toBeGreaterThan(0)
    expect(phone.contrasts.find((contrast) => contrast.id === 'switch-cost')).toBeUndefined()
    expect(phone.narrative.length).toBeGreaterThan(0)

    const empty = buildSessionReport(runSession(0))
    expect(empty.narrative).toEqual(['A sessão não tem tentativas registradas.'])
    expect(empty.distribution).toBeNull()
    expect(empty.sequence).toBeNull()
  })

  it('builds a PDF with more than one page', async () => {
    const pdf = await createReportPdf(report, new Date('2026-12-06T12:00:00Z'))
    expect(pdf.type).toBe('application/pdf')
    expect(pdf.size).toBeGreaterThan(20_000)
  })
})
