import { UPLOAD_ENDPOINT } from '@/config/research'
import { uploadPayload } from './stroopDataset'
import type { ResearchSession } from './stroopResearchData'

// Sends a session to the spreadsheet of the study. The address is public, so the script
// only accepts sessions that carry the study key, typed once on each device.
export const UPLOAD_KEY_STORAGE = 'tarefa-interferencia/chave-de-envio'

export interface UploadResult {
  ok: boolean
  duplicate: boolean
  message: string
}

export function uploadConfigured(endpoint: string = UPLOAD_ENDPOINT): boolean {
  return endpoint.trim() !== ''
}

export function readUploadKey(): string {
  try {
    return window.localStorage.getItem(UPLOAD_KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

export function saveUploadKey(key: string): boolean {
  try {
    if (key.trim()) window.localStorage.setItem(UPLOAD_KEY_STORAGE, key.trim())
    else window.localStorage.removeItem(UPLOAD_KEY_STORAGE)
    return true
  } catch {
    return false
  }
}

type Sender = (address: string, init: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>

interface ScriptAnswer {
  ok?: boolean
  duplicate?: boolean
  checked?: boolean
  error?: string
}

// One request to the script. Plain text keeps the request simple for the browser; the
// script reads it as JSON. Returns null when the script did not answer in its own format.
async function ask(endpoint: string, body: unknown, send: Sender): Promise<ScriptAnswer | null> {
  const response = await send(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  })
  if (!response.ok) return null
  const answer = await response.json()
  return typeof answer === 'object' && answer !== null ? (answer as ScriptAnswer) : null
}

const defaultSender: Sender = (address, init) => fetch(address, init)

export type KeyCheck = 'accepted' | 'refused' | 'unreachable'

// Asks the spreadsheet whether the key typed on this device is the key of the study. No
// session travels with the question.
export async function checkUploadKey(
  key: string,
  endpoint: string = UPLOAD_ENDPOINT,
  send: Sender = defaultSender,
): Promise<KeyCheck> {
  if (!uploadConfigured(endpoint) || !key.trim()) return 'unreachable'
  try {
    const answer = await ask(endpoint, { action: 'check', key: key.trim() }, send)
    if (answer?.ok === true && answer.checked === true) return 'accepted'
    return answer?.ok === false && answer.error === 'key' ? 'refused' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}

export async function uploadSession(
  session: ResearchSession,
  key: string,
  endpoint: string = UPLOAD_ENDPOINT,
  send: Sender = defaultSender,
): Promise<UploadResult> {
  if (!uploadConfigured(endpoint)) return { ok: false, duplicate: false, message: 'O envio para a planilha não está configurado.' }
  if (!key.trim()) return { ok: false, duplicate: false, message: 'Informe a chave do estudo para enviar as sessões.' }
  let answer: ScriptAnswer | null
  try {
    answer = await ask(endpoint, uploadPayload(session, key.trim()), send)
  } catch {
    return { ok: false, duplicate: false, message: 'Sem conexão com a planilha. A sessão continua guardada neste aparelho.' }
  }
  if (answer?.ok) {
    return {
      ok: true,
      duplicate: answer.duplicate === true,
      message: answer.duplicate ? 'A planilha já tinha esta sessão.' : 'Sessão recebida pela planilha.',
    }
  }
  if (answer?.error === 'key') return { ok: false, duplicate: false, message: 'A planilha recusou a chave do estudo. A sessão continua guardada neste aparelho.' }
  if (answer?.error === 'full') return { ok: false, duplicate: false, message: 'A planilha do estudo está cheia. A sessão continua guardada neste aparelho.' }
  return { ok: false, duplicate: false, message: 'A planilha não confirmou o recebimento. A sessão continua guardada neste aparelho.' }
}
