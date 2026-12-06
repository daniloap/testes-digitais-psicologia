import type {
  ColorCheckResponse, ColorCheckResult, ColorId, KeyFigure, Rule, SessionPlan, TrialRecord,
} from './stroopResearch'

export const RESEARCH_SCHEMA_VERSION = 4
// Files of protocol 2.0 (schema 3) can still be opened: they have no background colour.
const READABLE_SCHEMAS = [3, RESEARCH_SCHEMA_VERSION]

export type ResearchMode = 'research' | 'demo'

export type ResearchSessionStatus = 'in-progress' | 'completed' | 'interrupted' | 'training-failed'

export interface ResearchDevice {
  deviceCode: string | null
  browser: string | null
  browserMajor: number | null
  viewportWidthCssPx: number
  viewportHeightCssPx: number
  screenWidthCssPx: number
  screenHeightCssPx: number
  devicePixelRatio: number
  orientation: 'landscape' | 'portrait'
  maxTouchPoints: number
}

export interface ResearchTrialTiming {
  committedAtMs?: number
  frameDelayMs?: number | null
  pointerType?: string | null
}

export interface ResearchRecordedTrial extends TrialRecord {
  sequence: number
  committedAtMs: number
  frameDelayMs: number | null
  pointerType: string | null
}

export interface ResearchEventInput {
  type: string
  atMs?: number
  trialId?: string
  blockId?: string
  reason?: string
  count?: number
}

export interface ResearchEvent {
  sequence: number
  type: string
  atMs: number
  trialId: string | null
  blockId: string | null
  reason: string | null
  count: number | null
}

export interface ResearchColorCheck {
  attempts: number
  total: number
  correct: number
  passed: boolean
  overridden: boolean
  confusions: string[]
}

export interface ResearchSession {
  schemaVersion: number
  mode: ResearchMode
  sessionId: string
  participantCode: string
  allocationNumber: number
  sessionKind: SessionPlan['sessionKind']
  list: SessionPlan['list']
  seed: number
  colorByPosition: ColorId[]
  figureByPosition: KeyFigure[]
  figureSet: number | null
  ruleOrder: Rule[]
  version: string
  device: ResearchDevice | null
  colorCheck: ResearchColorCheck | null
  status: ResearchSessionStatus
  startedAtUtc: string
  endedAtUtc: string | null
  timeOriginUtcMs: number
  recordedTrials: ResearchRecordedTrial[]
  events: ResearchEvent[]
}

export interface CreateResearchSessionInput {
  plan: Pick<
    SessionPlan,
    'participantCode' | 'allocationNumber' | 'sessionKind' | 'list' | 'seed' |
    'colorByPosition' | 'figureByPosition' | 'figureSet' | 'ruleOrder'
  >
  version: string
  mode?: ResearchMode
  device?: ResearchDevice
}

const codePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/

export function validateParticipantCode(code: string): boolean {
  return codePattern.test(code.trim())
}

