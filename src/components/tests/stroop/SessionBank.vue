<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { summaryCsv, trialsCsv } from '@/utils/stroopDataset'
import { downloadBlob, type ResearchSession } from '@/utils/stroopResearchData'
import { markSessions, type SessionStore, type StoredSession } from '@/utils/stroopSessionStore'
import { checkUploadKey, readUploadKey, saveUploadKey, uploadConfigured, uploadSession } from '@/utils/stroopUpload'

// The sessions kept on this device: list, joint exports, removal and upload to the sheet.
const props = defineProps<{ store: SessionStore | null; version: number }>()
const emit = defineEmits<{ open: [session: ResearchSession] }>()

const entries = shallowRef<StoredSession[]>([])
const status = ref('')
const uploadKey = ref(readUploadKey())
const sending = ref(false)
const checking = ref(false)
const canUpload = uploadConfigured()

const pending = computed(() => entries.value.filter((entry) => !entry.exported && !entry.sent).length)
const unsent = computed(() => entries.value.filter((entry) => !entry.sent).length)
const overview = computed(() => {
  const total = entries.value.length
  if (total === 0) return 'Nenhuma sessão guardada. As sessões de aplicação entram aqui ao terminar. As de demonstração não são guardadas.'
  const count = total === 1 ? '1 sessão guardada.' : `${total} sessões guardadas.`
  return pending.value > 0 ? `${count} ${pending.value} ainda sem exportação nem envio.` : count
})

const statusNames: Record<ResearchSession['status'], string> = {
  completed: 'concluída',
  interrupted: 'interrompida',
  'training-failed': 'treino abaixo do critério',
  'in-progress': 'em andamento',
}
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function describe(entry: StoredSession): string {
  const { session } = entry
  const started = new Date(session.startedAtUtc)
  return [
    session.sessionKind === 'initial' ? 'sessão inicial' : 'reteste',
    Number.isNaN(started.getTime()) ? session.startedAtUtc : dateFormat.format(started),
    statusNames[session.status],
    entry.sent ? 'enviada' : entry.exported ? 'exportada' : 'pendente',
  ].join(', ')
}

async function load() {
  try {
    entries.value = props.store ? await props.store.list() : []
  } catch {
    status.value = 'Não foi possível ler as sessões guardadas neste aparelho.'
  }
}

watch(() => props.version, load, { immediate: true })

