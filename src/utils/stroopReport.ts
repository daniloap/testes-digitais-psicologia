import {
  MIN_NEUTRAL_CORRECT,
  MIN_PRIMARY_CORRECT_PER_CONDITION,
  type Rule,
} from './stroopResearch'
import type { ResearchRecordedTrial, ResearchSession } from './stroopResearchData'

// Individual report of one session. Everything here is computed from the exported
// session alone, so a report can be rebuilt later from a JSON or CSV file.

export const BOOTSTRAP_RESAMPLES = 5000
export const MIN_BASELINE_CORRECT = 8
const SMALL_SCREEN_CSS_PX = 600
const LOW_ACCURACY = 0.8

const INK = '#191919'
const INK_SECONDARY = '#666666'
const GRID = '#e7e7e7'
const AXIS = '#c2c2c2'
const SERIES = '#257de0'
const CRITICAL = '#dc3c3d'

const RULE_NAMES: Record<Rule, string> = { color: 'cor', figure: 'figura' }
const REPORT_RULES: Rule[] = ['color', 'figure']

export interface ReportFact {
  label: string
  value: string
}

export interface ReportCell {
  key: string
  label: string
  short: string
  group: string
  charted: boolean
  listed: boolean
  recorded: number
  eligible: number
  correct: number
  distractorErrors: number
  backgroundErrors: number
  otherErrors: number
  omissions: number
  excluded: number
  accuracy: number | null
  medianMs: number | null
  q1Ms: number | null
  q3Ms: number | null
  latencies: number[]
  errorLatencies: number[]
}

export type ContrastReading = 'above' | 'below' | 'includes-zero' | 'insufficient'

export interface ReportContrast {
  id: string
  group: string
  title: string
  comparison: string
  laterMedianMs: number | null
  earlierMedianMs: number | null
  laterCount: number
  earlierCount: number
  minimumLater: number
  minimumEarlier: number
  differenceMs: number | null
  percent: number | null
  lowPercent: number | null
  highPercent: number | null
  reading: ContrastReading
}

export interface ReportErrorRow {
  key: string
  label: string
  incongruent: number
  distractorErrors: number
  backgroundErrors: number
  rate: number | null
  backgroundRate: number | null
}

export interface ReportQuality {
  recorded: number
  eligible: number
  correct: number
  accuracy: number | null
  distractorErrors: number
  backgroundErrors: number
  otherErrors: number
  omissions: number
  excluded: number
  flagged: number
  pauses: number
  trainingRepeats: number
  touchesOutside: number
  medianFrameDelayMs: number | null
  durationSeconds: number | null
}

export type SceneShape =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { kind: 'circle'; x: number; y: number; r: number; color: string; opacity: number; title?: string }
  | { kind: 'cross'; x: number; y: number; r: number; color: string; width: number; title?: string }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string; opacity: number }
  | { kind: 'text'; x: number; y: number; text: string; size: number; color: string; anchor: 'start' | 'middle' | 'end'; bold: boolean }

export interface Scene {
  width: number
  height: number
  description: string
  shapes: SceneShape[]
}

export interface SessionReport {
  version: string
  sessionId: string
  fileStem: string
  /** False for files of protocol 2.0, whose sample had no background colour. */
  hasBackground: boolean
  facts: ReportFact[]
  quality: ReportQuality
  qualityFacts: ReportFact[]
  warnings: string[]
  narrative: string[]
  cells: ReportCell[]
  contrasts: ReportContrast[]
  errors: ReportErrorRow[]
  guide: ReportFact[]
  caution: string
  distribution: Scene | null
  sequence: Scene | null
}

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatMs(value: number | null | undefined): string {
  return value == null ? '' : integer.format(value)
}

export function formatDecimal(value: number | null | undefined): string {
  return value == null ? '' : oneDecimal.format(value)
}

// A sign in front of every value other than zero, with the plain hyphen as minus so
// the same text works on screen and in the standard fonts of the PDF.
export function formatSigned(value: number | null | undefined, unit = ''): string {
  if (value == null) return ''
  const rounded = Math.round(value * 10) / 10
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : ''
  return sign + oneDecimal.format(Math.abs(rounded)) + unit
}

export function formatInterval(contrast: ReportContrast): string {
  if (contrast.lowPercent === null || contrast.highPercent === null) return ''
  return `${formatSigned(contrast.lowPercent)} a ${formatSigned(contrast.highPercent)}`
}

export const READING_LABELS: Record<ContrastReading, string> = {
  above: 'acima de zero',
  below: 'abaixo de zero',
  'includes-zero': 'inclui zero',
  insufficient: 'acertos insuficientes',
}

function hashText(text: string): number {
  let seed = 2166136261
  for (let index = 0; index < text.length; index++) {
    seed = Math.imul(seed ^ text.charCodeAt(index), 16777619)
  }
  return seed >>> 0
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1) >>> 0
    value = (value ^ ((value + Math.imul(value ^ (value >>> 7), value | 61)) >>> 0)) >>> 0
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

// Linear interpolation between order statistics (type 7), on sorted values.
function quantile(sorted: ArrayLike<number>, probability: number): number {
  const position = (sorted.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower)
}

function medianOf(values: ArrayLike<number>): number {
  return quantile(Float64Array.from(values).sort(), 0.5)
}