const browserPatterns: Array<[string, RegExp]> = [
  ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Samsung Internet', /SamsungBrowser\/(\d+)/],
  ['Chrome', /(?:CriOS|Chrome)\/(\d+)/],
  ['Firefox', /(?:FxiOS|Firefox)\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
]

export function captureResearchDevice(deviceCode?: string): ResearchDevice {
  const equipmentCode = deviceCode?.trim() || null
  if (equipmentCode && !validateParticipantCode(equipmentCode)) {
    throw new Error('Código de equipamento inválido.')
  }
  let browser: string | null = null
  let browserMajor: number | null = null
  for (const [family, pattern] of browserPatterns) {
    const version = navigator.userAgent.match(pattern)?.[1]
    if (version) {
      browser = family
      browserMajor = Number(version)
      break
    }
  }
  return {
    deviceCode: equipmentCode,
    browser,
    browserMajor,
    viewportWidthCssPx: window.innerWidth,
    viewportHeightCssPx: window.innerHeight,
    screenWidthCssPx: window.screen.width,
    screenHeightCssPx: window.screen.height,
    devicePixelRatio: window.devicePixelRatio,
    orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
    maxTouchPoints: navigator.maxTouchPoints || 0,
  }
}

function newSessionId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export function createResearchSession(input: CreateResearchSessionInput): ResearchSession {
  const { plan, version, device } = input
  if (!validateParticipantCode(plan.participantCode)) {
    throw new Error('Código de participante inválido.')
  }
  const session: ResearchSession = {
    schemaVersion: RESEARCH_SCHEMA_VERSION,
    mode: input.mode ?? 'research',
    sessionId: newSessionId(),
    participantCode: plan.participantCode.trim(),
    allocationNumber: plan.allocationNumber,
    sessionKind: plan.sessionKind,
    list: plan.list,
    seed: plan.seed,
    colorByPosition: [...plan.colorByPosition],
    figureByPosition: [...plan.figureByPosition],
    figureSet: plan.figureSet,
    ruleOrder: [...plan.ruleOrder],
    version,
    device: device ? { ...device } : null,
    colorCheck: null,
    status: 'in-progress',
    startedAtUtc: new Date().toISOString(),
    endedAtUtc: null,
    timeOriginUtcMs: performance.timeOrigin,
    recordedTrials: [],
    events: [],
  }
  appendResearchEvent(session, { type: 'session-started' })
  return session
}

function nextSequence(session: ResearchSession): number {
  return session.events.length + session.recordedTrials.length + 1
}

export function appendResearchTrial(
  session: ResearchSession,
  result: TrialRecord,
  timing: ResearchTrialTiming = {},
): void {
  if (session.status !== 'in-progress' || session.recordedTrials.some(({ id }) => id === result.id)) {
    return
  }
  session.recordedTrials.push({
    ...result,
    technicalFlags: [...result.technicalFlags],
    sequence: nextSequence(session),
    committedAtMs: timing.committedAtMs ?? performance.now(),
    frameDelayMs: timing.frameDelayMs ?? null,
    pointerType: timing.pointerType ?? null,
  })
}

export function appendResearchEvent(session: ResearchSession, input: ResearchEventInput): void {
  if (session.status !== 'in-progress') return
  session.events.push({
    sequence: nextSequence(session),
    type: input.type,
    atMs: input.atMs ?? performance.now(),
    trialId: input.trialId ?? null,
    blockId: input.blockId ?? null,
    reason: input.reason ?? null,
    count: input.count ?? null,
  })
}

// Stores one attempt of the colour check: every choice as an event, the attempt total as
// a closing event, and the latest attempt as session metadata for exclusion criteria.
export function recordColorCheck(
  session: ResearchSession,
  responses: readonly ColorCheckResponse[],
  result: ColorCheckResult,
): void {
  if (session.status !== 'in-progress') return
  for (const { sample, chosen, atMs } of responses) {
    appendResearchEvent(session, {
      type: 'color-check-response',
      atMs,
      reason: `${sample}>${chosen}`,
      count: sample === chosen ? 1 : 0,
    })
  }
  appendResearchEvent(session, {
    type: 'color-check-completed',
    reason: result.passed ? 'passed' : 'failed',
    count: result.correct,
  })
  session.colorCheck = {
    attempts: (session.colorCheck?.attempts ?? 0) + 1,
    total: result.total,
    correct: result.correct,
    passed: result.passed,
    overridden: false,
    confusions: [...result.confusions],
  }
}

// The examiner chose to go on after a failed colour check.
export function overrideColorCheck(session: ResearchSession): void {
  if (session.status !== 'in-progress' || !session.colorCheck || session.colorCheck.passed) return
  session.colorCheck.overridden = true
  appendResearchEvent(session, { type: 'color-check-overridden' })
}

// A session restored from the local backup after the page was closed. Its clock is gone,
// so the closing event reuses the last recorded time instead of reading a new clock.
export function closeUnloadedSession(session: ResearchSession, endedAtUtc: string): ResearchSession {
  if (session.status !== 'in-progress') return session
  const lastAtMs = Math.max(
    0,
    ...session.events.map((event) => event.atMs),
    ...session.recordedTrials.map((trial) => trial.committedAtMs),
  )
  return {
    ...session,
    status: 'interrupted',
    endedAtUtc,
    events: [...session.events, {
      sequence: nextSequence(session),
      type: 'session-ended',
      atMs: lastAtMs,
      trialId: null,
      blockId: null,
      reason: 'page-unloaded',
      count: null,
    }],
  }
}

export function completeResearchSession(
  session: ResearchSession,
  status: Exclude<ResearchSessionStatus, 'in-progress'> = 'completed',
): void {
  if (session.status !== 'in-progress') return
  appendResearchEvent(session, { type: 'session-ended', reason: status })
  session.status = status
  session.endedAtUtc = new Date().toISOString()
}

export function researchJson(session: ResearchSession): string {
  return JSON.stringify(session, null, 2)
}

export type CsvCell = string | number | boolean | null | undefined

function csvCell(value: CsvCell): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return String(value)
  if (!value) return ''
  const safe = /^[\s\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value
  return '"' + safe.replace(/"/g, '""') + '"'
}

function sessionFields(session: ResearchSession) {
  return {
    schema_version: session.schemaVersion,
    version: session.version,
    mode: session.mode,
    session_id: session.sessionId,
    participant_code: session.participantCode,
    allocation_number: session.allocationNumber,
    session_kind: session.sessionKind,
    status: session.status,
    list: session.list,
    seed: session.seed,
    // Optional chaining keeps the export working for a backup written by an older version.
    rule_order: session.ruleOrder?.join('|'),
    color_by_position: session.colorByPosition?.join('|'),
    figure_by_position: session.figureByPosition?.join('|'),
    figure_set: session.figureSet,
    started_at_utc: session.startedAtUtc,
    ended_at_utc: session.endedAtUtc,
    time_origin_utc_ms: session.timeOriginUtcMs,
    device_code: session.device?.deviceCode,
    browser: session.device?.browser,
    browser_major: session.device?.browserMajor,
    viewport_width_css_px: session.device?.viewportWidthCssPx,
    viewport_height_css_px: session.device?.viewportHeightCssPx,
    screen_width_css_px: session.device?.screenWidthCssPx,
    screen_height_css_px: session.device?.screenHeightCssPx,
    device_pixel_ratio: session.device?.devicePixelRatio,
    orientation: session.device?.orientation,
    max_touch_points: session.device?.maxTouchPoints,
    color_check_passed: session.colorCheck?.passed,
    color_check_correct: session.colorCheck?.correct,
    color_check_total: session.colorCheck?.total,
    color_check_attempts: session.colorCheck?.attempts,
    color_check_overridden: session.colorCheck?.overridden,
    color_check_confusions: session.colorCheck?.confusions?.join('|'),
  }
}

const recordFields = [
  'row_type', 'sequence', 'trial_id', 'block_id', 'trial_index', 'trial_kind', 'rule',
  'condition', 'transition', 'sample_color', 'sample_figure', 'sample_background', 'target_position',
  'distractor_position', 'background_position', 'response_position', 'correct', 'outcome', 'omission',
  'eligible_for_accuracy', 'eligible_for_latency', 'technical_flags',
  'onset_ms', 'response_ms', 'latency_ms', 'frame_delay_ms', 'committed_at_ms', 'pointer_type',
  'event_type', 'event_at_ms', 'event_reason', 'event_count',
] as const

type RecordField = typeof recordFields[number]
type CsvRecord = Partial<Record<RecordField, CsvCell>> & { sequence: number }

function csvTrial(record: ResearchRecordedTrial): CsvRecord {
  return {
    row_type: 'trial',
    sequence: record.sequence,
    trial_id: record.id,
    block_id: record.blockId,
    trial_index: record.index,
    trial_kind: record.kind,
    rule: record.rule,
    condition: record.condition,
    transition: record.transition,
    sample_color: record.sampleColor,
    sample_figure: record.sampleFigure,
    sample_background: record.sampleBackground,
    target_position: record.targetPosition,
    distractor_position: record.distractorPosition,
    background_position: record.backgroundPosition,
    response_position: record.responsePosition,
    correct: record.correct,
    outcome: record.outcome,
    omission: record.outcome === 'omission',
    eligible_for_accuracy: record.eligibleForAccuracy,
    eligible_for_latency: record.eligibleForLatency,
    technical_flags: record.technicalFlags?.join('|'),
    onset_ms: record.onsetMs,
    response_ms: record.responseMs,
    latency_ms: record.latencyMs,
    frame_delay_ms: record.frameDelayMs,
    committed_at_ms: record.committedAtMs,
    pointer_type: record.pointerType,
  }
}

function csvEvent(event: ResearchEvent): CsvRecord {
  return {
    row_type: 'event',
    sequence: event.sequence,
    trial_id: event.trialId,
    block_id: event.blockId,
    event_type: event.type,
    event_at_ms: event.atMs,
    event_reason: event.reason,
    event_count: event.count,
  }
}

export function csvLine(values: readonly CsvCell[]): string {
  return values.map(csvCell).join(',')
}

// Header and rows of the long table: the session columns repeated on every row, then
// one row for each trial or event, in the order of the session.
export function researchRows(session: ResearchSession): { header: string[]; rows: CsvCell[][] } {
  const fields = sessionFields(session)
  const metadata = Object.values(fields)
  const records = [...session.recordedTrials.map(csvTrial), ...session.events.map(csvEvent)]
    .sort((left, right) => left.sequence - right.sequence)
  return {
    header: [...Object.keys(fields), ...recordFields],
    rows: records.map((record) => [...metadata, ...recordFields.map((field) => record[field])]),
  }
}

export function researchCsv(session: ResearchSession): string {
  const { header, rows } = researchRows(session)
  return '\uFEFF' + [header.join(','), ...rows.map(csvLine)].join('\r\n') + '\r\n'
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function downloadResearchSession(session: ResearchSession, format: 'csv' | 'json'): void {
  const body = format === 'csv' ? researchCsv(session) : researchJson(session)
  const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
  downloadBlob(
    new Blob([body], { type: mime }),
    `stroop-${session.mode}-${session.participantCode}-${session.sessionKind}-${session.sessionId}.${format}`,
  )
}

const NOT_A_SESSION = 'O arquivo não contém uma sessão exportada por esta tarefa.'

function checkSchema(version: unknown): number {
  if (typeof version !== 'number' || !READABLE_SCHEMAS.includes(version)) {
    throw new Error(
      `O arquivo usa outra versão dos registros (esquema ${String(version ?? 'desconhecido')}). Esta página lê os esquemas ${READABLE_SCHEMAS.join(' e ')}.`,
    )
  }
  return version
}

// Protocol 2.0 had a white background in every sample.
function whiteBackground(trial: ResearchRecordedTrial): ResearchRecordedTrial {
  return {
    ...trial,
    sampleBackground: trial.sampleBackground ?? (trial.kind === 'simple' ? null : 'white'),
    backgroundPosition: trial.backgroundPosition ?? null,
  }
}

export function parseResearchJson(text: string): ResearchSession {
  let data: Partial<ResearchSession> | null
  try {
    data = JSON.parse(text) as Partial<ResearchSession> | null
  } catch {
    throw new Error(NOT_A_SESSION)
  }
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.sessionId !== 'string' ||
    typeof data.participantCode !== 'string' ||
    !Array.isArray(data.recordedTrials) ||
    !Array.isArray(data.events)
  ) {
    throw new Error(NOT_A_SESSION)
  }
  if (checkSchema(data.schemaVersion) === RESEARCH_SCHEMA_VERSION) return data as ResearchSession
  return {
    ...(data as ResearchSession),
    figureSet: data.figureSet ?? null,
    recordedTrials: data.recordedTrials.map(whiteBackground),
  }
}

function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell)
    cell = ''
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[index + 1] === '"') {
        cell += '"'
        index++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++
      endRow()
    } else cell += char
  }
  if (cell !== '' || row.length > 0) endRow()
  return rows
}

