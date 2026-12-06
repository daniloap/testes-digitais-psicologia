import { describe, expect, it } from 'vitest'
import source from '../../apps-script/Codigo.gs?raw'
import { uploadPayload, type UploadPayload } from './stroopDataset'
import { runSession } from './stroopSessionFixture'
import { FakeSheet, installScript } from './stroopSheetFake'

// The script of the study spreadsheet, run against a spreadsheet kept in memory with the
// sessions exactly as the application sends them.
describe('spreadsheet script', () => {
  const first = runSession()
  const second = runSession(Number.POSITIVE_INFINITY, undefined, 'P-778', 4)
  const KEY_FORMAT = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/

  function configured(options = {}) {
    const script = installScript(source, options)
    script.run('configurar')
    return script
  }
  // The body crosses the network as text.
  const sent = (payload: UploadPayload) => JSON.parse(JSON.stringify(payload)) as UploadPayload

  it('asks only for the spreadsheet it is installed in', () => {
    expect(source).toContain('@OnlyCurrentDoc')
    expect(source).not.toMatch(/openBy(Id|Url)|DriveApp|UrlFetchApp|MailApp|GmailApp|ScriptApp/)
  })

  it('creates the study key without printing it', () => {
    const script = installScript(source)
    expect(script.key()).toBeNull()
    script.run('configurar')
    const key = script.key()!
    expect(key).toMatch(KEY_FORMAT)
    script.run('configurar')
    expect(script.key()).toBe(key)
    expect(script.logs).toHaveLength(2)
    expect(script.logs[0]).toContain('Chave do estudo criada.')
    expect(script.logs[1]).toContain('já existia')

    script.run('trocarChave')
    const changed = script.key()!
    expect(changed).toMatch(KEY_FORMAT)
    expect(changed).not.toBe(key)
    expect(script.logs.join(' ')).not.toContain(key)
    expect(script.logs.join(' ')).not.toContain(changed)
    expect(script.post({ action: 'check', key })).toEqual({ ok: false, error: 'key' })

    // Only the menu of the spreadsheet shows the value.
    script.run('onOpen')
    expect(script.menu).toEqual([['Mostrar chave do estudo', 'mostrarChave'], ['Testar a gravação', 'testarPeloMenu']])
    script.run('mostrarChave')
    expect(script.alerts).toHaveLength(1)
    expect(script.alerts[0]).toContain(changed)
    expect(new Set(Array.from({ length: 40 }, () => { script.run('trocarChave'); return script.key() })).size).toBe(40)
  })

  it('answers only to the study key', () => {
    const empty = installScript(source)
    expect(empty.get()).toEqual({ ok: true, service: 'tarefa-interferencia' })
    for (const key of ['', undefined, null, 'QUALQUER']) expect(empty.post({ action: 'check', key })).toEqual({ ok: false, error: 'key' })

    const script = configured()
    const key = script.key()!
    expect(script.post({ action: 'check', key: 'CHAVE-ERRADA' })).toEqual({ ok: false, error: 'key' })
    expect(script.post({ action: 'check' })).toEqual({ ok: false, error: 'key' })
    expect(script.post(uploadPayload(first, `${key}X`))).toEqual({ ok: false, error: 'key' })
    expect(script.post('isto não é JSON')).toEqual({ ok: false, error: 'format' })
    expect(script.post('null')).toEqual({ ok: false, error: 'key' })
    // Hyphens, spaces and letter case do not matter when the key is typed on a tablet.
    expect(script.post({ action: 'check', key })).toEqual({ ok: true, checked: true })
    expect(script.post({ action: 'check', key: ` ${key.toLowerCase().replace(/-/g, ' ')} ` })).toEqual({ ok: true, checked: true })
    expect(script.spreadsheet.names()).toEqual(['leia-me'])
  })

  it('stores a session sent by the application, once', () => {
    const script = configured()
    const payload = sent(uploadPayload(first, script.key()!))
    expect(script.post(payload)).toEqual({ ok: true, stored: payload.trials.length })
    expect(script.spreadsheet.names()).toEqual(['leia-me', 'tentativas_e4', 'sessoes_e4'])

    const trials = script.spreadsheet.getSheetByName('tentativas_e4')!
    expect(trials.rows[0]).toEqual(payload.trialsHeader)
    // Text stays text, numbers stay numbers and empty cells stay empty.
    expect(trials.data()).toEqual(payload.trials)
    expect([trials.getMaxRows(), trials.getMaxColumns()]).toEqual([payload.trials.length + 1, payload.trialsHeader.length])
    expect(trials.frozen).toBe(1)

    const sessions = script.spreadsheet.getSheetByName('sessoes_e4')!
    expect(sessions.rows[0]).toEqual([...payload.summaryHeader, 'received_at'])
    expect(sessions.data()).toHaveLength(1)
    expect(sessions.data()[0]!.slice(0, -1)).toEqual(payload.summary)
    expect(sessions.data()[0]!.slice(-1)[0]).toBeInstanceOf(Date)

    expect(script.post(payload)).toEqual({ ok: true, duplicate: true })
    expect(trials.data()).toHaveLength(payload.trials.length)
    expect(sessions.data()).toHaveLength(1)

    const other = sent(uploadPayload(second, script.key()!))
    expect(script.post(other)).toEqual({ ok: true, stored: other.trials.length })
    expect(trials.data()).toEqual([...payload.trials, ...other.trials])
    expect(sessions.data().map((row) => row[payload.summaryHeader.indexOf('session_id')])).toEqual([first.sessionId, second.sessionId])
    expect(trials.getMaxRows()).toBe(payload.trials.length + other.trials.length + 1)
  })

  it('keeps one copy of the trials when an upload is repeated after a failure', () => {
    const script = configured()
    const payload = sent(uploadPayload(first, script.key()!))
    const other = sent(uploadPayload(second, script.key()!))
    // The sheet of sessions exists, and the next row written to it fails.
    expect(script.post(other).ok).toBe(true)
    const trials = script.spreadsheet.getSheetByName('tentativas_e4')!
    const sessions = script.spreadsheet.getSheetByName('sessoes_e4')!
    sessions.failingAppends = 1
    const failed = script.post(payload)
    expect(failed.ok).toBe(false)
    expect(failed.error).toContain('Service Spreadsheets failed')
    expect(trials.data()).toHaveLength(other.trials.length + payload.trials.length)
    expect(sessions.data()).toHaveLength(1)

    // Same session again: the rows left at the end are replaced.
    expect(script.post(payload)).toEqual({ ok: true, stored: payload.trials.length })
    expect(trials.data()).toEqual([...other.trials, ...payload.trials])
    expect(sessions.data()).toHaveLength(2)

    // Rows left in the middle of the sheet: another session arrived before the repetition.
    const again = configured()
    const key = again.key()!
    const withKey = (source: UploadPayload) => ({ ...source, key })
    expect(again.post(withKey(other)).ok).toBe(true)
    const sheet = again.spreadsheet.getSheetByName('tentativas_e4')!
    again.spreadsheet.getSheetByName('sessoes_e4')!.failingAppends = 1
    expect(again.post(withKey(payload)).ok).toBe(false)
    const third = sent(uploadPayload(runSession(Number.POSITIVE_INFINITY, undefined, 'P-779', 5), key))
    expect(again.post(third).ok).toBe(true)
    expect(sheet.data()).toHaveLength(other.trials.length + payload.trials.length + third.trials.length)
    expect(again.post(withKey(payload))).toEqual({ ok: true, stored: payload.trials.length })
    expect(sheet.data()).toEqual([...other.trials, ...third.trials, ...payload.trials])
    expect(sheet.getMaxRows()).toBe(sheet.data().length + 1)
  })

  it('uses another sheet when the columns change and still recognises a received session', () => {
    const script = configured()
    const payload = sent(uploadPayload(first, script.key()!))
    expect(script.post(payload).ok).toBe(true)
    const wider = sent(uploadPayload(second, script.key()!))
    wider.summaryHeader.push('extra')
    wider.summary.push(1)
    expect(script.post(wider)).toEqual({ ok: true, stored: wider.trials.length })
    expect(script.spreadsheet.names()).toEqual(['leia-me', 'tentativas_e4', 'sessoes_e4', 'sessoes_e4_2'])
    const repeated = { ...payload, summaryHeader: [...payload.summaryHeader, 'extra'], summary: [...payload.summary, 2] }
    expect(script.post(repeated)).toEqual({ ok: true, duplicate: true })
    // The session kept in the second sheet is recognised when it comes back with the first columns.
    expect(script.post(sent(uploadPayload(second, script.key()!)))).toEqual({ ok: true, duplicate: true })
    expect(script.spreadsheet.getSheetByName('sessoes_e4')!.data()).toHaveLength(1)
    expect(script.spreadsheet.getSheetByName('sessoes_e4_2')!.data()).toHaveLength(1)
    expect(script.spreadsheet.getSheetByName('tentativas_e4')!.data()).toHaveLength(payload.trials.length + wider.trials.length)
    // Records of another schema go to their own sheets.
    expect(script.post({ ...payload, schema: 5 })).toEqual({ ok: true, stored: payload.trials.length })
    expect(script.spreadsheet.names().slice(-2)).toEqual(['tentativas_e5', 'sessoes_e5'])
  })

  it('refuses malformed uploads and a full spreadsheet', () => {
    const script = configured()
    const payload = sent(uploadPayload(first, script.key()!))
    const broken: Array<Partial<Record<keyof UploadPayload, unknown>>> = [
      { schema: 0 },
      { schema: '4' },
      { sessionId: '' },
      { summary: payload.summary.slice(1) },
      { trials: [payload.trials[0]!.slice(1)] },
      { trials: [[...payload.trials[0]!.slice(1), null]] },
      { trialsHeader: [] },
      { trials: 'x' },
    ]
    for (const change of broken) expect(script.post({ ...payload, ...change }), JSON.stringify(change).slice(0, 60)).toEqual({ ok: false, error: 'format' })
    expect(script.spreadsheet.names()).toEqual(['leia-me'])

    // A sheet close to the limit of ten million cells.
    const large = new FakeSheet('outros-dados', {}, 1, 1)
    large.getMaxRows = () => 99000
    large.getMaxColumns = () => 100
    script.spreadsheet.sheets.push(large)
    expect(script.post(payload)).toEqual({ ok: false, error: 'full' })
    expect(script.spreadsheet.names()).toEqual(['leia-me', 'outros-dados'])
  })

  it('checks the writing on the sheet and leaves no test sheet behind', () => {
    const script = configured()
    expect(script.run('testarInstalacao')).toContain('Gravação conferida')
    expect(script.spreadsheet.names()).toEqual(['leia-me'])
    script.run('testarPeloMenu')
    expect(script.alerts.slice(-1)[0]).toContain('Gravação conferida')
    expect(script.logs.join(' ')).not.toContain(script.key()!)

    // A spreadsheet that kept the apostrophe in the text would fail the check.
    const literal = configured({ literalApostrophe: true })
    expect(() => literal.run('testarInstalacao')).toThrow('não devolveu os valores gravados')
    expect(literal.spreadsheet.names()).toEqual(['leia-me'])
    literal.run('testarPeloMenu')
    expect(literal.alerts.slice(-1)[0]).toContain('O teste da gravação falhou.')
  })
})
