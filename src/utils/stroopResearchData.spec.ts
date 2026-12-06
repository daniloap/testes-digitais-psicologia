import { describe, expect, it, vi } from 'vitest'
import { createColorCheck, recordTrial, scoreColorCheck, type Trial } from './stroopResearch'
import {
  appendResearchEvent,
  appendResearchTrial,
  captureResearchDevice,
  closeUnloadedSession,
  completeResearchSession,
  createResearchSession,
  overrideColorCheck,
  parseResearchCsv,
  parseResearchFile,
  recordColorCheck,
  researchCsv,
  researchJson,
  validateParticipantCode,
  type CreateResearchSessionInput,
} from './stroopResearchData'

const plan: CreateResearchSessionInput['plan'] = {
  participantCode: 'P-038',
  allocationNumber: 38,
  sessionKind: 'initial',
  list: 'B',
  seed: 30712,
  colorByPosition: ['blue', 'red', 'green', 'amber'],
  figureByPosition: ['f07', 'f05', 'f08', 'f06'],
  figureSet: 2,
  ruleOrder: ['color', 'figure'],
}

const trial: Trial = {
  id: 'color-1-1',
  blockId: 'color-1',
  index: 1,
  kind: 'scored',
  rule: 'color',
  condition: 'incongruent',
  transition: null,
  sampleColor: 'blue',
  sampleFigure: 'f06',
  sampleBackground: 'red',
  targetPosition: 0,
  distractorPosition: 3,
  backgroundPosition: 1,
}

describe('research session records', () => {
  it('uses pseudonym codes safely in metadata and rejects spreadsheet expressions', () => {
    expect(validateParticipantCode(' P-038 ')).toBe(true)
    expect(validateParticipantCode('000038')).toBe(true)
    expect(validateParticipantCode('=1+1')).toBe(false)
    expect(validateParticipantCode('P/038')).toBe(false)
    expect(validateParticipantCode('Pessoa 38')).toBe(false)
    expect(validateParticipantCode('A'.repeat(25))).toBe(false)
    expect(() => createResearchSession({
      plan: { ...plan, participantCode: '@pessoa' },
      version: 'pilot-1',
    })).toThrow('Código de participante inválido')
  })

  it('keeps chronological events, unique scored trials and interruption data in partial exports', () => {
    const session = createResearchSession({ plan, version: 'pilot-1' })
    const outcome = recordTrial(trial, { responsePosition: 3, onsetMs: 100, responseMs: 550 })
    appendResearchTrial(session, outcome, {
      committedAtMs: 551,
      frameDelayMs: 16.7,
      pointerType: 'touch',
    })
    appendResearchTrial(session, outcome)
    appendResearchEvent(session, { type: 'pause', atMs: 600, blockId: trial.blockId })

    const partial = JSON.parse(researchJson(session))
    expect(partial).toMatchObject({ status: 'in-progress', endedAtUtc: null, list: 'B', seed: 30712 })
    expect(partial.recordedTrials).toMatchObject([{
      sequence: 2,
      outcome: 'distractor-error',
      onsetMs: 100,
      responseMs: 550,
      latencyMs: 450,
      frameDelayMs: 16.7,
      responsePosition: 3,
      sampleColor: 'blue',
      sampleFigure: 'f06',
      sampleBackground: 'red',
      backgroundPosition: 1,
    }])
    expect(partial.events.map((event: { sequence: number }) => event.sequence)).toEqual([1, 3])

    completeResearchSession(session, 'interrupted')
    completeResearchSession(session)
    appendResearchEvent(session, { type: 'pause' })
    expect(session.status).toBe('interrupted')
    expect(session.endedAtUtc).not.toBeNull()
    expect(session.events.map(({ type }) => type)).toEqual(['session-started', 'pause', 'session-ended'])
  })

  it('keeps trial and event rows separate, distinguishes omission and protects CSV', () => {
    const session = createResearchSession({ plan, version: 'pilot-1' })
    const timeout = recordTrial(trial, { responsePosition: null, onsetMs: 100, responseMs: null })
    appendResearchTrial(session, timeout, { committedAtMs: 8100 })
    appendResearchEvent(session, { type: 'note', reason: '=O("text, one")' })

    const [header, started, omission, note] = researchCsv(session).split('\r\n')
    const headers = header?.replace(/^\uFEFF/, '').split(',')
    const omissionColumns = omission?.split(',')
    expect(header?.charCodeAt(0)).toBe(0xFEFF)
    expect(headers?.[0]).toBe('schema_version')
    expect(omissionColumns?.[headers?.indexOf('row_type') ?? -1]).toBe('"trial"')
    expect(omissionColumns?.[headers?.indexOf('outcome') ?? -1]).toBe('"omission"')
    expect(omissionColumns?.[headers?.indexOf('eligible_for_accuracy') ?? -1]).toBe('true')
    expect(omissionColumns?.[headers?.indexOf('eligible_for_latency') ?? -1]).toBe('false')
    expect(started).toContain('"session-started"')
    expect(note).toContain('"\'=O(""text, one"")"')
  })

  it('records coarse browser metadata without retaining the user agent', () => {
    const agent = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Chrome/132.0 Edg/133.0')
    try {
      const device = captureResearchDevice('TAB-01')
      const session = createResearchSession({ plan, version: 'pilot-1', device })
      expect(device).toMatchObject({ deviceCode: 'TAB-01', browser: 'Edge', browserMajor: 133 })
      expect(researchJson(session)).not.toContain('Chrome/132.0')
    } finally {
      agent.mockRestore()
    }
  })
})

