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

export async function uploadSession(
  session: ResearchSession,
  key: string,
  endpoint: string = UPLOAD_ENDPOINT,
  send: Sender = (address, init) => fetch(address, init),
): Promise<UploadResult> {
  if (!uploadConfigured(endpoint)) return { ok: false, duplicate: false, message: 'O envio para a planilha não está configurado.' }
  if (!key.trim()) return { ok: false, duplicate: false, message: 'Informe a chave do estudo para enviar as sessões.' }
  let answer: { ok?: boolean; duplicate?: boolean; error?: string } | null
  try {
    // Plain text keeps the request simple for the browser; the script reads it as JSON.
    const response = await send(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(uploadPayload(session, key.trim())),
    })
    answer = response.ok ? ((await response.json()) as typeof answer) : null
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
  if (answer?.error === 'key') return { ok: false, duplicate: false, message: 'A planilha recusou a chave do estudo.' }
  return { ok: false, duplicate: false, message: 'A planilha não confirmou o recebimento. A sessão continua guardada neste aparelho.' }
}
