import { describe, expect, it } from 'vitest'
import { sessionSummary, summaryCsv, trialsCsv, uploadPayload } from './stroopDataset'
import { buildSessionReport } from './stroopReport'
import { parseResearchCsv, researchCsv, researchJson } from './stroopResearchData'
import { device, runSession } from './stroopSessionFixture'
import { markSessions, memoryStore, storeSession } from './stroopSessionStore'
import { checkUploadKey, uploadSession } from './stroopUpload'

const first = runSession(Number.POSITIVE_INFINITY, device, 'P-101', 1)
const second = runSession(Number.POSITIVE_INFINITY, device, 'P-102', 2)
const partial = runSession(70, device, 'P-103', 3)

describe('joint tables', () => {
  it('gives every session the same columns, with the indices of its report', () => {
    const complete = sessionSummary(first)
    const names = complete.map(([name]) => name)
    expect(new Set(names).size).toBe(names.length)
    expect(sessionSummary(partial).map(([name]) => name)).toEqual(names)
    const value = (session: typeof first, name: string) => sessionSummary(session).find(([column]) => column === name)![1]
    const report = buildSessionReport(first)
    const interference = report.contrasts.find((contrast) => contrast.id === 'interference-figure')!
    expect(value(first, 'participant_code')).toBe('P-101')
    expect(value(first, 'figure_set')).toBe(1)
    expect(value(first, 'trials_recorded')).toBe(260)
    expect(value(first, 'interference_figure_pct')).toBeCloseTo(interference.percent!, 2)
    expect(value(first, 'interference_figure_ci_low_pct')).toBeCloseTo(interference.lowPercent!, 2)
    expect(value(first, 'figure_incongruent_median_ms')).toBe(report.cells.find((cell) => cell.key === 'figure-incongruent')!.medianMs)
    expect(value(first, 'errors_switching_other_dimension')).toBe(report.errors.find((row) => row.key === 'switching')!.distractorErrors)
    // An interrupted session keeps its columns, with nothing where a step was not applied.
    expect(value(partial, 'status')).toBe('interrupted')
    expect(value(partial, 'switch_cost_pct')).toBeNull()
    expect(value(partial, 'switching_switch_median_ms')).toBeNull()
  })

  it('stacks the sessions in one summary and in one table of trials', () => {
    const summary = summaryCsv([first, second, partial]).replace(/^﻿/, '').trimEnd().split('\r\n')
    expect(summary).toHaveLength(4)
    expect(summary[0]!.split(',')[0]).toBe('schema_version')
    expect(summary.map((line) => line.split(',').length)).toEqual(Array(4).fill(summary[0]!.split(',').length))

    const lines = (text: string) => text.replace(/^﻿/, '').trimEnd().split('\r\n')
    const joint = lines(trialsCsv([first, second]))
    expect(joint).toHaveLength(lines(researchCsv(first)).length + lines(researchCsv(second)).length - 1)
    expect(trialsCsv([first])).toBe(researchCsv(first))
    // The part of each session can be read back as that session.
    const header = joint[0]!
    const own = joint.filter((line) => line.includes(second.sessionId))
    expect(parseResearchCsv([header, ...own].join('\r\n'))).toEqual(JSON.parse(researchJson(second)))
    expect(summaryCsv([])).toBe('﻿\r\n')
  })
})

describe('sessions kept on the device', () => {
  it('keeps the sessions in order and remembers what was exported or sent', async () => {
    const store = memoryStore()
    await storeSession(store, second)
    await storeSession(store, first)
    expect((await store.list()).map((entry) => entry.sessionId).sort()).toEqual([first.sessionId, second.sessionId].sort())
    expect((await store.list()).every((entry) => !entry.exported && !entry.sent)).toBe(true)

    await markSessions(store, [first.sessionId], { exported: true })
    await markSessions(store, [first.sessionId], { sent: true })
    await storeSession(store, first)
    const kept = (await store.list()).find((entry) => entry.sessionId === first.sessionId)!
    expect(kept).toMatchObject({ exported: true, sent: true })
    expect(kept.session).toEqual(JSON.parse(researchJson(first)))

    await store.remove(first.sessionId)
    expect((await store.list()).map((entry) => entry.sessionId)).toEqual([second.sessionId])
    await store.clear()
    expect(await store.list()).toEqual([])
  })
})