// Reads back the CSV written by researchCsv: session columns repeated on every row,
// then one row for each trial or event.
export function parseResearchCsv(text: string): ResearchSession {
  const rows = csvRows(text.replace(/^﻿/, ''))
  const header = rows[0]
  const first = rows[1]
  if (!header || !first) throw new Error(NOT_A_SESSION)
  const columns = new Map(header.map((name, index) => [name, index]))
  for (const name of ['schema_version', 'session_id', 'participant_code', 'row_type', 'sequence']) {
    if (!columns.has(name)) throw new Error(NOT_A_SESSION)
  }
  const read = (row: string[], name: string): string => {
    const position = columns.get(name)
    const raw = position === undefined ? '' : (row[position] ?? '')
    // Removes the apostrophe that the export puts before text a spreadsheet could run.
    return raw.startsWith("'") && /^[\s﻿]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(raw.slice(1)) ? raw.slice(1) : raw
  }
  const textOf = <T extends string = string>(row: string[], name: string): T | null =>
    read(row, name) === '' ? null : (read(row, name) as T)
  const numberOf = (row: string[], name: string): number | null => {
    const raw = read(row, name)
    const value = Number(raw)
    return raw === '' || !Number.isFinite(value) ? null : value
  }
  const booleanOf = (row: string[], name: string): boolean | null => {
    const raw = read(row, name)
    return raw === 'true' ? true : raw === 'false' ? false : null
  }
  const listOf = <T extends string = string>(row: string[], name: string): T[] =>
    read(row, name) === '' ? [] : (read(row, name).split('|') as T[])

  const schemaVersion = checkSchema(numberOf(first, 'schema_version'))
  const session: ResearchSession = {
    schemaVersion,
    mode: textOf<ResearchMode>(first, 'mode') ?? 'research',
    sessionId: read(first, 'session_id'),
    participantCode: read(first, 'participant_code'),
    allocationNumber: numberOf(first, 'allocation_number') ?? 0,
    sessionKind: textOf<ResearchSession['sessionKind']>(first, 'session_kind') ?? 'initial',
    list: textOf<ResearchSession['list']>(first, 'list') ?? 'A',
    seed: numberOf(first, 'seed') ?? 0,
    colorByPosition: listOf<ColorId>(first, 'color_by_position'),
    figureByPosition: listOf<KeyFigure>(first, 'figure_by_position'),
    figureSet: numberOf(first, 'figure_set'),
    ruleOrder: listOf<Rule>(first, 'rule_order'),
    version: read(first, 'version'),
    device: numberOf(first, 'viewport_width_css_px') === null
      ? null
      : {
          deviceCode: textOf(first, 'device_code'),
          browser: textOf(first, 'browser'),
          browserMajor: numberOf(first, 'browser_major'),
          viewportWidthCssPx: numberOf(first, 'viewport_width_css_px') ?? 0,
          viewportHeightCssPx: numberOf(first, 'viewport_height_css_px') ?? 0,
          screenWidthCssPx: numberOf(first, 'screen_width_css_px') ?? 0,
          screenHeightCssPx: numberOf(first, 'screen_height_css_px') ?? 0,
          devicePixelRatio: numberOf(first, 'device_pixel_ratio') ?? 1,
          orientation: textOf<ResearchDevice['orientation']>(first, 'orientation') ?? 'landscape',
          maxTouchPoints: numberOf(first, 'max_touch_points') ?? 0,
        },
    colorCheck: numberOf(first, 'color_check_total') === null
      ? null
      : {
          attempts: numberOf(first, 'color_check_attempts') ?? 1,
          total: numberOf(first, 'color_check_total') ?? 0,
          correct: numberOf(first, 'color_check_correct') ?? 0,
          passed: booleanOf(first, 'color_check_passed') ?? false,
          overridden: booleanOf(first, 'color_check_overridden') ?? false,
          confusions: listOf(first, 'color_check_confusions'),
        },
    status: textOf<ResearchSessionStatus>(first, 'status') ?? 'interrupted',
    startedAtUtc: read(first, 'started_at_utc'),
    endedAtUtc: textOf(first, 'ended_at_utc'),
    timeOriginUtcMs: numberOf(first, 'time_origin_utc_ms') ?? 0,
    recordedTrials: [],
    events: [],
  }
  for (const row of rows.slice(1)) {
    const sequence = numberOf(row, 'sequence') ?? 0
    if (read(row, 'row_type') === 'trial') {
      session.recordedTrials.push({
        id: read(row, 'trial_id'),
        blockId: read(row, 'block_id'),
        index: numberOf(row, 'trial_index') ?? 0,
        kind: textOf<ResearchRecordedTrial['kind']>(row, 'trial_kind') ?? 'scored',
        rule: textOf<Rule>(row, 'rule'),
        condition: textOf<ResearchRecordedTrial['condition']>(row, 'condition') ?? 'simple',
        transition: textOf<NonNullable<ResearchRecordedTrial['transition']>>(row, 'transition'),
        sampleColor: textOf<NonNullable<ResearchRecordedTrial['sampleColor']>>(row, 'sample_color'),
        sampleFigure: textOf<NonNullable<ResearchRecordedTrial['sampleFigure']>>(row, 'sample_figure'),
        sampleBackground: textOf<NonNullable<ResearchRecordedTrial['sampleBackground']>>(row, 'sample_background'),
        targetPosition: numberOf(row, 'target_position') ?? 0,
        distractorPosition: numberOf(row, 'distractor_position'),
        backgroundPosition: numberOf(row, 'background_position'),
        responsePosition: numberOf(row, 'response_position'),
        onsetMs: numberOf(row, 'onset_ms'),
        responseMs: numberOf(row, 'response_ms'),
        latencyMs: numberOf(row, 'latency_ms'),
        outcome: textOf<ResearchRecordedTrial['outcome']>(row, 'outcome') ?? 'invalid',
        correct: booleanOf(row, 'correct'),
        eligibleForAccuracy: booleanOf(row, 'eligible_for_accuracy') ?? false,
        eligibleForLatency: booleanOf(row, 'eligible_for_latency') ?? false,
        technicalFlags: listOf<ResearchRecordedTrial['technicalFlags'][number]>(row, 'technical_flags'),
        sequence,
        committedAtMs: numberOf(row, 'committed_at_ms') ?? 0,
        frameDelayMs: numberOf(row, 'frame_delay_ms'),
        pointerType: textOf(row, 'pointer_type'),
      })
    } else if (read(row, 'row_type') === 'event') {
      session.events.push({
        sequence,
        type: read(row, 'event_type'),
        atMs: numberOf(row, 'event_at_ms') ?? 0,
        trialId: textOf(row, 'trial_id'),
        blockId: textOf(row, 'block_id'),
        reason: textOf(row, 'event_reason'),
        count: numberOf(row, 'event_count'),
      })
    }
  }
  if (session.sessionId === '' || session.participantCode === '') throw new Error(NOT_A_SESSION)
  if (schemaVersion !== RESEARCH_SCHEMA_VERSION) session.recordedTrials = session.recordedTrials.map(whiteBackground)
  return session
}

// A file exported by this task, in either format.
export function parseResearchFile(text: string): ResearchSession {
  return text.replace(/^﻿/, '').trimStart().startsWith('{') ? parseResearchJson(text) : parseResearchCsv(text)
}
