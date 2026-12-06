<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import ColorCheck from '@/components/tests/stroop/ColorCheck.vue'
import SessionBank from '@/components/tests/stroop/SessionBank.vue'
import StroopReport from '@/components/tests/stroop/StroopReport.vue'
import StroopTest from '@/components/tests/stroop/StroopTest.vue'
import { buildSessionReport, type SessionReport } from '@/utils/stroopReport'
import {
  PALETTE,
  PROTOCOL_VERSION,
  SWITCHING_TRAINING_CRITERION,
  TRAINING_CRITERION,
  type ColorId,
  type SessionKind,
} from '@/utils/stroopResearch'
import { clearBackup, readBackup, writeBackup } from '@/utils/stroopResearchBackup'
import {
  closeUnloadedSession,
  downloadBlob,
  downloadResearchSession,
  parseResearchFile,
  validateParticipantCode,
  type ResearchMode,
  type ResearchSession,
} from '@/utils/stroopResearchData'
import { browserStore, markSessions, storeSession } from '@/utils/stroopSessionStore'
import { readUploadKey, uploadConfigured, uploadSession } from '@/utils/stroopUpload'
import { useStroopResearch } from '@/utils/useStroopResearch'

const {
  step, plan, session, blockIndex, trialIndex, repeatingTraining, block, activeTrial,
  feedback, pauseReason, finishedStatus, cueRule,
  colorItems, colorResult, colorAttempt, backupFailed,
  startSession, startColorCheck, finishColorCheck, continueAfterColorCheck,
  startBlock, pause, resume, respond, miss, finishSession, markExported, reset,
} = useStroopResearch()

const mode = ref<ResearchMode>('research')
const participantCode = ref('')
const allocation = ref<number | null>(null)
const sessionKind = ref<SessionKind>('initial')
const deviceCode = ref('')
const formError = ref('')
const downloadStatus = ref('')
const confirmStop = ref(false)
const saved = ref(false)
const panelHeading = ref<HTMLElement | null>(null)
const recovered = shallowRef<ResearchSession | null>(null)
const recoveredSavedAt = ref('')
const recoveredExported = ref(false)
const recoveryStatus = ref('')
const opened = shallowRef<ResearchSession | null>(null)
const openedReport = shallowRef<SessionReport | null>(null)
const openError = ref('')
const pdfStatus = ref('')
const buildingPdf = ref(false)
const smallScreen = ref(false)
// Finished research sessions stay in the local database of this device.
const bank = browserStore()
const bankVersion = ref(0)
const stored = ref(false)
const bankNote = ref('')
const recoveredNote = ref('')

const pauses = {
  visibility: 'A página deixou de ficar visível.',
  blur: 'A janela perdeu o foco.',
  resize: 'O tamanho ou a orientação da tela mudou.',
  fullscreen: 'O navegador saiu da tela cheia.',
  interrupted: 'A sessão foi pausada pelo avaliador.',
}
const reviewTitles = {
  completed: 'Sessão concluída',
  interrupted: 'Sessão interrompida',
  'training-failed': 'Critério de treino não atingido',
}
const sectionTitle = computed(() => {
  const current = block.value
  if (!current) return ''
  const sameAs = current.rule === 'color' ? 'mesma cor' : 'mesma figura'
  switch (current.kind) {
    case 'simple': return 'Toque no alvo'
    case 'baseline': return current.rule === 'color' ? 'Só as cores' : 'Só as figuras'
    case 'training': return `${repeatingTraining.value ? 'Repita o treino' : 'Treino'}: ${sameAs}`
    case 'scored': return `Toque na ${sameAs}`
    case 'switching-training': return repeatingTraining.value ? 'Repita o treino da alternância' : 'Treino da alternância'
    case 'switching': return 'Alternância entre cor e figura'
    default: return ''
  }
})
const instruction = computed(() => {
  const current = block.value
  if (!current) return ''
  if (current.kind === 'simple') {
    return 'Quando aparecer um círculo, toque nele uma vez. O círculo pode aparecer em diferentes posições.'
  }
  if (current.kind === 'baseline') {
    return current.rule === 'color'
      ? 'As quatro caixas têm cores. Quando aparecer um quadrado colorido no centro, toque uma vez na caixa da mesma cor.'
      : 'As quatro caixas têm figuras. Quando aparecer uma figura no centro, toque uma vez na caixa que tem a mesma figura.'
  }
  if (current.rule === 'color') {
    return 'Cada caixa tem uma figura colorida. No centro, a figura pode aparecer sobre um fundo de outra cor. Toque uma vez na caixa que tem a mesma cor da figura do centro. O desenho e a cor do fundo não importam.'
  }
  if (current.rule === 'figure') {
    return 'Cada caixa tem uma figura colorida. No centro, a figura pode aparecer sobre um fundo colorido. Toque uma vez na caixa que tem o mesmo desenho da figura do centro. As cores não importam.'
  }
  return 'A regra muda a cada duas figuras. A faixa acima das caixas mostra a regra da vez. Em COR, toque na caixa da mesma cor da figura. Em FIGURA, toque na caixa do mesmo desenho. A cor do fundo nunca importa.'
})
// One line under the panel, to remind the rule during the step.
const reminder = computed(() => {
  const current = block.value
  if (!current) return ''
  if (current.kind === 'simple') return 'Toque no círculo.'
  if (current.kind === 'baseline') return current.rule === 'color' ? 'Toque na caixa da mesma cor.' : 'Toque na caixa da mesma figura.'
  if (current.rule === 'color') return 'Toque na cor da figura. O desenho e o fundo não importam.'
  if (current.rule === 'figure') return 'Toque no desenho da figura. As cores não importam.'
  return 'Siga a faixa: COR ou FIGURA. O fundo nunca importa.'
})
const givesFeedback = computed(() => block.value?.kind === 'training' || block.value?.kind === 'switching-training')
const confirmations = computed(() => step.value === 'review' && !saved.value && !stored.value)
const stepsTotal = computed(() => plan.value?.blocks.length ?? 0)
const colorConfusions = computed(() =>
  (colorResult.value?.confusions ?? []).map((pair) =>
    pair.split('~').map((id) => PALETTE[id as ColorId].label.toLowerCase()).join(' e '),
  ),
)

