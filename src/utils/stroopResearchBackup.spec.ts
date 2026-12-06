import { describe, expect, it } from 'vitest'
import { BACKUP_KEY, clearBackup, readBackup, writeBackup, type BackupStorage } from './stroopResearchBackup'
import { appendResearchEvent, createResearchSession } from './stroopResearchData'

function memoryStorage(): BackupStorage & { values: Map<string, string> } {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

function newSession() {
  return createResearchSession({
    plan: {
      participantCode: 'P-038',
      allocationNumber: 38,
      sessionKind: 'initial',
      list: 'B',
      seed: 30712,
      colorByPosition: ['blue', 'red', 'green', 'amber'],
      figureByPosition: ['f07', 'f05', 'f08', 'f06'],
      figureSet: 2,
      ruleOrder: ['color', 'figure'],
    },
    version: 'pilot-1',
  })
}

describe('research session backup', () => {
  it('restores the latest copy of the session, with its export state', () => {
    const storage = memoryStorage()
    const session = newSession()
    expect(readBackup(storage)).toBeNull()

    expect(writeBackup(session, false, storage)).toBe(true)
    appendResearchEvent(session, { type: 'block-started', atMs: 10, blockId: 'simple' })
    expect(writeBackup(session, false, storage)).toBe(true)

    const backup = readBackup(storage)
    expect(backup?.exported).toBe(false)
    expect(backup?.session).toEqual(JSON.parse(JSON.stringify(session)))
    expect(backup?.session.events.map(({ type }) => type)).toEqual(['session-started', 'block-started'])
    expect(Number.isNaN(Date.parse(backup!.savedAtUtc))).toBe(false)

    writeBackup(session, true, storage)
    expect(readBackup(storage)?.exported).toBe(true)

    clearBackup(storage)
    expect(readBackup(storage)).toBeNull()
  })

  it('ignores damaged copies and reports storage that refuses the write', () => {
    const storage = memoryStorage()
    storage.values.set(BACKUP_KEY, '{"savedAtUtc":')
    expect(readBackup(storage)).toBeNull()
    storage.values.set(BACKUP_KEY, JSON.stringify({ savedAtUtc: '2026-12-05T18:30:00.000Z', session: { sessionId: 'x' } }))
    expect(readBackup(storage)).toBeNull()

    const refusing: BackupStorage = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
      removeItem: () => { throw new Error('blocked') },
    }
    expect(writeBackup(newSession(), false, refusing)).toBe(false)
    expect(readBackup(refusing)).toBeNull()
    expect(() => clearBackup(refusing)).not.toThrow()
    expect(writeBackup(newSession(), false, null)).toBe(false)
  })
})