describe('upload to the spreadsheet', () => {
  const answer = (body: unknown, ok = true) => async () => ({ ok, json: async () => body })

  it('sends one session with its summary and its trials', async () => {
    const payload = uploadPayload(first, 'CHAVE')
    expect(payload).toMatchObject({ key: 'CHAVE', schema: 4, sessionId: first.sessionId })
    expect(payload.summary).toHaveLength(payload.summaryHeader.length)
    expect(payload.trials).toHaveLength(first.recordedTrials.length + first.events.length)
    expect(payload.trials.every((row) => row.length === payload.trialsHeader.length)).toBe(true)
    expect([...payload.summary, ...payload.trials.flat()].every((value) => value !== null && value !== undefined)).toBe(true)

    let sent: { address: string; init: RequestInit } | null = null
    const result = await uploadSession(first, ' CHAVE ', 'https://exemplo.test/exec', async (address, init) => {
      sent = { address, init }
      return { ok: true, json: async () => ({ ok: true, stored: 300 }) }
    })
    expect(result).toEqual({ ok: true, duplicate: false, message: 'Sessão recebida pela planilha.' })
    expect(sent!.address).toBe('https://exemplo.test/exec')
    expect(sent!.init.method).toBe('POST')
    expect(JSON.parse(sent!.init.body as string)).toMatchObject({ key: 'CHAVE', sessionId: first.sessionId })
  })

  it('reports what the spreadsheet answered', async () => {
    const address = 'https://exemplo.test/exec'
    expect(await uploadSession(first, 'K', address, answer({ ok: true, duplicate: true }))).toMatchObject({ ok: true, duplicate: true })
    expect((await uploadSession(first, 'K', address, answer({ ok: false, error: 'key' }))).message).toContain('recusou a chave')
    expect((await uploadSession(first, 'K', address, answer({ ok: false, error: 'Exception' }))).ok).toBe(false)
    expect((await uploadSession(first, 'K', address, answer(null, false))).ok).toBe(false)
    expect((await uploadSession(first, 'K', address, async () => { throw new Error('offline') })).message).toContain('Sem conexão')
    expect((await uploadSession(first, '', address, answer({ ok: true }))).message).toContain('chave do estudo')
    expect((await uploadSession(first, 'K', '', answer({ ok: true }))).message).toContain('não está configurado')
    expect((await uploadSession(first, 'K', address, answer({ ok: false, error: 'full' }))).message).toContain('está cheia')
    expect((await uploadSession(first, 'K', address, answer('texto'))).ok).toBe(false)
  })

  it('checks the key with the spreadsheet without sending a session', async () => {
    const address = 'https://exemplo.test/exec'
    let body: unknown = null
    const accepted = await checkUploadKey(' abcd-efgh ', address, async (_, init) => {
      body = JSON.parse(init.body as string)
      return { ok: true, json: async () => ({ ok: true, checked: true }) }
    })
    expect(accepted).toBe('accepted')
    expect(body).toEqual({ action: 'check', key: 'abcd-efgh' })
    expect(await checkUploadKey('K', address, answer({ ok: false, error: 'key' }))).toBe('refused')
    // Anything else leaves the key unchecked: an older script, a failure or no connection.
    expect(await checkUploadKey('K', address, answer({ ok: false, error: 'format' }))).toBe('unreachable')
    expect(await checkUploadKey('K', address, answer({ ok: true }))).toBe('unreachable')
    expect(await checkUploadKey('K', address, answer(null, false))).toBe('unreachable')
    expect(await checkUploadKey('K', address, async () => { throw new Error('offline') })).toBe('unreachable')
    expect(await checkUploadKey('K', '', answer({ ok: true, checked: true }))).toBe('unreachable')
    expect(await checkUploadKey('  ', address, answer({ ok: true, checked: true }))).toBe('unreachable')
  })
})