// The report of the session just finished, or of a file opened from the setup screen.
const report = computed(() =>
  openedReport.value ?? (step.value === 'review' && session.value ? buildSessionReport(session.value) : null),
)
const switchingSkipped = computed(() =>
  step.value === 'review' && Boolean(session.value?.events.some((event) => event.type === 'switching-skipped')),
)

watch(step, async (value) => {
  if (value === 'stimuli' || value === 'colors') return
  await nextTick()
  panelHeading.value?.focus()
})

// A finished research session goes to the local database and, when the study key is on
// this device, to the spreadsheet of the study.
watch(step, async (value) => {
  const current = session.value
  if (value !== 'review' || !current || current.mode !== 'research' || !bank) return
  try {
    await storeSession(bank, current)
    stored.value = true
    clearBackup()
    bankVersion.value += 1
    bankNote.value = 'Sessão guardada neste aparelho.'
    void navigator.storage?.persist?.()
  } catch {
    bankNote.value = 'Não foi possível guardar a sessão neste aparelho. Exporte os registros antes de sair desta tela.'
    return
  }
  const key = readUploadKey()
  if (!uploadConfigured() || !key) return
  const result = await uploadSession(current, key)
  if (result.ok) await markSessions(bank, [current.sessionId], { sent: true })
  bankNote.value = `Sessão guardada neste aparelho. ${result.message}`
  bankVersion.value += 1
})

// A research session left without export (closed tab, reload, crash) comes back from
// the local copy so the examiner can export or discard it before the next visit.
async function loadRecovered() {
  const backup = readBackup()
  if (!backup || backup.exported || backup.session.mode !== 'research') return
  const closed = closeUnloadedSession(backup.session, backup.savedAtUtc)
  if (bank) {
    try {
      await storeSession(bank, closed)
      clearBackup()
      bankVersion.value += 1
      recoveredNote.value = `A sessão de ${closed.participantCode} foi interrompida pelo fechamento da página. Os registros foram recuperados e estão na lista abaixo.`
      return
    } catch {
      // The local database refused the session: the export panel takes over.
    }
  }
  recovered.value = closed
  recoveredSavedAt.value = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(backup.savedAtUtc))
}

function exportRecovered(format: 'json' | 'csv') {
  if (!recovered.value) return
  try {
    downloadResearchSession(recovered.value, format)
    writeBackup(recovered.value, true)
    recoveredExported.value = true
    recoveryStatus.value = `Exportação ${format.toUpperCase()} solicitada. Confira o arquivo na pasta de downloads.`
  } catch {
    recoveryStatus.value = 'O navegador não iniciou o download. Tente novamente.'
  }
}