// Percentile bootstrap of the difference between the medians of the log latency:
// the correct trials of each condition are resampled with replacement, on their own.
export function bootstrapInterval(later: number[], earlier: number[], seed: number): [number, number] {
  const random = mulberry32(seed)
  const laterDraw = new Float64Array(later.length)
  const earlierDraw = new Float64Array(earlier.length)
  const differences = new Float64Array(BOOTSTRAP_RESAMPLES)
  for (let resample = 0; resample < BOOTSTRAP_RESAMPLES; resample++) {
    for (let index = 0; index < later.length; index++) {
      laterDraw[index] = later[Math.floor(random() * later.length)]!
    }
    for (let index = 0; index < earlier.length; index++) {
      earlierDraw[index] = earlier[Math.floor(random() * earlier.length)]!
    }
    differences[resample] = medianOf(laterDraw) - medianOf(earlierDraw)
  }
  differences.sort()
  return [quantile(differences, 0.025), quantile(differences, 0.975)]
}

interface CellSpec {
  key: string
  label: string
  short: string
  group: string
  charted: boolean
  listed: boolean
  match: (trial: ResearchRecordedTrial) => boolean
}

function cellSpecs(): CellSpec[] {
  const baseline = 'Linhas de base'
  const specs: CellSpec[] = [
    { key: 'simple', label: 'Alvo simples', short: 'Alvo', group: baseline, charted: true, listed: true, match: (trial) => trial.kind === 'simple' },
    { key: 'baseline-color', label: 'Só cores', short: 'Cores', group: baseline, charted: true, listed: true, match: (trial) => trial.kind === 'baseline' && trial.rule === 'color' },
    { key: 'baseline-figure', label: 'Só figuras', short: 'Figuras', group: baseline, charted: true, listed: true, match: (trial) => trial.kind === 'baseline' && trial.rule === 'figure' },
  ]
  const conditions = [
    ['congruent', 'congruente', 'Congr.'],
    ['neutral', 'neutra', 'Neutra'],
    ['incongruent', 'incongruente', 'Incongr.'],
  ] as const
  for (const rule of REPORT_RULES) {
    const group = `Regra da ${RULE_NAMES[rule]}`
    specs.push({ key: `training-${rule}`, label: `Treino da ${RULE_NAMES[rule]}`, short: '', group, charted: false, listed: true, match: (trial) => trial.kind === 'training' && trial.rule === rule })
    for (const [condition, name, short] of conditions) {
      specs.push({
        key: `${rule}-${condition}`,
        label: `${group}: ${name}`,
        short,
        group,
        charted: true,
        listed: true,
        match: (trial) => trial.kind === 'scored' && trial.rule === rule && trial.condition === condition,
      })
    }
  }
  const switching = 'Alternância'
  specs.push(
    { key: 'training-switching', label: 'Treino da alternância', short: '', group: switching, charted: false, listed: true, match: (trial) => trial.kind === 'switching-training' },
    { key: 'switching-repeat', label: 'Alternância: regra repetida', short: 'Repet.', group: switching, charted: true, listed: true, match: (trial) => trial.kind === 'switching' && trial.transition === 'repeat' },
    { key: 'switching-switch', label: 'Alternância: troca de regra', short: 'Troca', group: switching, charted: true, listed: true, match: (trial) => trial.kind === 'switching' && trial.transition === 'switch' },
    { key: 'single-rule', label: 'Blocos de uma regra', short: '', group: '', charted: false, listed: false, match: (trial) => trial.kind === 'scored' && (trial.condition === 'congruent' || trial.condition === 'incongruent') },
  )
  return specs
}

function isError(trial: ResearchRecordedTrial): boolean {
  return trial.outcome === 'distractor-error' || trial.outcome === 'background-error' || trial.outcome === 'other-error'
}

function buildCell(spec: CellSpec, trials: ResearchRecordedTrial[]): ReportCell {
  const own = trials.filter(spec.match)
  const count = (outcome: ResearchRecordedTrial['outcome']) => own.filter((trial) => trial.outcome === outcome).length
  const latencies = own.flatMap((trial) =>
    trial.outcome === 'correct' && trial.eligibleForLatency && trial.latencyMs !== null ? [trial.latencyMs] : [],
  )
  const sorted = Float64Array.from(latencies).sort()
  const eligible = own.filter((trial) => trial.eligibleForAccuracy).length
  const correct = count('correct')
  return {
    key: spec.key,
    label: spec.label,
    short: spec.short,
    group: spec.group,
    charted: spec.charted,
    listed: spec.listed,
    recorded: own.length,
    eligible,
    correct,
    distractorErrors: count('distractor-error'),
    backgroundErrors: count('background-error'),
    otherErrors: count('other-error'),
    omissions: count('omission'),
    excluded: count('anticipation') + count('invalid'),
    accuracy: eligible > 0 ? correct / eligible : null,
    medianMs: sorted.length ? quantile(sorted, 0.5) : null,
    q1Ms: sorted.length ? quantile(sorted, 0.25) : null,
    q3Ms: sorted.length ? quantile(sorted, 0.75) : null,
    latencies,
    errorLatencies: own.flatMap((trial) => isError(trial) && trial.latencyMs !== null ? [trial.latencyMs] : []),
  }
}

interface ContrastSpec {
  id: string
  group: string
  title: string
  comparison: string
  later: string
  earlier: string
  minimumLater: number
  minimumEarlier: number
}

