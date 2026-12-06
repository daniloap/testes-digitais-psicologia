import type { ResearchSession } from './stroopResearchData'

// Local safety copy of the research session in progress. The records live only in
// memory until the examiner exports them, so a reload, a closed tab or a browser
// crash would lose the visit. The copy stays in this browser, holds the same
// pseudonymous records as the export and is removed when a new session starts
// or when the examiner discards it.
export const BACKUP_KEY = 'tarefa-interferencia/copia-de-seguranca'

export interface ResearchBackup {
  savedAtUtc: string
  exported: boolean
  session: ResearchSession
}

export type BackupStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function browserStorage(): BackupStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function writeBackup(
  session: ResearchSession,
  exported = false,
  storage: BackupStorage | null = browserStorage(),
): boolean {
  if (!storage) return false
  try {
    const backup: ResearchBackup = { savedAtUtc: new Date().toISOString(), exported, session }
    storage.setItem(BACKUP_KEY, JSON.stringify(backup))
    return true
  } catch {
    return false
  }
}

export function readBackup(storage: BackupStorage | null = browserStorage()): ResearchBackup | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(BACKUP_KEY)
    if (!raw) return null
    const backup = JSON.parse(raw) as Partial<ResearchBackup> | null
    const session = backup?.session
    if (
      !backup ||
      typeof backup.savedAtUtc !== 'string' ||
      !session ||
      typeof session.sessionId !== 'string' ||
      typeof session.participantCode !== 'string' ||
      !Array.isArray(session.recordedTrials) ||
      !Array.isArray(session.events)
    ) {
      return null
    }
    return { savedAtUtc: backup.savedAtUtc, exported: backup.exported === true, session }
  } catch {
    return null
  }
}

export function clearBackup(storage: BackupStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(BACKUP_KEY)
  } catch {
    // Storage is unavailable: there is nothing to remove.
  }
}