function discardRecovered() {
  if (!recoveredExported.value && !window.confirm('Descartar os registros desta sessão? A ação não pode ser desfeita.')) return
  clearBackup()
  recovered.value = null
  recoveredExported.value = false
  recoveryStatus.value = ''
}

function submitSetup() {
  formError.value = ''
  if (mode.value === 'research' && recovered.value && !recoveredExported.value) {
    formError.value = 'Exporte ou descarte a sessão anterior antes de iniciar outra aplicação.'
    return
  }
  const order = allocation.value ?? (mode.value === 'demo' ? 1 : null)
  const code = mode.value === 'demo' ? `DEMO-${order}` : participantCode.value.trim().toUpperCase()
  const equipment = mode.value === 'demo' ? '' : deviceCode.value.trim().toUpperCase()
  if (mode.value === 'research' && (navigator.maxTouchPoints < 1)) {
    formError.value = 'Para aplicação, use um dispositivo com tela sensível ao toque. Neste dispositivo, selecione Demonstração.'
    return
  }
  if (!validateParticipantCode(code)) {
    formError.value = 'Digite um código de 3 a 24 caracteres. Use letras, números, hífen ou sublinhado.'
    return
  }
  if (order === null || !Number.isInteger(order) || order < 1 || order > 9999) {
    formError.value = 'Digite um número de alocação entre 1 e 9999.'
    return
  }
  if (equipment && !validateParticipantCode(equipment)) {
    formError.value = 'Use de 3 a 24 caracteres no código do equipamento.'
    return
  }
  saved.value = false
  try {
    startSession(code, order, sessionKind.value, equipment, mode.value)
    if (mode.value === 'research') recovered.value = null
  } catch {
    formError.value = 'Não foi possível preparar a sequência. Verifique os dados e tente novamente.'
  }
}

function askToStop() {
  pause('interrupted')
  confirmStop.value = true
}

function endNow() {
  confirmStop.value = false
  finishSession('interrupted')
}

function exportSession(format: 'json' | 'csv') {
  if (!session.value) return
  try {
    downloadResearchSession(session.value, format)
    downloadStatus.value = `Exportação ${format.toUpperCase()} solicitada. Confira o arquivo na pasta de downloads.`
    saved.value = true
    markExported()
    if (bank && stored.value) {
      void markSessions(bank, [session.value.sessionId], { exported: true }).then(() => { bankVersion.value += 1 })
    }
  } catch {
    downloadStatus.value = 'O navegador não iniciou o download. Tente novamente.'
  }
}

function newSession() {
  if (confirmations.value && !window.confirm('Os dados não foram exportados. Iniciar outra sessão e descartar estes registros?')) return
  reset()
  participantCode.value = ''
  allocation.value = null
  sessionKind.value = 'initial'
  downloadStatus.value = ''
  pdfStatus.value = ''
  saved.value = false
  stored.value = false
  bankNote.value = ''
}

async function downloadPdf() {
  if (!report.value || buildingPdf.value) return
  buildingPdf.value = true
  pdfStatus.value = ''
  try {
    const { createReportPdf } = await import('@/utils/stroopReportPdf')
    downloadBlob(await createReportPdf(report.value), `${report.value.fileStem}.pdf`)
    pdfStatus.value = 'Relatório em PDF solicitado. Confira o arquivo na pasta de downloads.'
  } catch {
    pdfStatus.value = 'Não foi possível gerar o PDF neste navegador.'
  } finally {
    buildingPdf.value = false
  }
}

// A session exported earlier, opened only to rebuild its report. Nothing is stored.
async function openFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  openError.value = ''
  pdfStatus.value = ''
  try {
    const parsed = parseResearchFile(await file.text())
    openedReport.value = buildSessionReport(parsed)
    opened.value = parsed
    await nextTick()
    panelHeading.value?.focus()
  } catch (error) {
    openError.value = error instanceof Error && error.message ? error.message : 'Não foi possível ler o arquivo.'
  } finally {
    input.value = ''
  }
}

function openStored(kept: ResearchSession) {
  pdfStatus.value = ''
  downloadStatus.value = ''
  openedReport.value = buildSessionReport(kept)
  opened.value = kept
}

function exportOpened(format: 'json' | 'csv') {
  if (!opened.value) return
  try {
    downloadResearchSession(opened.value, format)
    downloadStatus.value = `Exportação ${format.toUpperCase()} solicitada. Confira o arquivo na pasta de downloads.`
    if (bank) void markSessions(bank, [opened.value.sessionId], { exported: true }).then(() => { bankVersion.value += 1 })
  } catch {
    downloadStatus.value = 'O navegador não iniciou o download. Tente novamente.'
  }
}