function contrastSpecs(): ContrastSpec[] {
  const primary = MIN_PRIMARY_CORRECT_PER_CONDITION
  const specs: ContrastSpec[] = [
    { id: 'choice-color', group: 'Linhas de base', title: 'Escolha por cor', comparison: 'só cores frente ao alvo simples', later: 'baseline-color', earlier: 'simple', minimumLater: MIN_BASELINE_CORRECT, minimumEarlier: MIN_BASELINE_CORRECT },
    { id: 'dominance', group: 'Linhas de base', title: 'Diferença entre as dimensões', comparison: 'só figuras frente a só cores', later: 'baseline-figure', earlier: 'baseline-color', minimumLater: MIN_BASELINE_CORRECT, minimumEarlier: MIN_BASELINE_CORRECT },
  ]
  for (const rule of REPORT_RULES) {
    const group = `Regra da ${RULE_NAMES[rule]}`
    specs.push(
      { id: `interference-${rule}`, group, title: 'Interferência', comparison: 'incongruente frente a neutra', later: `${rule}-incongruent`, earlier: `${rule}-neutral`, minimumLater: primary, minimumEarlier: MIN_NEUTRAL_CORRECT },
      { id: `facilitation-${rule}`, group, title: 'Facilitação', comparison: 'neutra frente a congruente', later: `${rule}-neutral`, earlier: `${rule}-congruent`, minimumLater: MIN_NEUTRAL_CORRECT, minimumEarlier: primary },
      { id: `congruency-${rule}`, group, title: 'Efeito total de congruência', comparison: 'incongruente frente a congruente', later: `${rule}-incongruent`, earlier: `${rule}-congruent`, minimumLater: primary, minimumEarlier: primary },
    )
  }
  specs.push(
    { id: 'switch-cost', group: 'Alternância', title: 'Custo de troca', comparison: 'troca frente a repetição', later: 'switching-switch', earlier: 'switching-repeat', minimumLater: primary, minimumEarlier: primary },
    { id: 'mixing-cost', group: 'Alternância', title: 'Custo de mistura', comparison: 'repetição frente aos blocos de uma regra', later: 'switching-repeat', earlier: 'single-rule', minimumLater: primary, minimumEarlier: 2 * primary },
  )
  return specs
}

function buildContrast(spec: ContrastSpec, cells: Map<string, ReportCell>, seedText: string): ReportContrast | null {
  const later = cells.get(spec.later)
  const earlier = cells.get(spec.earlier)
  if (!later || !earlier || later.recorded === 0 || earlier.recorded === 0) return null
  const base = {
    id: spec.id,
    group: spec.group,
    title: spec.title,
    comparison: spec.comparison,
    laterMedianMs: later.medianMs,
    earlierMedianMs: earlier.medianMs,
    laterCount: later.latencies.length,
    earlierCount: earlier.latencies.length,
    minimumLater: spec.minimumLater,
    minimumEarlier: spec.minimumEarlier,
  }
  if (later.latencies.length < spec.minimumLater || earlier.latencies.length < spec.minimumEarlier) {
    return { ...base, differenceMs: null, percent: null, lowPercent: null, highPercent: null, reading: 'insufficient' }
  }
  const laterLog = later.latencies.map((latency) => Math.log(latency))
  const earlierLog = earlier.latencies.map((latency) => Math.log(latency))
  const difference = medianOf(laterLog) - medianOf(earlierLog)
  const [low, high] = bootstrapInterval(laterLog, earlierLog, hashText(`${seedText}/${spec.id}`))
  const percent = (value: number) => 100 * Math.expm1(value)
  return {
    ...base,
    differenceMs: later.medianMs! - earlier.medianMs!,
    percent: percent(difference),
    lowPercent: percent(low),
    highPercent: percent(high),
    reading: low > 0 ? 'above' : high < 0 ? 'below' : 'includes-zero',
  }
}