describe('research colour check records', () => {
  const answers = createColorCheck(30712).map(({ sample }, index) => ({ sample, chosen: sample, atMs: 1000 + index }))

  it('stores every choice, counts attempts and keeps the override with the session', () => {
    const session = createResearchSession({ plan, version: 'pilot-1' })
    expect(session.colorCheck).toBeNull()

    const confused = answers.map((answer) =>
      answer.sample === 'green' ? { ...answer, chosen: 'red' as const } : answer,
    )
    recordColorCheck(session, confused, scoreColorCheck(confused))
    expect(session.colorCheck).toEqual({
      attempts: 1,
      total: 8,
      correct: 6,
      passed: false,
      overridden: false,
      confusions: ['green~red'],
    })
    const choices = session.events.filter(({ type }) => type === 'color-check-response')
    expect(choices).toHaveLength(8)
    expect(choices.map(({ atMs }) => atMs)).toEqual(answers.map(({ atMs }) => atMs))
    expect(choices.filter(({ count }) => count === 0).map(({ reason }) => reason)).toEqual(['green>red', 'green>red'])
    expect(session.events[session.events.length - 1]).toMatchObject({
      type: 'color-check-completed',
      reason: 'failed',
      count: 6,
    })

    overrideColorCheck(session)
    expect(session.colorCheck?.overridden).toBe(true)
    expect(session.events[session.events.length - 1]?.type).toBe('color-check-overridden')

    recordColorCheck(session, answers, scoreColorCheck(answers))
    expect(session.colorCheck).toMatchObject({ attempts: 2, correct: 8, passed: true, overridden: false })
    overrideColorCheck(session)
    expect(session.colorCheck?.overridden).toBe(false)

    const [header, firstRow] = researchCsv(session).split('\r\n')
    const headers = header!.replace(/^\uFEFF/, '').split(',')
    const cells = firstRow!.split(',')
    expect(cells[headers.indexOf('color_check_passed')]).toBe('true')
    expect(cells[headers.indexOf('color_check_correct')]).toBe('8')
    expect(cells[headers.indexOf('color_check_attempts')]).toBe('2')
    expect(JSON.parse(researchJson(session)).colorCheck.passed).toBe(true)
  })

  it('leaves the colour columns empty when no check was recorded', () => {
    const session = createResearchSession({ plan, version: 'pilot-1' })
    const [header, firstRow] = researchCsv(session).split('\r\n')
    const headers = header!.replace(/^\uFEFF/, '').split(',')
    expect(firstRow!.split(',')[headers.indexOf('color_check_passed')]).toBe('')
  })
})