function closeOpened() {
  opened.value = null
  openedReport.value = null
  pdfStatus.value = ''
  downloadStatus.value = ''
}

function hasUnsavedRecords() {
  return step.value !== 'setup' && !(step.value === 'review' && (saved.value || stored.value))
}

// Reload, closed tab or browser back: the browser asks before leaving.
function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsavedRecords()) return
  event.preventDefault()
  event.returnValue = true
}

onMounted(() => {
  smallScreen.value = Math.min(window.innerWidth, window.innerHeight) < 600
  void loadRecovered()
  window.addEventListener('beforeunload', warnBeforeUnload)
})

onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))

onBeforeRouteLeave(() => {
  if (!hasUnsavedRecords()) return true
  pause('interrupted')
  if (!window.confirm('Sair da tarefa e descartar os registros ainda não exportados?')) return false
  reset()
  return true
})
</script>

<template>
  <main class="research">
    <header class="research-header">
      <RouterLink to="/" class="home-link" aria-label="Voltar às tarefas">
        <span aria-hidden="true">←</span> Tarefas
      </RouterLink>
      <span>{{ session?.mode === 'demo' ? 'Demonstração' : 'Tarefa de interferência' }} <span class="header-divider">/</span> <span class="version">{{ PROTOCOL_VERSION }}</span></span>
    </header>

    <section v-if="step === 'setup' && !opened && recovered" class="sheet recovery" aria-labelledby="recovery-title">
      <p class="kicker">Cópia de segurança</p>
      <h2 id="recovery-title">Sessão anterior sem exportação</h2>
      <p class="intro-text">{{ recovered.participantCode }} · {{ recovered.sessionKind === 'initial' ? 'Sessão inicial' : 'Reteste' }} · {{ recovered.recordedTrials.length }} tentativas registradas · última gravação em {{ recoveredSavedAt }}</p>
      <p class="stage-note">A página foi fechada antes da exportação e os registros ficaram guardados neste navegador. Exporte os arquivos e remova a cópia antes da próxima aplicação.</p>
      <div class="actions">
        <button type="button" class="action primary" @click="exportRecovered('json')">Exportar JSON</button>
        <button type="button" class="action secondary" @click="exportRecovered('csv')">Exportar CSV</button>
        <button type="button" class="action ghost" @click="discardRecovered">{{ recoveredExported ? 'Remover cópia deste navegador' : 'Descartar registros' }}</button>
      </div>
      <p v-if="recoveryStatus" class="stage-note" role="status">{{ recoveryStatus }}</p>
    </section>

    <template v-if="step === 'setup' && !opened">
    <section class="sheet setup" aria-labelledby="research-title">
      <div class="setup-intro">
        <p class="kicker">Protocolo de pesquisa</p>
        <h1 id="research-title" ref="panelHeading" tabindex="-1">Controle de interferência</h1>
        <p class="intro-text">Tarefa de interferência entre cor e figura, para aplicação presencial em tablet.</p>

        <dl class="session-facts">
          <div><dt>Sessão inicial</dt><dd>Cores, figuras, regra da cor, regra da figura e alternância</dd></div>
          <div><dt>Reteste</dt><dd>Mesma estrutura, com outra lista e outro conjunto de figuras</dd></div>
        </dl>
        <details>
          <summary>Preparação do equipamento</summary>
          <p>Use o tablet calibrado, com a orientação, o brilho e o navegador definidos no protocolo. A sessão começa com uma verificação das quatro cores, e o resultado fica registrado.</p>
          <ul class="palette" aria-label="Cores da tarefa">
            <li v-for="(color, id) in PALETTE" :key="id">
              <span :style="{ backgroundColor: color.hex }" aria-hidden="true"></span>{{ color.label }}
            </li>
          </ul>
        </details>

        <div class="reopen">
          <h2>Sessão já exportada</h2>
          <p>Abra um arquivo JSON ou CSV exportado por esta tarefa para ver o relatório e gerar o PDF. O arquivo é lido neste aparelho e não é guardado.</p>
          <label class="action secondary file">
            Abrir arquivo
            <input type="file" accept=".json,.csv,application/json,text/csv" @change="openFile" />
          </label>
          <p v-if="openError" class="form-error" role="alert">{{ openError }}</p>
        </div>
      </div>

      <form class="setup-form" novalidate @submit.prevent="submitSetup">
        <h2>Configurar sessão</h2>
        <div class="field">
          <label for="mode">Modo</label>
          <select id="mode" v-model="mode">
            <option value="research">Aplicação por toque</option>
            <option value="demo">Demonstração</option>
          </select>
          <small v-if="mode === 'demo'">Use dados fictícios. Mouse e teclado ficam disponíveis.</small>
        </div>
        <div v-if="mode === 'research'" class="field">
          <label for="participant-code">Código do participante</label>
          <input id="participant-code" v-model="participantCode" type="text" maxlength="24" placeholder="P-001" spellcheck="false" autocomplete="off" autocapitalize="characters" required aria-describedby="code-help" />
          <small id="code-help">Use o identificador da pesquisa. Evite nomes e dados pessoais.</small>
        </div>
        <div class="field">
          <label for="allocation">Número de alocação</label>
          <input id="allocation" v-model.number="allocation" type="number" inputmode="numeric" min="1" max="9999" step="1" placeholder="1" required aria-describedby="allocation-help" />
          <small id="allocation-help">{{ mode === 'research' ? 'Use o mesmo número no reteste.' : 'Se ficar em branco, será usado o número 1.' }}</small>
        </div>
        <div class="field">
          <label for="session-kind">Visita</label>
          <select id="session-kind" v-model="sessionKind">
            <option value="initial">Sessão inicial</option>
            <option value="retest">Reteste</option>
          </select>
        </div>
        <div v-if="mode === 'research'" class="field">
          <label for="equipment">Código do equipamento <span class="optional">opcional</span></label>
          <input id="equipment" v-model="deviceCode" type="text" maxlength="24" placeholder="TAB-01" spellcheck="false" autocomplete="off" />
        </div>
        <p v-if="smallScreen" class="stage-note screen-note">Tela pequena. A tarefa foi desenhada para tablet: em celular as caixas e o aviso da regra ficam menores, e o relatório registra essa condição.</p>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <button type="submit" class="action primary setup-submit">Preparar sessão</button>
      </form>
    </section>

    <section class="sheet bank-sheet" aria-label="Sessões guardadas neste aparelho">
      <p v-if="recoveredNote" class="stage-note recovered-note" role="status">{{ recoveredNote }}</p>
      <SessionBank :store="bank" :version="bankVersion" @open="openStored" />
    </section>
    </template>

    <template v-else-if="step !== 'review' && block && plan">
      <section v-if="confirmStop" class="sheet message-panel" aria-labelledby="stop-title">
        <h1 id="stop-title" ref="panelHeading" tabindex="-1">Encerrar esta sessão?</h1>
        <p>As tentativas já registradas ficarão disponíveis para exportação como sessão interrompida.</p>
        <div class="actions">
          <button type="button" class="action secondary" @click="confirmStop = false">Voltar</button>
          <button type="button" class="action primary" @click="endNow">Encerrar sessão</button>
        </div>
      </section>

      <section v-else-if="step === 'colors-intro'" class="sheet message-panel" aria-labelledby="colors-title">
        <p class="kicker">Preparação</p>
        <h1 id="colors-title" ref="panelHeading" tabindex="-1">Verificação das cores</h1>
        <p>Antes da tarefa, a pessoa compara as quatro cores usadas nas caixas.</p>
        <p>Toque no quadro de baixo que tem a mesma cor do quadro de cima. Não há limite de tempo.</p>
        <div class="actions">
          <button type="button" class="action primary" @click="startColorCheck">Iniciar verificação</button>
          <button type="button" class="action ghost" @click="askToStop">Encerrar sessão</button>
        </div>
        <p v-if="backupFailed" class="stage-note" role="status">Este navegador bloqueou a cópia de segurança local. Exporte os registros antes de fechar a página.</p>
      </section>

      <section v-else-if="step === 'colors'" class="task-panel" aria-label="Verificação das cores">
        <div class="task-top">
          <div>
            <p class="kicker">Preparação</p>
            <h1>Compare as cores</h1>
          </div>
        </div>
        <ColorCheck :key="colorAttempt" :items="colorItems" @done="finishColorCheck" />
        <div class="task-footer">
          <p>Toque no quadro de baixo que tem a mesma cor do quadro de cima.</p>
          <button type="button" class="action ghost" @click="askToStop">Encerrar</button>
        </div>
      </section>

      <section v-else-if="step === 'colors-result'" class="sheet message-panel" aria-labelledby="colors-result-title">
        <p class="kicker">Preparação</p>
        <h1 id="colors-result-title" ref="panelHeading" tabindex="-1">Cores trocadas na verificação</h1>
        <p>A pessoa acertou {{ colorResult?.correct }} de {{ colorResult?.total }} comparações.<template v-if="colorConfusions.length"> Trocas: {{ colorConfusions.join('; ') }}.</template></p>
        <p>Confira o brilho da tela, a iluminação da sala e o uso de óculos, e repita a verificação. Se as trocas persistirem, siga o critério definido no protocolo.</p>
        <div class="actions">
          <button type="button" class="action primary" @click="startColorCheck">Repetir verificação</button>
          <button type="button" class="action secondary" @click="continueAfterColorCheck">Continuar mesmo assim</button>
          <button type="button" class="action ghost" @click="askToStop">Encerrar sessão</button>
        </div>
        <p class="stage-note">O resultado de cada verificação fica registrado na sessão.</p>
      </section>

      <section v-else-if="step === 'instructions'" class="sheet message-panel" aria-labelledby="block-title">
        <p class="kicker">Etapa {{ blockIndex + 1 }} de {{ stepsTotal }}</p>
        <h1 id="block-title" ref="panelHeading" tabindex="-1">{{ sectionTitle }}</h1>
        <p v-if="repeatingTraining">O treino pode ser repetido uma vez. Leia novamente a instrução.</p>
        <p>{{ instruction }}</p>
        <p v-if="givesFeedback">Nesta etapa, a tela informa se a resposta está correta.</p>
        <div class="actions">
          <button type="button" class="action primary" @click="startBlock">Iniciar etapa</button>
          <button type="button" class="action ghost" @click="askToStop">Encerrar sessão</button>
        </div>
        <p class="stage-note">Lista {{ plan.list }}</p>
      </section>

      <section v-else-if="step === 'paused'" class="sheet message-panel" aria-labelledby="pause-title">
        <p class="kicker">Etapa {{ blockIndex + 1 }} de {{ stepsTotal }}</p>
        <h1 id="pause-title" ref="panelHeading" tabindex="-1">Sessão pausada</h1>
        <p>{{ pauseReason ? pauses[pauseReason] : '' }} Verifique as condições de aplicação antes de continuar.</p>
        <div class="actions">
          <button type="button" class="action primary" @click="resume">Continuar etapa</button>
          <button type="button" class="action ghost" @click="askToStop">Encerrar sessão</button>
        </div>
      </section>

      <section v-else class="task-panel" aria-label="Etapa de aplicação">
        <div class="task-top">
          <div>
            <p class="kicker">Etapa {{ blockIndex + 1 }} de {{ stepsTotal }}</p>
            <h1>{{ sectionTitle }}</h1>
          </div>
          <span class="trial-counter" aria-label="Progresso">{{ Math.min(trialIndex, block.trials.length) }} / {{ block.trials.length }}</span>
        </div>
        <StroopTest :block="block" :colors="plan.colorByPosition" :figures="plan.figureByPosition" :trial="activeTrial" :rule="cueRule" :feedback="feedback" @response="respond" @miss="miss" />
        <div class="task-footer">
          <p>{{ reminder }}</p>
          <button type="button" class="action ghost" @click="pause('interrupted')">Pausar</button>
        </div>
      </section>
    </template>

    <section v-else-if="session && plan" class="sheet review" aria-labelledby="review-title">
      <p class="kicker">Registro da pesquisa</p>
      <h1 id="review-title" ref="panelHeading" tabindex="-1">{{ reviewTitles[finishedStatus] }}</h1>
      <p class="intro-text">{{ plan.participantCode }} · {{ plan.sessionKind === 'initial' ? 'Sessão inicial' : 'Reteste' }} · Lista {{ plan.list }}</p>
      <p v-if="session.mode === 'demo'" class="stage-note">Sessão de demonstração. Arquive separadamente dos dados de pesquisa.</p>
      <p v-if="finishedStatus === 'training-failed'">A pessoa não atingiu {{ TRAINING_CRITERION }} acertos em oito tentativas após a repetição permitida. As etapas seguintes não foram aplicadas.</p>
      <p v-if="switchingSkipped">A etapa de alternância não foi aplicada: o treino ficou abaixo de {{ SWITCHING_TRAINING_CRITERION }} acertos em oito tentativas após a repetição permitida.</p>

      <StroopReport v-if="report" :report="report" />

      <div class="actions export-actions">
        <button type="button" class="action primary" @click="exportSession('json')">Exportar JSON</button>
        <button type="button" class="action secondary" @click="exportSession('csv')">Exportar CSV</button>
        <button type="button" class="action secondary" :disabled="buildingPdf" @click="downloadPdf">{{ buildingPdf ? 'Gerando o PDF' : 'Baixar relatório (PDF)' }}</button>
        <button type="button" class="action ghost" @click="newSession">Nova sessão</button>
      </div>
      <p v-if="downloadStatus" class="stage-note" role="status">{{ downloadStatus }}</p>
      <p v-if="pdfStatus" class="stage-note" role="status">{{ pdfStatus }}</p>
      <p v-if="session.mode === 'demo'" class="stage-note">Sessões de demonstração ficam nesta página apenas até a exportação.</p>
      <p v-else-if="bankNote" class="stage-note" role="status">{{ bankNote }} Transfira os arquivos exportados para o ambiente de pesquisa autorizado.</p>
      <p v-else-if="backupFailed" class="stage-note">Este navegador bloqueou a cópia de segurança local. Exporte os registros antes de fechar a página e transfira os arquivos para o ambiente de pesquisa autorizado.</p>
      <p v-else class="stage-note">Uma cópia de segurança destes registros fica neste navegador até a próxima sessão. Transfira os arquivos exportados para o ambiente de pesquisa autorizado.</p>
    </section>

    <section v-else-if="opened && report" class="sheet review" aria-labelledby="opened-title">
      <p class="kicker">Sessão exportada</p>
      <h1 id="opened-title" ref="panelHeading" tabindex="-1">Relatório da sessão</h1>
      <p class="intro-text">{{ opened.participantCode }} · {{ opened.sessionKind === 'initial' ? 'Sessão inicial' : 'Reteste' }} · Lista {{ opened.list }}</p>
      <StroopReport :report="report" />
      <div class="actions export-actions">
        <button type="button" class="action primary" :disabled="buildingPdf" @click="downloadPdf">{{ buildingPdf ? 'Gerando o PDF' : 'Baixar relatório (PDF)' }}</button>
        <button type="button" class="action secondary" @click="exportOpened('json')">Exportar JSON</button>
        <button type="button" class="action secondary" @click="exportOpened('csv')">Exportar CSV</button>
        <button type="button" class="action ghost" @click="closeOpened">Fechar</button>
      </div>
      <p v-if="downloadStatus" class="stage-note" role="status">{{ downloadStatus }}</p>
      <p v-if="pdfStatus" class="stage-note" role="status">{{ pdfStatus }}</p>
    </section>
  </main>