function errorRow(key: string, label: string, trials: ResearchRecordedTrial[]): ReportErrorRow {
  const incongruent = trials.filter((trial) => trial.condition === 'incongruent' && trial.eligibleForAccuracy)
  const distractorErrors = incongruent.filter((trial) => trial.outcome === 'distractor-error').length
  const backgroundErrors = incongruent.filter((trial) => trial.outcome === 'background-error').length
  return {
    key,
    label,
    incongruent: incongruent.length,
    distractorErrors,
    backgroundErrors,
    rate: incongruent.length ? (100 * distractorErrors) / incongruent.length : null,
    backgroundRate: incongruent.length ? (100 * backgroundErrors) / incongruent.length : null,
  }
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${integer.format(count)} ${count === 1 ? singular : pluralForm}`
}

function describe(contrast: ReportContrast): string {
  return `${formatSigned(contrast.percent, '%')} (IC 95%: ${formatInterval(contrast)})`
}

// "2 pela outra dimensão da figura (8,3%)", plus the background errors where the sample had one.
function describeErrors(row: ReportErrorRow): string {
  const other = `${row.distractorErrors} pela outra dimensão da figura (${formatDecimal(row.rate)}%)`
  return row.backgroundErrors > 0 ? `${other} e ${row.backgroundErrors} pela cor do fundo (${formatDecimal(row.backgroundRate)}%)` : other
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds - minutes * 60)
  return minutes > 0 ? `${minutes} min ${rest} s` : `${rest} s`
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].sort((first, second) => second[1] - first[1])[0]?.[0] ?? null
}

const pointerNames: Record<string, string> = { touch: 'toque', mouse: 'mouse', pen: 'caneta', keyboard: 'teclado' }
const statusNames: Record<ResearchSession['status'], string> = {
  completed: 'Sessão concluída',
  interrupted: 'Sessão interrompida',
  'training-failed': 'Critério de treino não atingido',
  'in-progress': 'Sessão em andamento',
}

function buildFacts(session: ResearchSession, quality: ReportQuality): ReportFact[] {
  const device = session.device
  const started = new Date(session.startedAtUtc)
  const startedText = Number.isNaN(started.getTime())
    ? session.startedAtUtc
    : new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
      }).format(started)
  const pointer = mostCommon(session.recordedTrials.flatMap((trial) => trial.pointerType ? [trial.pointerType] : []))
  const equipment = device
    ? [
        `${device.browser ?? 'Navegador não identificado'}${device.browserMajor ? ` ${device.browserMajor}` : ''}`,
        `tela de ${device.viewportWidthCssPx} x ${device.viewportHeightCssPx} px`,
        device.orientation === 'portrait' ? 'retrato' : 'paisagem',
        ...(pointer ? [pointerNames[pointer] ?? pointer] : []),
      ].join(', ')
    : 'Não registrado'
  const check = session.colorCheck
  const colorCheck = check
    ? `${check.correct} de ${check.total} comparações corretas` +
      (check.attempts > 1 ? `, em ${check.attempts} verificações` : '') +
      (check.overridden ? '; aplicação mantida pelo avaliador' : '')
    : 'Não registrada'
  return [
    { label: 'Participante', value: session.participantCode },
    { label: 'Visita', value: session.sessionKind === 'initial' ? 'Sessão inicial' : 'Reteste' },
    { label: 'Início', value: startedText },
    { label: 'Duração', value: quality.durationSeconds === null ? 'Sessão não encerrada' : formatDuration(quality.durationSeconds) },
    {
      label: 'Lista, ordem das regras e figuras',
      value: `${session.list}; ${session.ruleOrder.map((rule) => RULE_NAMES[rule]).join(', ')}` +
        (session.figureSet ? `; conjunto ${session.figureSet}` : ''),
    },
    { label: 'Modo', value: session.mode === 'demo' ? 'Demonstração' : 'Aplicação por toque' },
    { label: 'Situação', value: statusNames[session.status] },
    { label: 'Verificação das cores', value: colorCheck },
    { label: 'Equipamento', value: equipment },
    { label: 'Código do equipamento', value: device?.deviceCode ?? 'Não informado' },
  ]
}

function buildQuality(session: ResearchSession): ReportQuality {
  const trials = session.recordedTrials
  const count = (outcome: ResearchRecordedTrial['outcome']) => trials.filter((trial) => trial.outcome === outcome).length
  const events = (type: string) => session.events.filter((event) => event.type === type).length
  const eligible = trials.filter((trial) => trial.eligibleForAccuracy).length
  const correct = count('correct')
  const delays = trials.flatMap((trial) => trial.frameDelayMs === null ? [] : [trial.frameDelayMs])
  const started = Date.parse(session.startedAtUtc)
  const ended = session.endedAtUtc ? Date.parse(session.endedAtUtc) : Number.NaN
  return {
    recorded: trials.length,
    eligible,
    correct,
    accuracy: eligible > 0 ? correct / eligible : null,
    distractorErrors: count('distractor-error'),
    backgroundErrors: count('background-error'),
    otherErrors: count('other-error'),
    omissions: count('omission'),
    excluded: count('anticipation') + count('invalid'),
    flagged: trials.filter((trial) => trial.technicalFlags.length > 0).length,
    pauses: events('block-paused'),
    trainingRepeats: events('training-criterion-not-met'),
    touchesOutside: events('touch-outside-response-area'),
    medianFrameDelayMs: delays.length ? medianOf(delays) : null,
    durationSeconds: Number.isFinite(started) && Number.isFinite(ended) ? (ended - started) / 1000 : null,
  }
}

function qualityFacts(quality: ReportQuality, hasBackground: boolean): ReportFact[] {
  const accuracy = quality.accuracy === null ? '' : ` (${formatDecimal(100 * quality.accuracy)}%)`
  const facts: ReportFact[] = [
    { label: 'Tentativas registradas', value: integer.format(quality.recorded) },
    { label: 'Acertos nas tentativas válidas', value: `${integer.format(quality.correct)} de ${integer.format(quality.eligible)}${accuracy}` },
    { label: 'Erros pela outra dimensão', value: integer.format(quality.distractorErrors) },
    { label: 'Erros pelo fundo', value: integer.format(quality.backgroundErrors) },
    { label: 'Outros erros', value: integer.format(quality.otherErrors) },
    { label: 'Omissões', value: integer.format(quality.omissions) },
    { label: 'Tentativas excluídas', value: integer.format(quality.excluded) },
    { label: 'Pausas', value: integer.format(quality.pauses) },
    { label: 'Treinos repetidos', value: integer.format(quality.trainingRepeats) },
    { label: 'Toques fora das caixas', value: integer.format(quality.touchesOutside) },
    { label: 'Atraso de quadro (mediana)', value: quality.medianFrameDelayMs === null ? 'Não registrado' : `${formatMs(quality.medianFrameDelayMs)} ms` },
  ]
  return hasBackground ? facts : facts.filter((fact) => fact.label !== 'Erros pelo fundo')
}

function buildWarnings(session: ResearchSession, quality: ReportQuality, cells: ReportCell[]): string[] {
  const warnings: string[] = []
  const device = session.device
  if (session.mode === 'demo') warnings.push('Sessão de demonstração: os registros não são dados de pesquisa.')
  if (session.status !== 'completed') warnings.push(`${statusNames[session.status]}: parte das etapas não foi aplicada.`)
  if (session.events.some((event) => event.type === 'switching-skipped')) {
    warnings.push('A etapa de alternância não foi aplicada, porque o treino ficou abaixo do critério.')
  }
  if (device && Math.min(device.viewportWidthCssPx, device.viewportHeightCssPx) < SMALL_SCREEN_CSS_PX) {
    warnings.push(`Tela pequena (${device.viewportWidthCssPx} x ${device.viewportHeightCssPx} px). A tarefa foi desenhada para tablet. Em celular as caixas e o aviso da regra ficam menores, o que pode alterar latências e erros.`)
  }
  if (session.colorCheck && !session.colorCheck.passed) {
    warnings.push('A verificação das cores registrou trocas. A cor é dimensão de resposta nesta tarefa.')
  }
  if (quality.flagged > 0) warnings.push(`${plural(quality.flagged, 'tentativa com sinal técnico', 'tentativas com sinal técnico')} (perda de foco, mudança de tela ou atraso de quadro).`)
  if (quality.pauses > 0) warnings.push(`${plural(quality.pauses, 'pausa', 'pausas')} durante a aplicação.`)
  if (quality.trainingRepeats > 0) warnings.push(`${plural(quality.trainingRepeats, 'treino abaixo do critério', 'treinos abaixo do critério')} na primeira tentativa.`)
  for (const cell of cells) {
    if (cell.charted && cell.accuracy !== null && cell.accuracy < LOW_ACCURACY) {
      warnings.push(`${cell.label}: ${formatDecimal(100 * cell.accuracy)}% de acertos. A latência dessa condição descreve poucos acertos.`)
    }
  }
  return warnings
}

function buildNarrative(
  session: ResearchSession,
  quality: ReportQuality,
  cells: Map<string, ReportCell>,
  contrasts: ReportContrast[],
  errors: ReportErrorRow[],
): string[] {
  const contrast = (id: string) => contrasts.find((entry) => entry.id === id && entry.reading !== 'insufficient')
  const errorOf = (key: string) => errors.find((row) => row.key === key && row.incongruent > 0)
  const narrative: string[] = []
  if (quality.recorded === 0) return ['A sessão não tem tentativas registradas.']
  // Protocol 3.0 (schema 4) added the background colour of the sample as a second distractor.
  const withBackground = session.schemaVersion >= 4

  const validity = [
    `A sessão registrou ${plural(quality.recorded, 'tentativa', 'tentativas')}, com ${plural(quality.correct, 'acerto', 'acertos')} em ${plural(quality.eligible, 'tentativa válida', 'tentativas válidas')}` +
      (quality.accuracy === null ? '.' : ` (${formatDecimal(100 * quality.accuracy)}%).`),
  ]
  if (quality.omissions > 0) validity.push(`Houve ${plural(quality.omissions, 'omissão', 'omissões')}.`)
  if (quality.excluded > 0) validity.push(`${plural(quality.excluded, 'tentativa foi excluída', 'tentativas foram excluídas')} por antecipação ou por problema técnico.`)
  const simple = cells.get('simple')
  if (simple?.medianMs != null) validity.push(`No alvo simples, a latência mediana foi de ${formatMs(simple.medianMs)} ms.`)
  narrative.push(validity.join(' '))

  const dominance = contrast('dominance')
  if (dominance) {
    const reading = dominance.reading === 'above'
      ? withBackground
        ? 'Nesta sessão a cor foi a dimensão mais rápida. Espera-se, portanto, que as cores interfiram na regra da figura. Na regra da cor, a cor do fundo é um distrator da mesma dimensão da resposta.'
        : 'Nesta sessão a cor foi a dimensão mais rápida. Espera-se, portanto, que a cor interfira na regra da figura mais do que a figura na regra da cor.'
      : dominance.reading === 'below'
        ? 'Nesta sessão a figura foi a dimensão mais rápida.'
        : 'A sessão não distingue a velocidade das duas dimensões.'
    narrative.push(`Linhas de base. A escolha por figura frente à escolha por cor: ${describe(dominance)}, com medianas de ${formatMs(dominance.laterMedianMs)} ms e ${formatMs(dominance.earlierMedianMs)} ms. ${reading}`)
  }

  for (const rule of REPORT_RULES) {
    const interference = contrast(`interference-${rule}`)
    const facilitation = contrast(`facilitation-${rule}`)
    const congruency = contrast(`congruency-${rule}`)
    const row = errorOf(rule)
    if (!interference && !facilitation && !congruency && !row) continue
    const distractors = withBackground
      ? `com ${rule === 'color' ? 'o desenho' : 'a cor da figura'} e a cor do fundo como distratores`
      : `com a ${rule === 'color' ? 'figura' : 'cor'} como distrator`
    const parts = [`Regra da ${RULE_NAMES[rule]}, ${distractors}.`]
    if (interference) parts.push(`Interferência (incongruente frente a neutra): ${describe(interference)}.`)
    if (facilitation) parts.push(`Facilitação (neutra frente a congruente): ${describe(facilitation)}.`)
    if (congruency) parts.push(`Efeito total de congruência: ${describe(congruency)}.`)
    if (!interference && !facilitation && !congruency) parts.push('Os acertos foram insuficientes para os índices de latência.')
    if (
      interference && facilitation && congruency && congruency.reading === 'above' &&
      facilitation.reading === 'above' && facilitation.percent! > interference.percent!
    ) {
      parts.push(withBackground
        ? 'A maior parte do efeito total veio da rapidez nas tentativas congruentes, em que o desenho, a cor da figura e a cor do fundo indicam a mesma caixa.'
        : 'A maior parte do efeito total veio da rapidez nas tentativas congruentes, em que a amostra é idêntica à caixa correta.')
    }
    if (row) parts.push(`Erros em ${plural(row.incongruent, 'tentativa incongruente', 'tentativas incongruentes')}: ${describeErrors(row)}.`)
    narrative.push(parts.join(' '))
  }

  const switching = session.recordedTrials.filter((trial) => trial.kind === 'switching')
  if (switching.length > 0) {
    const switchCost = contrast('switch-cost')
    const mixingCost = contrast('mixing-cost')
    const total = errorOf('switching')
    const parts = ['Alternância.']
    if (switchCost) parts.push(`Custo de troca: ${describe(switchCost)}.`)
    if (mixingCost) parts.push(`Custo de mistura: ${describe(mixingCost)}.`)
    if (!switchCost && !mixingCost) parts.push('Os acertos foram insuficientes para os índices de latência.')
    if (total) {
      const bySwitch = errorOf('switching-switch')?.distractorErrors ?? 0
      const byRepeat = errorOf('switching-repeat')?.distractorErrors ?? 0
      parts.push(`Erros em ${plural(total.incongruent, 'tentativa incongruente', 'tentativas incongruentes')}: ${describeErrors(total)}. Dos erros pela outra dimensão, ${bySwitch} em trocas e ${byRepeat} em repetições. Esse erro indica resposta pela regra que não estava em vigor.`)
      const wrong = switching.flatMap((trial) => trial.outcome === 'distractor-error' && trial.latencyMs !== null ? [trial.latencyMs] : [])
      const right = switching.flatMap((trial) =>
        trial.condition === 'incongruent' && trial.outcome === 'correct' && trial.eligibleForLatency && trial.latencyMs !== null ? [trial.latencyMs] : [],
      )
      if (wrong.length >= 3 && right.length >= 3) {
        parts.push(`A latência mediana dos erros pela outra dimensão foi de ${formatMs(medianOf(wrong))} ms, e a dos acertos em tentativas incongruentes, de ${formatMs(medianOf(right))} ms.`)
      }
    }
    narrative.push(parts.join(' '))
  }
  return narrative
}

const GUIDE: ReportFact[] = [
  { label: 'Latência', value: 'Tempo entre o aparecimento do estímulo e o toque. Entram apenas acertos válidos, entre 150 e 8.000 ms. Cada condição é resumida pela mediana.' },
  { label: 'Linhas de base', value: 'Alvo simples: velocidade do toque, sem escolha. Só cores e só figuras: escolha em uma única dimensão, sem conflito.' },
  { label: 'Condições', value: 'Congruente: figura, cor da figura e cor do fundo pertencem à caixa correta. Neutra: o que deve ser ignorado não pertence a nenhuma caixa, e o fundo é branco. Incongruente: a outra dimensão da figura pertence a uma segunda caixa e a cor do fundo, a uma terceira.' },
  { label: 'Interferência', value: 'Incongruente frente a neutra. É o custo de conter a outra dimensão da figura e a cor do fundo, e o índice mais próximo do efeito Stroop. A tentativa neutra tem fundo branco, portanto o índice inclui o efeito da presença de um fundo colorido.' },
  { label: 'Facilitação', value: 'Neutra frente a congruente. É o ganho quando o desenho, a cor da figura e a cor do fundo indicam a mesma caixa. Também inclui o efeito da presença de um fundo colorido.' },
  { label: 'Efeito total de congruência', value: 'Incongruente frente a congruente, as duas com fundo colorido. Soma interferência e facilitação, por isso tende a ser maior que a interferência.' },
  { label: 'Erros em tentativas incongruentes', value: 'Pela outra dimensão: toque na caixa indicada pela dimensão da figura que devia ser ignorada, sinal de resposta pela outra regra. Pelo fundo: toque na caixa que tem a cor do fundo. Só as tentativas incongruentes mostram o que guiou a resposta.' },
  { label: 'Custo de troca e custo de mistura', value: 'Troca: primeira tentativa depois da mudança de regra frente à segunda. Mistura: repetições da alternância frente às tentativas congruentes e incongruentes dos blocos de uma regra.' },
  { label: 'Diferença em porcentagem', value: 'Diferença entre as medianas do logaritmo da latência, em porcentagem: quanto a primeira condição da comparação foi mais lenta (valor positivo) ou mais rápida (valor negativo) que a segunda.' },
  { label: 'Intervalo de 95%', value: `Reamostragem das tentativas corretas de cada condição (bootstrap percentil, ${integer.format(BOOTSTRAP_RESAMPLES)} reamostras). Descreve a precisão da estimativa nesta sessão. Se o intervalo inclui zero, a sessão não distingue a diferença de zero.` },
]

// Protocol 2.0 (schema 3) had no background colour in the sample.
const OLD_GUIDE: Record<string, string> = {
  'Interferência': 'Incongruente frente a neutra. É o custo de conter a dimensão ignorada e o índice mais próximo do efeito Stroop.',
  'Facilitação': 'Neutra frente a congruente. É o ganho quando as duas dimensões indicam a mesma caixa.',
  'Efeito total de congruência': 'Incongruente frente a congruente. Soma interferência e facilitação, por isso tende a ser maior que a interferência.',
  'Condições': 'Congruente: cor e figura da amostra pertencem à mesma caixa. Neutra: a dimensão ignorada não pertence a nenhuma caixa. Incongruente: a dimensão ignorada pertence a outra caixa.',
  'Erros em tentativas incongruentes': 'Pela outra dimensão: toque na caixa indicada pela dimensão que devia ser ignorada, sinal de resposta pela outra regra. Só as tentativas incongruentes mostram o que guiou a resposta.',
}

const CAUTION = 'Os valores descrevem esta sessão. A tarefa está em fase piloto, sem normas e sem estudos de precisão e de validade. Os índices não têm interpretação clínica e não substituem a avaliação neuropsicológica.'

const TICKS = [100, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 8000]

function latencyScale(values: number[], top: number, bottom: number) {
  const lowest = Math.min(...values)
  const highest = Math.max(...values)
  const low = [...TICKS].reverse().find((tick) => tick <= lowest) ?? TICKS[0]!
  const high = TICKS.find((tick) => tick >= highest) ?? TICKS[TICKS.length - 1]!
  const span = Math.log(high) - Math.log(low) || 1
  const clamp = (value: number) => Math.min(Math.max(value, low), high)
  return {
    ticks: TICKS.filter((tick) => tick >= low && tick <= high),
    y: (value: number) => bottom - ((Math.log(clamp(value)) - Math.log(low)) / span) * (bottom - top),
  }
}

function text(
  x: number, y: number, content: string, size: number, color: string,
  anchor: 'start' | 'middle' | 'end' = 'start', bold = false,
): SceneShape {
  return { kind: 'text', x, y, text: content, size, color, anchor, bold }
}

const LEGEND_START = 98

function latencyAxis(shapes: SceneShape[], scale: ReturnType<typeof latencyScale>, left: number, right: number, bottom: number) {
  for (const tick of scale.ticks) {
    const y = scale.y(tick)
    shapes.push({ kind: 'line', x1: left, y1: y, x2: right, y2: y, color: GRID, width: 1 })
    shapes.push(text(left - 6, y + 3.5, formatMs(tick), 10, INK_SECONDARY, 'end'))
  }
  shapes.push({ kind: 'line', x1: left, y1: bottom, x2: right, y2: bottom, color: AXIS, width: 1 })
  shapes.push(text(4, 15.5, 'Latência (ms)', 10, INK_SECONDARY))
}

// Same spread for the same trial order, so a report never changes between openings.
function spread(index: number): number {
  return ((index * 0.6180339887) % 1) - 0.5
}

function distributionScene(cells: ReportCell[]): Scene | null {
  const columns = cells.filter((cell) => cell.charted && cell.recorded > 0)
  const values = columns.flatMap((cell) => [...cell.latencies, ...cell.errorLatencies])
  if (columns.length === 0 || values.length === 0) return null
  const width = 720
  const left = 52
  const right = width - 10
  const top = 56
  const bottom = 292
  const scale = latencyScale(values, top, bottom)
  const shapes: SceneShape[] = []
  latencyAxis(shapes, scale, left, right, bottom)

  const groups = [...new Set(columns.map((cell) => cell.group))]
  const gap = 0.6
  const unit = (right - left) / (columns.length + gap * (groups.length - 1))
  const center = (index: number) =>
    left + (index + 0.5 + gap * groups.indexOf(columns[index]!.group)) * unit

  let legendX = LEGEND_START
  const legend = (draw: (x: number) => SceneShape, label: string) => {
    shapes.push(draw(legendX + 5), text(legendX + 14, 15.5, label, 10, INK_SECONDARY))
    legendX += 22 + label.length * 5.4
  }
  legend((x) => ({ kind: 'circle', x, y: 12, r: 3, color: SERIES, opacity: 0.7 }), 'tentativa correta')
  legend((x) => ({ kind: 'line', x1: x - 5, y1: 12, x2: x + 5, y2: 12, color: INK, width: 2 }), 'mediana')
  legend((x) => ({ kind: 'rect', x: x - 5, y: 6, w: 10, h: 12, color: SERIES, opacity: 0.18 }), 'quartis (25% a 75%)')
  if (columns.some((cell) => cell.errorLatencies.length > 0)) {
    legend((x) => ({ kind: 'cross', x, y: 12, r: 3.2, color: CRITICAL, width: 1.6 }), 'erro')
  }
  shapes.push(text(right, 15.5, 'escala logarítmica', 10, INK_SECONDARY, 'end'))

  for (const group of groups) {
    const members = columns.map((cell, index) => ({ cell, index })).filter(({ cell }) => cell.group === group)
    const middle = (center(members[0]!.index) + center(members[members.length - 1]!.index)) / 2
    shapes.push(text(middle, 40, group, 11, INK, 'middle', true))
  }

  columns.forEach((cell, index) => {
    const x = center(index)
    shapes.push(text(x, bottom + 16, cell.short, 10, INK_SECONDARY, 'middle'))
    if (cell.q1Ms !== null && cell.q3Ms !== null) {
      const upper = scale.y(cell.q3Ms)
      shapes.push({ kind: 'rect', x: x - 0.36 * unit, y: upper, w: 0.72 * unit, h: Math.max(scale.y(cell.q1Ms) - upper, 1), color: SERIES, opacity: 0.14 })
    }
    cell.latencies.forEach((latency, order) => {
      shapes.push({ kind: 'circle', x: x + spread(order) * 0.52 * unit, y: scale.y(latency), r: 2.4, color: SERIES, opacity: 0.6, title: `${cell.label}: ${formatMs(latency)} ms` })
    })
    cell.errorLatencies.forEach((latency, order) => {
      shapes.push({ kind: 'cross', x: x + spread(order + 3) * 0.52 * unit, y: scale.y(latency), r: 3.2, color: CRITICAL, width: 1.6, title: `${cell.label}, erro: ${formatMs(latency)} ms` })
    })
    if (cell.medianMs !== null) {
      const y = scale.y(cell.medianMs)
      shapes.push({ kind: 'line', x1: x - 0.36 * unit, y1: y, x2: x + 0.36 * unit, y2: y, color: INK, width: 2 })
    }
  })

  const summary = columns
    .filter((cell) => cell.medianMs !== null)
    .map((cell) => `${cell.label}, ${formatMs(cell.medianMs)} ms`)
    .join('; ')
  return { width, height: bottom + 26, description: `Latência dos acertos por condição, em escala logarítmica. Medianas: ${summary}.`, shapes }
}

const blockNames: Array<[RegExp, string]> = [
  [/^simple/, 'Alvo'],
  [/^baseline-color/, 'Cores'],
  [/^baseline-figure/, 'Figuras'],
  [/^training/, 'Tr.'],
  [/^color-(\d)/, 'Cor $1'],
  [/^figure-(\d)/, 'Fig. $1'],
  [/^switching/, 'Alternância'],
]

function blockName(blockId: string): string {
  for (const [pattern, name] of blockNames) {
    if (pattern.test(blockId)) return blockId.replace(pattern, name).replace(/-.*$/, '')
  }
  return blockId
}

function sequenceScene(trials: ResearchRecordedTrial[]): Scene | null {
  const ordered = [...trials].sort((first, second) => first.sequence - second.sequence)
  const values = ordered.flatMap((trial) => trial.latencyMs !== null && (trial.outcome === 'correct' || isError(trial)) ? [trial.latencyMs] : [])
  if (values.length === 0) return null
  const width = 720
  const left = 52
  const right = width - 10
  const top = 46
  const bottom = 214
  const scale = latencyScale(values, top, bottom)
  const shapes: SceneShape[] = []
  latencyAxis(shapes, scale, left, right, bottom)
  const step = (right - left) / ordered.length
  const x = (index: number) => left + (index + 0.5) * step

  let start = 0
  ordered.forEach((trial, index) => {
    const last = index === ordered.length - 1
    if (!last && ordered[index + 1]!.blockId === trial.blockId) return
    const from = left + start * step
    const to = left + (index + 1) * step
    if (!last) shapes.push({ kind: 'line', x1: to, y1: top - 6, x2: to, y2: bottom, color: AXIS, width: 1 })
    const name = blockName(trial.blockId)
    if (to - from >= name.length * 4.6 + 4) shapes.push(text((from + to) / 2, top - 12, name, 9, INK_SECONDARY, 'middle'))
    start = index + 1
  })

  let unanswered = false
  ordered.forEach((trial, index) => {
    const title = `Tentativa ${index + 1} (${blockName(trial.blockId)})`
    if (trial.outcome === 'correct' && trial.latencyMs !== null) {
      shapes.push({ kind: 'circle', x: x(index), y: scale.y(trial.latencyMs), r: 2.2, color: SERIES, opacity: 0.65, title: `${title}: ${formatMs(trial.latencyMs)} ms` })
    } else if (isError(trial) && trial.latencyMs !== null) {
      shapes.push({ kind: 'cross', x: x(index), y: scale.y(trial.latencyMs), r: 3.2, color: CRITICAL, width: 1.6, title: `${title}, erro: ${formatMs(trial.latencyMs)} ms` })
    } else {
      unanswered = true
      shapes.push({ kind: 'cross', x: x(index), y: top + 5, r: 2.6, color: INK_SECONDARY, width: 1.2, title: `${title}: sem resposta válida` })
    }
  })

  let legendX = LEGEND_START
  const legend = (draw: (position: number) => SceneShape, label: string) => {
    shapes.push(draw(legendX + 5), text(legendX + 14, 15.5, label, 10, INK_SECONDARY))
    legendX += 22 + label.length * 5.4
  }
  legend((position) => ({ kind: 'circle', x: position, y: 12, r: 3, color: SERIES, opacity: 0.7 }), 'tentativa correta')
  if (ordered.some((trial) => isError(trial))) {
    legend((position) => ({ kind: 'cross', x: position, y: 12, r: 3.2, color: CRITICAL, width: 1.6 }), 'erro')
  }
  if (unanswered) {
    legend((position) => ({ kind: 'cross', x: position, y: 12, r: 2.6, color: INK_SECONDARY, width: 1.2 }), 'sem resposta válida')
  }
  shapes.push(text(right, 15.5, 'escala logarítmica', 10, INK_SECONDARY, 'end'))
  shapes.push(text((left + right) / 2, bottom + 18, 'Ordem das tentativas na sessão', 10, INK_SECONDARY, 'middle'))
  return {
    width,
    height: bottom + 26,
    description: `Latência de cada tentativa na ordem da sessão, em escala logarítmica, com ${ordered.length} tentativas e ${ordered.filter(isError).length} erros marcados.`,
    shapes,
  }
}

export function buildSessionReport(session: ResearchSession): SessionReport {
  const trials = session.recordedTrials
  const cells = cellSpecs().map((spec) => buildCell(spec, trials))
  const byKey = new Map(cells.map((cell) => [cell.key, cell]))
  const seedText = `${session.seed}/${session.sessionId}`
  const contrasts = contrastSpecs().flatMap((spec) => buildContrast(spec, byKey, seedText) ?? [])
  const scored = (rule: Rule) => trials.filter((trial) => trial.kind === 'scored' && trial.rule === rule)
  const switching = (transition: string) => trials.filter((trial) => trial.kind === 'switching' && trial.transition === transition)
  const errors = [
    errorRow('color', 'Regra da cor', scored('color')),
    errorRow('figure', 'Regra da figura', scored('figure')),
    errorRow('switching-repeat', 'Alternância: regra repetida', switching('repeat')),
    errorRow('switching-switch', 'Alternância: troca de regra', switching('switch')),
    errorRow('switching', 'Alternância: total', [...switching('repeat'), ...switching('switch')]),
  ].filter((row) => row.incongruent > 0)
  const quality = buildQuality(session)
  const listed = cells.filter((cell) => cell.listed && cell.recorded > 0)
  const hasBackground = session.schemaVersion >= 4
  return {
    version: session.version,
    sessionId: session.sessionId,
    fileStem: `relatorio-interferencia-${session.participantCode}-${session.sessionKind}-${session.sessionId.slice(0, 8)}`
      .replace(/[^A-Za-z0-9_-]/g, ''),
    facts: buildFacts(session, quality),
    quality,
    hasBackground,
    qualityFacts: qualityFacts(quality, hasBackground),
    warnings: buildWarnings(session, quality, cells),
    narrative: buildNarrative(session, quality, byKey, contrasts, errors),
    cells: listed,
    contrasts,
    errors,
    guide: hasBackground ? GUIDE : GUIDE.map((item) => OLD_GUIDE[item.label] ? { label: item.label, value: OLD_GUIDE[item.label]! } : item),
    caution: CAUTION,
    distribution: distributionScene(cells),
    sequence: sequenceScene(trials),
  }
}
