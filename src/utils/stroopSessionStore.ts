import type { ResearchSession } from './stroopResearchData'

// Research sessions kept on this device until the examiner exports and deletes them.
// IndexedDB holds many sessions, but a browser can still clear it (private windows,
// removal of site data, a long time without use), so this is a place to collect
// sessions between exports and not an archive.
export interface StoredSession {
  sessionId: string
  savedAtUtc: string
  exported: boolean
  sent: boolean
  session: ResearchSession
}

export interface SessionStore {
  put(entry: StoredSession): Promise<void>
  list(): Promise<StoredSession[]>
  remove(sessionId: string): Promise<void>
  clear(): Promise<void>
}

function byStart(first: StoredSession, second: StoredSession): number {
  return first.session.startedAtUtc.localeCompare(second.session.startedAtUtc)
}

// A copy without proxies or shared references, as the database needs.
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function memoryStore(): SessionStore {
  const entries = new Map<string, StoredSession>()
  return {
    async put(entry) {
      entries.set(entry.sessionId, plain(entry))
    },
    async list() {
      return [...entries.values()].map(plain).sort(byStart)
    },
    async remove(sessionId) {
      entries.delete(sessionId)
    },
    async clear() {
      entries.clear()
    },
  }
}

const DATABASE = 'tarefa-interferencia'
const TABLE = 'sessoes'

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Falha no banco local.'))
  })
}

export function browserStore(): SessionStore | null {
  if (typeof indexedDB === 'undefined') return null
  let database: Promise<IDBDatabase> | null = null
  const open = () => {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(TABLE)) request.result.createObjectStore(TABLE, { keyPath: 'sessionId' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Banco local indisponível.'))
      request.onblocked = () => reject(new Error('Banco local em uso por outra aba.'))
    })
    return database
  }
  const table = async (mode: IDBTransactionMode) => (await open()).transaction(TABLE, mode).objectStore(TABLE)
  return {
    async put(entry) {
      await settled((await table('readwrite')).put(plain(entry)))
    },
    async list() {
      return ((await settled((await table('readonly')).getAll())) as StoredSession[]).sort(byStart)
    },
    async remove(sessionId) {
      await settled((await table('readwrite')).delete(sessionId))
    },
    async clear() {
      await settled((await table('readwrite')).clear())
    },
  }
}

// Stores a finished session. A session stored before keeps its export and upload marks.
export async function storeSession(store: SessionStore, session: ResearchSession, savedAt = new Date()): Promise<StoredSession> {
  const previous = (await store.list()).find((entry) => entry.sessionId === session.sessionId)
  const entry: StoredSession = {
    sessionId: session.sessionId,
    savedAtUtc: savedAt.toISOString(),
    exported: previous?.exported ?? false,
    sent: previous?.sent ?? false,
    session,
  }
  await store.put(entry)
  return entry
}

export async function markSessions(
  store: SessionStore,
  sessionIds: readonly string[],
  marks: Partial<Pick<StoredSession, 'exported' | 'sent'>>,
): Promise<void> {
  for (const entry of await store.list()) {
    if (sessionIds.includes(entry.sessionId)) await store.put({ ...entry, ...marks })
  }
}