</template>

<style scoped>
.research {
  --text: #152e38;
  --muted: #465c67;
  --accent: #115b5c;
  --base: #f2f4ef;
  --stroke: #d0dad6;
  min-height: 100dvh;
  width: 100%;
  padding: 0 clamp(16px, 4vw, 48px) 30px;
  background: var(--base);
  color: var(--text);
  font-family: system-ui, sans-serif;
}

.research-header {
  min-height: 64px;
  max-width: 1120px;
  margin: 0 auto 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--stroke);
  color: var(--muted);
  font-size: .85rem;
  font-weight: 650;
}

.home-link {
  color: var(--accent);
  text-decoration: none;
  padding: 8px 1px;
  flex-shrink: 0;
}

.home-link span { margin-right: 4px; }
.version { font-variant-numeric: tabular-nums; }
.header-divider { color: #778b8f; margin: 0 4px; }

.sheet {
  background: #fcfdfb;
  border: 1px solid var(--stroke);
  border-radius: 24px;
  width: min(100%, 1050px);
  margin-inline: auto;
  padding: clamp(22px, 4.5vw, 58px);
  box-shadow: 0 12px 34px #173a2810;
}

.setup {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, .86fr);
  gap: clamp(30px, 6vw, 80px);
}

.kicker {
  margin-bottom: 12px;
  font-size: .75rem;
  line-height: 1.4;
  font-weight: 750;
  letter-spacing: .08em;
  text-transform: uppercase;
  color: var(--accent);
}

