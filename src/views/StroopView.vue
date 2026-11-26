<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink } from 'vue-router'
import StroopTest from '@/components/tests/stroop/StroopTest.vue'
import {
  MIN_PRIMARY_CORRECT_PER_CONDITION,
  PALETTE,
  PROTOCOL_VERSION,
  TRAINING_CRITERION,
  type Scenario,
  type SessionKind,
} from '@/utils/stroopResearch'
import { downloadResearchSession, validateParticipantCode, type ResearchMode } from '@/utils/stroopResearchData'
import { useStroopResearch } from '@/utils/useStroopResearch'

const {
  step, plan, session, blockIndex, trialIndex, repeatingTraining, block, activeTrial,
  feedback, pauseReason, finishedStatus, recordedCount, summary,
  startSession, startBlock, pause, resume, respond, finishSession, reset,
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

const scenarioNames: Record<Scenario, string> = {
  wardrobe: 'Guarda-roupa',
  neutral: 'Cenário neutro',
}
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
  switch (block.value?.kind) {
    case 'simple': return 'Toque no alvo'
    case 'baseline': return 'Identifique a peça'
    case 'training': return repeatingTraining.value ? 'Repita o treino' : 'Treino'
    case 'scored': return 'Classifique as peças'
    default: return ''
  }
})
const instruction = computed(() => {
  if (block.value?.kind === 'simple') {
    return 'Quando aparecer um círculo, toque nele uma vez. O círculo pode aparecer em diferentes posições.'
  }
  if (block.value?.kind === 'baseline') {
    return 'Observe a peça no centro. Toque uma vez no compartimento que tem a mesma peça.'
  }
  return 'Observe a peça no centro. Toque uma vez no compartimento que tem a mesma peça. Ignore a cor.'
})
const confirmations = computed(() => step.value === 'review' && !saved.value)
const stepsTotal = computed(() => plan.value?.blocks.length ?? 0)

watch(step, async (value) => {
  if (value === 'stimuli') return
  await nextTick()
  panelHeading.value?.focus()
})

function submitSetup() {
  formError.value = ''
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
  saved.value = false
}

function formatNumber(value: number | null | undefined, decimals = 0) {
  if (value === null || value === undefined) return 'Indisponível'
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: decimals }).format(value)
}