describe('research session recovery', () => {
  it('closes a session cut off by a page unload without reading a new clock', () => {
    const session = createResearchSession({ plan, version: 'pilot-1' })
    const outcome = recordTrial(trial, { responsePosition: 0, onsetMs: 100, responseMs: 550 })
    appendResearchTrial(session, outcome, { committedAtMs: 551 })
    // Later than any clock reading the test run itself can produce.
    const lastRecordedMs = 86_400_000
    appendResearchEvent(session, { type: 'block-paused', atMs: lastRecordedMs })

    const restored = JSON.parse(researchJson(session))
    const closed = closeUnloadedSession(restored, '2026-12-05T18:30:00.000Z')
    expect(closed).toMatchObject({ status: 'interrupted', endedAtUtc: '2026-12-05T18:30:00.000Z' })
    expect(closed.recordedTrials).toHaveLength(1)
    expect(closed.events[closed.events.length - 1]).toMatchObject({
      sequence: 4,
      type: 'session-ended',
      reason: 'page-unloaded',
      atMs: lastRecordedMs,
    })
    expect(restored.status).toBe('in-progress')

    completeResearchSession(session, 'completed')
    expect(closeUnloadedSession(session, '2026-12-05T18:30:00.000Z')).toBe(session)
  })

  it('reads an exported session back from CSV and from JSON', () => {
    const session = createResearchSession({ plan, version: 'pilot-1', device: {
      deviceCode: null, browser: 'Safari', browserMajor: 27, viewportWidthCssPx: 402, viewportHeightCssPx: 660,
      screenWidthCssPx: 402, screenHeightCssPx: 874, devicePixelRatio: 3, orientation: 'portrait', maxTouchPoints: 5,
    } })
    const items = createColorCheck(session.seed)
    const responses = items.map((item, index) => ({ sample: item.sample, chosen: index === 0 ? item.options.find((option) => option !== item.sample)! : item.sample, atMs: 100 + index }))
    recordColorCheck(session, responses, scoreColorCheck(responses))
    overrideColorCheck(session)
    appendResearchEvent(session, { type: 'block-started', atMs: 400, blockId: trial.blockId })
    appendResearchTrial(session, recordTrial(trial, { responsePosition: 0, onsetMs: 500.5, responseMs: 1210.25 }), { committedAtMs: 1215, frameDelayMs: 16.7, pointerType: 'touch' })
    appendResearchTrial(session, recordTrial({ ...trial, id: 'color-1-2', index: 2 }, { responsePosition: 3, onsetMs: 1800, responseMs: 2400, technicalFlags: ['blur', 'resize'] }), { committedAtMs: 2404 })
    appendResearchTrial(session, recordTrial({ ...trial, id: 'simple-1', blockId: 'simple', kind: 'simple', rule: null, condition: 'simple', sampleColor: null, sampleFigure: null, sampleBackground: null, distractorPosition: null, backgroundPosition: null }, { responsePosition: null, onsetMs: 3000, responseMs: null }))
    appendResearchEvent(session, { type: 'block-paused', atMs: 3100, reason: 'blur', blockId: 'simple', trialId: 'simple-1' })
    completeResearchSession(session, 'interrupted')

    const expected = JSON.parse(researchJson(session))
    expect(parseResearchCsv(researchCsv(session))).toEqual(expected)
    expect(parseResearchFile(researchCsv(session))).toEqual(expected)
    expect(parseResearchFile(researchJson(session))).toEqual(expected)
    expect(expected.recordedTrials).toHaveLength(3)
    expect(expected.colorCheck).toMatchObject({ passed: false, overridden: true })
  })

  it('refuses files that are not sessions of this version', () => {
    expect(() => parseResearchFile('nome,idade\r\nAna,70\r\n')).toThrow('não contém uma sessão')
    expect(() => parseResearchFile('{"itens": []}')).toThrow('não contém uma sessão')
    expect(() => parseResearchFile('{ quebrado')).toThrow('não contém uma sessão')
    const old = { ...JSON.parse(researchJson(createResearchSession({ plan, version: 'pilot-1' }))), schemaVersion: 2 }
    expect(() => parseResearchFile(JSON.stringify(old))).toThrow('esquema 2')
    const session = createResearchSession({ plan, version: 'pilot-1' })
    expect(() => parseResearchCsv(researchCsv(session).replace(/^(\uFEFF[^\r]*\r\n)\d,/, '$12,'))).toThrow('esquema 2')
  })

  it('opens files of protocol 2.0, which had no background colour', () => {
    const session = createResearchSession({ plan, version: '2.0.0-pilot' })
    appendResearchTrial(session, recordTrial(trial, { responsePosition: 3, onsetMs: 100, responseMs: 900 }))
    appendResearchTrial(session, recordTrial({ ...trial, id: 'simple-1', blockId: 'simple', kind: 'simple', rule: null, condition: 'simple', sampleColor: null, sampleFigure: null, sampleBackground: null, distractorPosition: null, backgroundPosition: null }, { responsePosition: 0, onsetMs: 1500, responseMs: 1900 }))
    const old = JSON.parse(researchJson(session))
    old.schemaVersion = 3
    delete old.figureSet
    for (const record of old.recordedTrials) {
      delete record.sampleBackground
      delete record.backgroundPosition
    }
    const fromJson = parseResearchFile(JSON.stringify(old))
    expect(fromJson).toMatchObject({ schemaVersion: 3, figureSet: null })
    expect(fromJson.recordedTrials.map((record) => [record.sampleBackground, record.backgroundPosition])).toEqual([['white', null], [null, null]])

    const header = researchCsv(session).split('\r\n')[0]!.replace(/^\uFEFF/, '').split(',')
    const drop = ['figure_set', 'sample_background', 'background_position'].map((name) => header.indexOf(name))
    const oldCsv = researchCsv(session).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean).map((line, index) => {
      // No value of this session has a comma, so a plain split is enough here.
      const cells = line.split(',').filter((_, column) => !drop.includes(column))
      if (index > 0) cells[0] = '3'
      return cells.join(',')
    }).join('\r\n')
    const fromCsv = parseResearchCsv(oldCsv)
    expect(fromCsv).toMatchObject({ schemaVersion: 3, figureSet: null })
    expect(fromCsv.recordedTrials.map((record) => [record.outcome, record.sampleBackground, record.backgroundPosition])).toEqual([
      ['distractor-error', 'white', null],
      ['correct', null, null],
    ])
  })
})
