import { buildSessionReport } from './stroopReport'
import { csvLine, researchRows, type CsvCell, type ResearchSession } from './stroopResearchData'

// Tables for the analysis of several participants: one row for each session, with the
// indices of the report, and the long table with one row for each trial or event.

const CELLS = [
  'simple', 'baseline-color', 'baseline-figure',
  'color-congruent', 'color-neutral', 'color-incongruent',
  'figure-congruent', 'figure-neutral', 'figure-incongruent',
  'switching-repeat', 'switching-switch',
]
const CONTRASTS = [
  'choice-color', 'dominance',
  'interference-color', 'facilitation-color', 'congruency-color',
  'interference-figure', 'facilitation-figure', 'congruency-figure',
  'switch-cost', 'mixing-cost',
]
const ERRORS = ['color', 'figure', 'switching-repeat', 'switching-switch', 'switching']

function rounded(value: number | null | undefined, digits: number): number | null {
  if (value == null || !Number.isFinite(value)) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const column = (name: string) => name.replace(/-/g, '_')

// The same columns for every session, so the rows of different sessions stack.
export function sessionSummary(session: ResearchSession): Array<[string, CsvCell]> {
  const report = buildSessionReport(session)
  const { quality } = report
  const device = session.device
  const check = session.colorCheck
  const row: Array<[string, CsvCell]> = [
    ['schema_version', session.schemaVersion],
    ['version', session.version],
    ['mode', session.mode],
    ['session_id', session.sessionId],
    ['participant_code', session.participantCode],
    ['allocation_number', session.allocationNumber],
    ['session_kind', session.sessionKind],
    ['status', session.status],
    ['list', session.list],
    ['rule_order', session.ruleOrder.join('|')],
    ['figure_set', session.figureSet],
    ['color_by_position', session.colorByPosition.join('|')],
    ['figure_by_position', session.figureByPosition.join('|')],
    ['started_at_utc', session.startedAtUtc],
    ['ended_at_utc', session.endedAtUtc],
    ['duration_s', rounded(quality.durationSeconds, 1)],
    ['device_code', device?.deviceCode],
    ['browser', device?.browser],
    ['viewport_width_css_px', device?.viewportWidthCssPx],
    ['viewport_height_css_px', device?.viewportHeightCssPx],
    ['orientation', device?.orientation],
    ['color_check_passed', check?.passed],
    ['color_check_correct', check?.correct],
    ['color_check_total', check?.total],
    ['color_check_overridden', check?.overridden],
    ['trials_recorded', quality.recorded],
    ['trials_valid', quality.eligible],
    ['correct', quality.correct],
    ['accuracy_pct', rounded(quality.accuracy === null ? null : 100 * quality.accuracy, 2)],
    ['other_dimension_errors', quality.distractorErrors],
    ['background_errors', quality.backgroundErrors],
    ['other_errors', quality.otherErrors],
    ['omissions', quality.omissions],
    ['excluded', quality.excluded],
    ['flagged_trials', quality.flagged],
    ['pauses', quality.pauses],
    ['training_repeats', quality.trainingRepeats],
    ['touches_outside', quality.touchesOutside],
    ['frame_delay_median_ms', rounded(quality.medianFrameDelayMs, 1)],
  ]
  for (const key of CELLS) {
    const cell = report.cells.find((entry) => entry.key === key)
    row.push(
      [`${column(key)}_valid`, cell?.eligible ?? null],
      [`${column(key)}_correct`, cell?.correct ?? null],
      [`${column(key)}_median_ms`, rounded(cell?.medianMs, 1)],
    )
  }
  for (const id of CONTRASTS) {
    const contrast = report.contrasts.find((entry) => entry.id === id)
    row.push(
      [`${column(id)}_pct`, rounded(contrast?.percent, 2)],
      [`${column(id)}_ci_low_pct`, rounded(contrast?.lowPercent, 2)],
      [`${column(id)}_ci_high_pct`, rounded(contrast?.highPercent, 2)],
    )
  }
  for (const key of ERRORS) {
    const errors = report.errors.find((entry) => entry.key === key)
    row.push(
      [`errors_${column(key)}_incongruent_valid`, errors?.incongruent ?? null],
      [`errors_${column(key)}_other_dimension`, errors?.distractorErrors ?? null],
      [`errors_${column(key)}_background`, errors?.backgroundErrors ?? null],
    )
  }
  return row
}

function table(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  return '﻿' + [header.join(','), ...rows.map(csvLine)].join('\r\n') + '\r\n'
}

export function summaryCsv(sessions: readonly ResearchSession[]): string {
  const rows = sessions.map(sessionSummary)
  return table(rows[0]?.map(([name]) => name) ?? [], rows.map((row) => row.map(([, value]) => value)))
}

// Sessions recorded with another set of columns are left out and counted by the caller.
export function trialsCsv(sessions: readonly ResearchSession[]): string {
  const tables = sessions.map(researchRows)
  const header = tables[0]?.header ?? []
  const same = tables.filter((entry) => entry.header.join(',') === header.join(','))
  return table(header, same.flatMap((entry) => entry.rows))
}

export interface UploadPayload {
  key: string
  schema: number
  sessionId: string
  summaryHeader: string[]
  summary: CsvCell[]
  trialsHeader: string[]
  trials: CsvCell[][]
}

// One session as the spreadsheet script expects it. Missing values travel as empty text.
export function uploadPayload(session: ResearchSession, key: string): UploadPayload {
  const summary = sessionSummary(session)
  const { header, rows } = researchRows(session)
  const filled = (value: CsvCell) => value ?? ''
  return {
    key,
    schema: session.schemaVersion,
    sessionId: session.sessionId,
    summaryHeader: summary.map(([name]) => name),
    summary: summary.map(([, value]) => filled(value)),
    trialsHeader: header,
    trials: rows.map((row) => row.map(filled)),
  }
}
