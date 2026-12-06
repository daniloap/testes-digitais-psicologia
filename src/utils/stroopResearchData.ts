import type {
  ColorCheckResponse, ColorCheckResult, ColorId, KeyFigure, Rule, SessionPlan, TrialRecord,
} from './stroopResearch'

export const RESEARCH_SCHEMA_VERSION = 3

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
    'colorByPosition' | 'figureByPosition' | 'ruleOrder'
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

type CsvCell = string | number | boolean | null | undefined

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
  'condition', 'transition', 'sample_color', 'sample_figure', 'target_position',
  'distractor_position', 'response_position', 'correct', 'outcome', 'omission',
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
    target_position: record.targetPosition,
    distractor_position: record.distractorPosition,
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

export function researchCsv(session: ResearchSession): string {
  const fields = sessionFields(session)
  const records = [...session.recordedTrials.map(csvTrial), ...session.events.map(csvEvent)]
    .sort((left, right) => left.sequence - right.sequence)
  const header = [...Object.keys(fields), ...recordFields].join(',')
  const metadata = Object.values(fields).map(csvCell)
  const lines = records.map((record) =>
    [...metadata, ...recordFields.map((field) => csvCell(record[field]))].join(','),
  )
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n'
}

export function downloadResearchSession(session: ResearchSession, format: 'csv' | 'json'): void {
  const body = format === 'csv' ? researchCsv(session) : researchJson(session)
  const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
  const url = URL.createObjectURL(new Blob([body], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `stroop-${session.mode}-${session.participantCode}-${session.sessionKind}-${session.sessionId}.${format}`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
