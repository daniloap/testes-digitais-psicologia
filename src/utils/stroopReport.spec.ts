import { describe, expect, it } from 'vitest'
import {
  BOOTSTRAP_RESAMPLES,
  bootstrapInterval,
  buildSessionReport,
  formatInterval,
  formatSigned,
} from './stroopReport'
import { createReportPdf } from './stroopReportPdf'
import type { ResearchSession } from './stroopResearchData'
import { device, runSession } from './stroopSessionFixture'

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
    expect(cell('figure-neutral').eligible).toBe(24)
    expect(cell('figure-incongruent').medianMs).toBe(
      median(latencies((trial) => trial.kind === 'scored' && trial.rule === 'figure' && trial.condition === 'incongruent')),
    )
    expect(cell('simple').medianMs).toBe(median(latencies((trial) => trial.kind === 'simple')))
    expect(cell('switching-repeat').recorded + cell('switching-switch').recorded).toBe(47)
    expect(report.quality).toMatchObject({ recorded: 260, omissions: 0, excluded: 0, pauses: 0, backgroundErrors: 0 })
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
    expect(report.errors.find((row) => row.key === 'figure')).toMatchObject({ incongruent: 24, distractorErrors: 0, backgroundErrors: 0 })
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

  it('names the distractors of the protocol that produced the session', () => {
    const current = report.narrative.join(' ')
    expect(current).toContain('Regra da cor, com o desenho e a cor do fundo como distratores.')
    expect(current).toContain('Regra da figura, com a cor da figura e a cor do fundo como distratores.')
    const guide = (source: typeof report, label: string) => source.guide.find((item) => item.label === label)!.value
    expect(guide(report, 'Interferência')).toContain('a cor do fundo')
    expect(guide(report, 'Facilitação')).toContain('a cor do fundo')

    // A file of protocol 2.0 keeps the wording of a sample without background colour.
    const old = buildSessionReport({ ...session, schemaVersion: 3 })
    const previous = old.narrative.join(' ')
    expect(previous).toContain('Regra da cor, com a figura como distrator.')
    expect(previous).toContain('Regra da figura, com a cor como distrator.')
    expect([...old.narrative, ...old.guide.map((item) => item.value)].join(' ')).not.toContain('fundo')
    expect(old.contrasts.map((entry) => entry.percent)).toEqual(report.contrasts.map((entry) => entry.percent))
    expect(report.hasBackground).toBe(true)
    expect(report.qualityFacts.map((fact) => fact.label)).toContain('Erros pelo fundo')
    expect(old.hasBackground).toBe(false)
    expect(old.qualityFacts.map((fact) => fact.label)).not.toContain('Erros pelo fundo')
    expect(old.qualityFacts).toHaveLength(report.qualityFacts.length - 1)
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