onBeforeRouteLeave(() => {
  if (step.value === 'setup' || (step.value === 'review' && saved.value)) return true
  pause('interrupted')
  return window.confirm('Sair da tarefa e descartar os registros ainda não exportados?')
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

    <section v-if="step === 'setup'" class="sheet setup" aria-labelledby="research-title">
      <div class="setup-intro">
        <p class="kicker">Protocolo de pesquisa</p>
        <h1 id="research-title" ref="panelHeading" tabindex="-1">Controle de interferência</h1>
        <p class="intro-text">Tarefa de classificação de roupas para aplicação presencial em tablet.</p>

        <dl class="session-facts">
          <div><dt>Sessão inicial</dt><dd>Guarda-roupa e cenário neutro</dd></div>
          <div><dt>Reteste</dt><dd>Guarda-roupa, com lista alternada</dd></div>
        </dl>
        <details>
          <summary>Preparação do equipamento</summary>
          <p>Use o tablet calibrado, com a orientação, o brilho e o navegador definidos no protocolo. Verifique se a pessoa distingue as cinco cores antes da aplicação.</p>
          <ul class="palette" aria-label="Cores da tarefa">
            <li v-for="(color, id) in PALETTE" :key="id">
              <span :style="{ backgroundColor: color.hex }" aria-hidden="true"></span>{{ color.label }}
            </li>
          </ul>
        </details>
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
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <button type="submit" class="action primary setup-submit">Preparar sessão</button>
      </form>
    </section>

    <template v-else-if="step !== 'review' && block && plan">
      <section v-if="confirmStop" class="sheet message-panel" aria-labelledby="stop-title">
        <h1 id="stop-title" ref="panelHeading" tabindex="-1">Encerrar esta sessão?</h1>
        <p>As tentativas já registradas ficarão disponíveis para exportação como sessão interrompida.</p>
        <div class="actions">
          <button type="button" class="action secondary" @click="confirmStop = false">Voltar</button>
          <button type="button" class="action primary" @click="endNow">Encerrar sessão</button>
        </div>
      </section>

      <section v-else-if="step === 'instructions'" class="sheet message-panel" aria-labelledby="block-title">
        <p class="kicker">Etapa {{ blockIndex + 1 }} de {{ stepsTotal }}</p>
        <h1 id="block-title" ref="panelHeading" tabindex="-1">{{ sectionTitle }}</h1>
        <p v-if="repeatingTraining">O treino pode ser repetido uma vez. Leia novamente a instrução.</p>
        <p>{{ instruction }}</p>
        <p v-if="block.kind === 'training'">Nesta etapa, a tela informa se a resposta está correta.</p>
        <div class="actions">
          <button type="button" class="action primary" @click="startBlock">Iniciar etapa</button>
          <button type="button" class="action ghost" @click="askToStop">Encerrar sessão</button>
        </div>
        <p class="stage-note">{{ block.scenario ? scenarioNames[block.scenario] + ' · ' : '' }}Lista {{ plan.list }}</p>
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
        <StroopTest :block="block" :categories="plan.categoryByPosition" :trial="activeTrial" :feedback="feedback" @response="respond" />
        <div class="task-footer">
          <p>{{ instruction }}</p>
          <button type="button" class="action ghost" @click="pause('interrupted')">Pausar</button>
        </div>
      </section>
    </template>

    <section v-else-if="session && plan" class="sheet review" aria-labelledby="review-title">
      <p class="kicker">Registro da pesquisa</p>
      <h1 id="review-title" ref="panelHeading" tabindex="-1">{{ reviewTitles[finishedStatus] }}</h1>
      <p class="intro-text">{{ plan.participantCode }} · {{ plan.sessionKind === 'initial' ? 'Sessão inicial' : 'Reteste' }} · Lista {{ plan.list }}</p>
      <p v-if="session.mode === 'demo'" class="stage-note">Sessão de demonstração. Arquive separadamente dos dados de pesquisa.</p>
      <p v-if="finishedStatus === 'training-failed'">A pessoa não atingiu {{ TRAINING_CRITERION }} acertos em oito tentativas após a repetição permitida. As etapas pontuadas ficaram indisponíveis.</p>

      <dl class="review-metrics">
        <div><dt>Tentativas registradas</dt><dd>{{ recordedCount }}</dd></div>
        <div><dt>Custo de interferência</dt><dd>{{ summary?.primary.percentChange == null ? 'Indisponível' : formatNumber(summary.primary.percentChange, 1) + '%' }}</dd></div>
        <div><dt>Acertos válidos no guarda-roupa</dt><dd>{{ summary?.primary.congruentCorrect ?? 0 }} congruentes · {{ summary?.primary.incongruentCorrect ?? 0 }} incongruentes</dd></div>
      </dl>
      <p class="stage-note">O custo exige pelo menos {{ MIN_PRIMARY_CORRECT_PER_CONDITION }} acertos válidos em cada uma dessas duas condições. Os registros individuais servem à análise de pesquisa.</p>

      <div class="actions export-actions">
        <button type="button" class="action primary" @click="exportSession('json')">Exportar JSON</button>
        <button type="button" class="action secondary" @click="exportSession('csv')">Exportar CSV</button>
        <button type="button" class="action ghost" @click="newSession">Nova sessão</button>
      </div>
      <p v-if="downloadStatus" class="stage-note" role="status">{{ downloadStatus }}</p>
      <p class="stage-note">O navegador mantém os dados desta página apenas durante a sessão. Transfira os arquivos para o ambiente de pesquisa autorizado.</p>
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

.task-panel { width: min(100%, 680px); margin: 0 auto; }
.task-top, .task-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.task-top { margin-bottom: 12px; }
.task-top h1 { font-size: clamp(1.6rem, 4vw, 2.15rem); margin: 0; }
.task-top .kicker { margin-bottom: 4px; }
.trial-counter { white-space: nowrap; font-weight: 650; color: var(--muted); font-size: .92rem; font-variant-numeric: tabular-nums; }
.task-footer { padding-top: 8px; }
.task-footer p { color: var(--muted); line-height: 1.4; font-size: .9rem; }

.review { max-width: 800px; }
.review > p:not(.kicker) { margin-bottom: 12px; }
.review-metrics { display: grid; grid-template-columns: .85fr .85fr 1.25fr; gap: 10px; margin-top: 26px; }
.review-metrics div { border: 1px solid var(--stroke); border-radius: 11px; padding: 16px; background: var(--base); }
.review-metrics dt { color: var(--muted); font-size: .9rem; line-height: 1.35; margin-bottom: 7px; }
.review-metrics dd { font-size: clamp(1rem, 2.5vw, 1.45rem); line-height: 1.2; font-weight: 750; }

@media (max-width: 660px) {
  .setup { grid-template-columns: 1fr; gap: 24px; }
  .setup-form { border-left: 0; border-top: 1px solid var(--stroke); padding: 24px 0 0; }
  .review-metrics { grid-template-columns: 1fr; }
  .research-header { min-height: 55px; margin-bottom: 14px; font-size: .74rem; }
  .session-facts { margin-top: 20px; }
}
</style>
