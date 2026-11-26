import { describe, expect, it, vi } from 'vitest'
import { recordTrial, type Trial } from './stroopResearch'
import {
  appendResearchEvent,
  appendResearchTrial,
  captureResearchDevice,
  completeResearchSession,
  createResearchSession,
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
  categoryByPosition: ['meias', 'blusa', 'tenis', 'calca'],
  scenarioOrder: ['neutral', 'wardrobe'],
}

const trial: Trial = {
  id: 'wardrobe-1-1',
  blockId: 'wardrobe-1',
  index: 1,
  kind: 'scored',
  scenario: 'wardrobe',
  condition: 'incongruent',
  category: 'meias',
  stimulusColor: 'amber',
  targetPosition: 0,
  distractorPosition: 3,
  colorsByPosition: ['blue', 'red', 'green', 'amber'],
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
      outcome: 'color-error',
      onsetMs: 100,
      responseMs: 550,
      latencyMs: 450,
      frameDelayMs: 16.7,
      responsePosition: 3,
      colorsByPosition: trial.colorsByPosition,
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