function stamp(): string {
  const now = new Date()
  const two = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`
}

function save(body: string, name: string) {
  downloadBlob(new Blob([body], { type: 'text/csv;charset=utf-8' }), `interferencia-${name}-${stamp()}.csv`)
}

async function exportTrials() {
  if (!props.store) return
  const sessions = entries.value.map((entry) => entry.session)
  try {
    save(trialsCsv(sessions), 'tentativas')
    await markSessions(props.store, sessions.map((session) => session.sessionId), { exported: true })
    await load()
    status.value = 'Exportação das tentativas solicitada. Confira o arquivo na pasta de downloads.'
  } catch {
    status.value = 'O navegador não iniciou o download. Tente novamente.'
  }
}

function exportSummary() {
  try {
    save(summaryCsv(entries.value.map((entry) => entry.session)), 'resumo')
    status.value = 'Exportação do resumo solicitada. Confira o arquivo na pasta de downloads.'
  } catch {
    status.value = 'O navegador não iniciou o download. Tente novamente.'
  }
}

async function remove(entry: StoredSession) {
  if (!props.store) return
  const unsaved = !entry.exported && !entry.sent ? ' Ela ainda não foi exportada nem enviada.' : ''
  if (!window.confirm(`Apagar deste aparelho a sessão de ${entry.session.participantCode}?${unsaved} A ação não pode ser desfeita.`)) return
  await props.store.remove(entry.sessionId)
  await load()
  status.value = 'Sessão apagada deste aparelho.'
}

async function clearAll() {
  if (!props.store) return
  const total = entries.value.length
  const unsaved = pending.value > 0 ? ` ${pending.value} ainda não foram exportadas nem enviadas.` : ''
  if (!window.confirm(`Apagar deste aparelho as ${total} sessões guardadas?${unsaved} A ação não pode ser desfeita.`)) return
  await props.store.clear()
  await load()
  status.value = 'Sessões apagadas deste aparelho.'
}

// The key is checked with the spreadsheet before it is kept: a typing mistake shows up
// here, and not at the end of the first session.
async function saveKey() {
  if (checking.value) return
  const typed = uploadKey.value.trim()
  const refusedByBrowser = 'Este navegador não permite guardar a chave.'
  if (!typed) {
    status.value = saveUploadKey('') ? 'Chave removida. As sessões não serão enviadas.' : refusedByBrowser
    return
  }
  checking.value = true
  status.value = 'Conferindo a chave com a planilha.'
  const answer = await checkUploadKey(typed)
  checking.value = false
  if (answer === 'refused') {
    status.value = 'A planilha recusou esta chave, que não foi guardada. Confira a digitação.'
    return
  }
  if (!saveUploadKey(typed)) {
    status.value = refusedByBrowser
    return
  }
  status.value = answer === 'accepted'
    ? 'Chave conferida com a planilha e guardada neste aparelho.'
    : 'Sem resposta da planilha. A chave foi guardada sem conferência.'
}

async function sendPending() {
  if (!props.store || sending.value) return
  sending.value = true
  let sent = 0
  let failure = ''
  try {
    for (const entry of entries.value.filter((item) => !item.sent)) {
      const result = await uploadSession(entry.session, uploadKey.value)
      if (!result.ok) {
        failure = result.message
        break
      }
      await markSessions(props.store, [entry.sessionId], { sent: true })
      sent += 1
    }
  } finally {
    sending.value = false
    await load()
  }
  const done = sent === 1 ? '1 sessão enviada.' : `${sent} sessões enviadas.`
  status.value = failure ? `${done} ${failure}` : done
}
</script>

<template>
  <div class="bank">
    <h2>Sessões guardadas neste aparelho</h2>
    <p v-if="!store" class="note">Este navegador não permite guardar as sessões. Exporte cada sessão ao final da aplicação.</p>
    <template v-else>
      <p class="note">{{ overview }}</p>
      <ul v-if="entries.length" class="sessions">
        <li v-for="entry in entries" :key="entry.sessionId">
          <p><strong>{{ entry.session.participantCode }}</strong><span>{{ describe(entry) }}</span></p>
          <div>
            <button type="button" class="button quiet" @click="emit('open', entry.session)">Relatório</button>
            <button type="button" class="button quiet" @click="remove(entry)">Apagar</button>
          </div>
        </li>
      </ul>
      <div v-if="entries.length" class="actions">
        <button type="button" class="button primary" @click="exportTrials">Exportar tentativas (CSV)</button>
        <button type="button" class="button" @click="exportSummary">Exportar resumo (CSV)</button>
        <button type="button" class="button quiet" @click="clearAll">Apagar todas</button>
      </div>
      <p v-if="entries.length" class="note">Tentativas: uma linha por tentativa, de todas as sessões. Resumo: uma linha por sessão, com os índices do relatório. O navegador pode apagar estes dados se o aparelho ficar muito tempo sem uso, por isso exporte ao fim de cada dia de coleta.</p>
      <form v-if="canUpload" class="upload" @submit.prevent="saveKey">
        <label for="upload-key">Chave do estudo, para envio à planilha</label>
        <div>
          <input id="upload-key" v-model="uploadKey" type="text" maxlength="40" autocomplete="off" spellcheck="false" autocapitalize="characters" />
          <button type="submit" class="button" :disabled="checking">{{ checking ? 'Conferindo' : 'Guardar chave' }}</button>
          <button v-if="unsent > 0" type="button" class="button" :disabled="sending" @click="sendPending">
            {{ sending ? 'Enviando' : `Enviar pendentes (${unsent})` }}
          </button>
        </div>
      </form>
      <p v-if="status" class="note" role="status">{{ status }}</p>
    </template>
  </div>
</template>

<style scoped>
.bank { color: var(--text); }
h2 { color: var(--text); font-size: 1.15rem; letter-spacing: -.01em; margin: 0 0 8px; text-align: left; }
.note { color: var(--muted); font-size: .9rem; line-height: 1.5; margin: 0 0 12px; }
.sessions { list-style: none; margin: 0 0 16px; padding: 0; border-top: 1px solid var(--stroke); }
.sessions li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 16px;
  padding: 8px 0;
  border-bottom: 1px solid var(--stroke);
}
.sessions p { margin: 0; line-height: 1.4; }
.sessions strong { margin-right: 10px; }
.sessions span { color: var(--muted); font-size: .9rem; }
.sessions div { display: flex; gap: 4px; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
.button {
  min-height: 44px;
  padding: 10px 16px;
  border: 1px solid #879d98;
  border-radius: 9px;
  background: #fff;
  color: var(--accent);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.button:hover { background: #e9f0eb; }
.button.primary { border-color: transparent; background: var(--accent); color: #fff; }
.button.primary:hover { background: #0d494a; }
.button.quiet { border-color: transparent; background: transparent; }
.button.quiet:hover { background: #e9f0eb; }
.button:disabled { opacity: .6; cursor: default; }
.button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.upload { margin: 6px 0 12px; padding-top: 14px; border-top: 1px solid var(--stroke); }
.upload label { display: block; font-weight: 650; margin-bottom: 6px; }
.upload div { display: flex; flex-wrap: wrap; gap: 10px; }
.upload input {
  flex: 1 1 180px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid #879d98;
  border-radius: 9px;
  background: #fff;
  color: var(--text);
  font: inherit;
}
</style>