h1, h2 {
  text-align: left;
  color: var(--text);
}

h1 {
  font-size: clamp(1.9rem, 4.7vw, 3.25rem);
  line-height: 1.04;
  letter-spacing: -.035em;
  margin-bottom: 18px;
  outline: none;
}

h2 { font-size: 1.3rem; margin-bottom: 18px; }
.intro-text { color: var(--muted); line-height: 1.55; font-size: 1.02rem; }
.session-facts { margin: 32px 0 24px; border-top: 1px solid var(--stroke); }
.session-facts div { padding: 13px 0; border-bottom: 1px solid var(--stroke); }
.session-facts dt { font-weight: 700; margin-bottom: 3px; }
.session-facts dd { color: var(--muted); font-size: .92rem; }
details { color: var(--muted); line-height: 1.5; }
summary { cursor: pointer; color: var(--accent); font-weight: 700; }
details p { margin: 8px 0; }

.palette {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  list-style: none;
  font-size: .85rem;
}

.palette li { display: inline-flex; gap: 5px; align-items: center; }
.palette li span { width: 15px; height: 15px; border-radius: 3px; border: 1px solid #142d3650; }
.setup-form { border-left: 1px solid var(--stroke); padding-left: clamp(20px, 4vw, 46px); }
.field { display: grid; gap: 6px; margin-bottom: 17px; }
.field label { font-size: .94rem; font-weight: 680; }

.field input, .field select {
  width: 100%;
  min-height: 44px;
  background: #fff;
  color: var(--text);
  border: 1px solid #9eafad;
  border-radius: 9px;
  padding: 9px 12px;
  font: inherit;
}

.field input:focus-visible, .field select:focus-visible, .action:focus-visible, .home-link:focus-visible, summary:focus-visible {
  outline: 3px solid #749bca;
  outline-offset: 3px;
}

.field small, .optional { color: var(--muted); font-size: .78rem; }
.optional { font-weight: 500; margin-left: 4px; }
.form-error { font-size: .9rem; color: #9b3024; margin-bottom: 14px; line-height: 1.45; }

.action {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 10px 16px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.action.primary { background: var(--accent); color: #fff; }
.action.primary:hover { background: #0d494a; }
.action.secondary { border-color: #879d98; background: #fff; }
.action.secondary:hover, .action.ghost:hover { background: #e9f0eb; }
.setup-submit { width: 100%; margin-top: 4px; }
.message-panel { max-width: 720px; }
.message-panel h1 { font-size: clamp(1.95rem, 4vw, 2.75rem); }
.message-panel p:not(.kicker):not(.stage-note) { max-width: 36em; margin: 10px 0; font-size: clamp(1.1rem, 2.4vw, 1.34rem); line-height: 1.55; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 24px; }
.stage-note { color: var(--muted); font-size: .88rem; line-height: 1.5; margin-top: 15px; }

/* The panel also follows the height of the screen, so a tablet lying down shows the
   whole step without scrolling. */
.task-panel { width: min(100%, 680px, max(300px, calc(100dvh - 196px))); margin: 0 auto; }
.task-top, .task-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.task-top { margin-bottom: 12px; }
.task-top h1 { font-size: clamp(1.6rem, 4vw, 2.15rem); margin: 0; }
.task-top .kicker { margin-bottom: 4px; }
.trial-counter { white-space: nowrap; font-weight: 650; color: var(--muted); font-size: .92rem; font-variant-numeric: tabular-nums; }
.task-footer { padding-top: 8px; }
.task-footer p { color: var(--muted); line-height: 1.4; font-size: 1rem; }

.recovery {
  margin-bottom: 18px;
  padding: clamp(18px, 3vw, 30px) clamp(22px, 4.5vw, 58px);
  border-color: #d5b678;
  background: #fdf8ec;
}
.recovery h2 { margin-bottom: 8px; }
.recovery .actions { margin-top: 16px; }

.review { max-width: 800px; }
.review > p:not(.kicker) { margin-bottom: 12px; }
.export-actions { margin-top: 30px; }
.bank-sheet { margin-top: 18px; padding-block: clamp(20px, 3.4vw, 36px); }
.recovered-note { margin: 0 0 14px; }
.screen-note { margin: 0 0 14px; }
.reopen { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--stroke); }
.reopen h2 { font-size: 1rem; margin-bottom: 6px; }
.reopen p { color: var(--muted); font-size: .9rem; line-height: 1.5; margin-bottom: 12px; }
.file { position: relative; display: inline-flex; cursor: pointer; }
.file input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.file:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }

@media (max-width: 660px) {
  .setup { grid-template-columns: 1fr; gap: 24px; }
  .setup-form { border-left: 0; border-top: 1px solid var(--stroke); padding: 24px 0 0; }
  .research-header { min-height: 55px; margin-bottom: 14px; font-size: .74rem; }
  .session-facts { margin-top: 20px; }
}
</style>
