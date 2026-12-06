import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  createColorCheck,
  createSessionPlan,
  PROTOCOL_VERSION,
  recordTrial,
  scoreColorCheck,
  summarizeSession,
  SWITCHING_TRAINING_CRITERION,
  TIMING,
  TRAINING_CRITERION,
  type Block,
  type ColorCheckItem,
  type ColorCheckResponse,
  type ColorCheckResult,
  type Rule,
  type SessionKind,
  type SessionPlan,
  type TechnicalFlag,
  type Trial,
} from './stroopResearch'
import {
  appendResearchEvent,
  appendResearchTrial,
  captureResearchDevice,
  completeResearchSession,
  createResearchSession,
  overrideColorCheck,
  recordColorCheck,
  type ResearchMode,
  type ResearchSession,
} from './stroopResearchData'
import { clearBackup, writeBackup } from './stroopResearchBackup'

type Step =
  | 'setup'
  | 'colors-intro'
  | 'colors'
  | 'colors-result'
  | 'instructions'
  | 'stimuli'
  | 'paused'
  | 'review'
type SessionStatus = 'completed' | 'interrupted' | 'training-failed'
type PauseReason = Extract<TechnicalFlag, 'visibility' | 'blur' | 'resize' | 'fullscreen' | 'interrupted'>

interface Presentation {
  trial: Trial
  onsetMs: number
  frameDelayMs: number | null
  flags: TechnicalFlag[]
}

const MAX_FRAME_GAP_MS = 50

export function useStroopResearch() {
  const step = ref<Step>('setup')
  const plan = shallowRef<SessionPlan | null>(null)
  const session = shallowRef<ResearchSession | null>(null)
  const blockIndex = ref(0)
  const trialIndex = ref(0)
  const repeatingTraining = ref(false)
  const activeTrial = shallowRef<Trial | null>(null)
  const feedback = ref<boolean | null>(null)
  const pauseReason = ref<PauseReason | null>(null)
  const finishedStatus = ref<SessionStatus>('completed')
  const recordedCount = ref(0)
  const colorItems = shallowRef<ColorCheckItem[]>([])
  const colorResult = shallowRef<ColorCheckResult | null>(null)
  const colorAttempt = ref(0)
  const backupFailed = ref(false)
  const block = computed<Block | null>(() => {
    const current = plan.value?.blocks[blockIndex.value] ?? null
    return repeatingTraining.value ? (current?.retry ?? null) : current
  })
  // Rule shown above the stimulus. Between trials it already announces the next trial,
  // which gives the interval before the stimulus to prepare when the rule alternates.
  const cueRule = computed<Rule | null>(() => {
    if (activeTrial.value) return activeTrial.value.rule
    const current = block.value
    if (!current) return null
    const upcoming = step.value === 'stimuli' ? current.trials[trialIndex.value] : current.trials[0]
    return upcoming?.rule ?? (current.rule === 'mixed' ? null : current.rule)
  })
  const summary = computed(() => {
    if (!session.value || step.value !== 'review') return null
    return summarizeSession(session.value.recordedTrials)
  })

  let timer = 0
  let frame = 0
  let presentation: Presentation | null = null
  let previousResponse: { trial: Trial; atMs: number } | null = null
  let displayWidth = 0
  let displayHeight = 0
  let checksFullscreen = false
  let exported = false
  let wakeLock: WakeLockSentinel | null = null

  // Research sessions are copied to local storage after every record. While a stimulus
  // is on screen the write waits for the end of the trial, so it never competes with
  // the response being timed.
  function persist() {
    const data = session.value
    if (!data || data.mode !== 'research') return
    if (presentation) return
    backupFailed.value = !writeBackup(data, exported)
  }

  function sessionRunning() {
    return step.value !== 'setup' && step.value !== 'review'
  }

  // Keeps the tablet screen on between touches (long instructions, pauses).
  async function keepAwake() {
    if (wakeLock || !('wakeLock' in navigator)) return
    try {
      const sentinel = await navigator.wakeLock.request('screen')
      if (!sessionRunning() || wakeLock) {
        void sentinel.release().catch(() => undefined)
        return
      }
      sentinel.addEventListener('release', () => {
        if (wakeLock === sentinel) wakeLock = null
      })
      wakeLock = sentinel
    } catch {
      // Not supported or refused: the session goes on without it.
    }
  }

  function allowSleep() {
    const sentinel = wakeLock
    wakeLock = null
    void sentinel?.release().catch(() => undefined)
  }

  function addEvent(type: string, reason?: string, trial?: Trial) {
    if (!session.value) return
    appendResearchEvent(session.value, {
      type,
      reason,
      trialId: trial?.id,
      blockId: trial?.blockId ?? block.value?.id,
    })
    persist()
  }

  function clearTiming() {
    window.clearTimeout(timer)
    window.cancelAnimationFrame(frame)
    timer = 0
    frame = 0
  }

  function startSession(
    participantCode: string,
    allocation: number,
    sessionKind: SessionKind,
    deviceCode: string,
    mode: ResearchMode,
  ) {
    const nextPlan = createSessionPlan(participantCode, allocation, sessionKind)
    plan.value = nextPlan
    session.value = createResearchSession({
      plan: nextPlan,
      version: PROTOCOL_VERSION,
      mode,
      device: captureResearchDevice(deviceCode),
    })
    blockIndex.value = 0
    trialIndex.value = 0
    recordedCount.value = 0
    repeatingTraining.value = false
    colorItems.value = []
    colorResult.value = null
    colorAttempt.value = 0
    exported = false
    step.value = 'colors-intro'
    persist()
    void keepAwake()
  }

  function startColorCheck() {
    if (!plan.value || !session.value) return
    if (step.value !== 'colors-intro' && step.value !== 'colors-result') return
    colorAttempt.value++
    colorItems.value = createColorCheck(plan.value.seed, colorAttempt.value)
    colorResult.value = null
    appendResearchEvent(session.value, { type: 'color-check-started', count: colorAttempt.value })
    persist()
    step.value = 'colors'
  }

  function finishColorCheck(responses: ColorCheckResponse[]) {
    if (step.value !== 'colors' || !session.value) return
    const result = scoreColorCheck(responses)
    recordColorCheck(session.value, responses, result)
    colorResult.value = result
    persist()
    step.value = result.passed ? 'instructions' : 'colors-result'
  }

  function continueAfterColorCheck() {
    if (step.value !== 'colors-result' || !session.value) return
    overrideColorCheck(session.value)
    persist()
    step.value = 'instructions'
  }

  function saveTrial(
    displayed: Presentation,
    responsePosition: number | null,
    responseMs: number | null,
    pointerType: string | null,
  ) {
    const data = session.value
    if (!data) return null
    const result = recordTrial(displayed.trial, {
      responsePosition,
      onsetMs: displayed.onsetMs,
      responseMs,
      technicalFlags: displayed.flags,
    })
    appendResearchTrial(data, result, { frameDelayMs: displayed.frameDelayMs, pointerType })
    recordedCount.value = data.recordedTrials.length
    trialIndex.value++
    persist()
    return result
  }

  function finishSession(status: SessionStatus) {
    clearTiming()
    allowSleep()
    activeTrial.value = null
    pauseReason.value = null
    feedback.value = null
    presentation = null
    previousResponse = null
    finishedStatus.value = status
    if (session.value) completeResearchSession(session.value, status)
    persist()
    step.value = 'review'
  }

  function endBlock() {
    const current = block.value
    if (!current || !session.value) return
    addEvent('block-ended')
    if (current.kind === 'training' || current.kind === 'switching-training') {
      const switching = current.kind === 'switching-training'
      const criterion = switching ? SWITCHING_TRAINING_CRITERION : TRAINING_CRITERION
      const correct = session.value.recordedTrials.filter(
        (item) => item.blockId === current.id && item.outcome === 'correct',
      ).length
      addEvent(correct >= criterion ? 'training-passed' : 'training-criterion-not-met')
      if (correct < criterion) {
        if (repeatingTraining.value) {
          // The single-rule blocks are complete by now: without the alternation
          // criterion the session closes normally and only that block is left out.
          if (switching) addEvent('switching-skipped')
          finishSession(switching ? 'completed' : 'training-failed')
          return
        }
        repeatingTraining.value = true
        trialIndex.value = 0
        step.value = 'instructions'
        return
      }
    }
    repeatingTraining.value = false
    trialIndex.value = 0
    blockIndex.value++
    if (block.value) {
      step.value = 'instructions'
    } else {
      finishSession('completed')
    }
  }

  function presentNext() {
    if (step.value !== 'stimuli') return
    feedback.value = null
    previousResponse = null
    const trial = block.value?.trials[trialIndex.value]
    if (!trial) {
      endBlock()
      return
    }

    frame = window.requestAnimationFrame(() => {
      if (step.value !== 'stimuli') return
      const onsetMs = performance.now()
      const displayed: Presentation = { trial, onsetMs, frameDelayMs: null, flags: [] }
      presentation = displayed
      activeTrial.value = trial

      frame = window.requestAnimationFrame(() => {
        if (presentation !== displayed) return
        displayed.frameDelayMs = performance.now() - onsetMs
        if (displayed.frameDelayMs > MAX_FRAME_GAP_MS) displayed.flags.push('frame-gap')
      })
      timer = window.setTimeout(
        () => resolvePresentation(null, null, null),
        TIMING.responseWindowMs,
      )
    })
  }

  function startBlock() {
    if (step.value !== 'instructions' || !block.value) return
    displayWidth = window.innerWidth
    displayHeight = window.innerHeight
    checksFullscreen = Boolean(document.fullscreenElement)
    addEvent('block-started')
    step.value = 'stimuli'
    timer = window.setTimeout(presentNext, TIMING.intervalMs)
  }

  function resolvePresentation(
    responsePosition: number | null,
    responseMs: number | null,
    pointerType: string | null,
  ) {
    const displayed = presentation
    if (!displayed) return
    clearTiming()
    presentation = null
    activeTrial.value = null
    const result = saveTrial(displayed, responsePosition, responseMs, pointerType)
    if (responseMs !== null) previousResponse = { trial: displayed.trial, atMs: responseMs }
    if (displayed.trial.kind === 'training' || displayed.trial.kind === 'switching-training') {
      feedback.value = result?.outcome === 'correct'
    }
    const gap = feedback.value === null ? TIMING.intervalMs : TIMING.trainingFeedbackMs
    timer = window.setTimeout(presentNext, gap)
  }

  function respond(position: number, eventTime: number, pointerType: string, primary: boolean) {
    if (step.value !== 'stimuli') return
    const now = performance.now()
    const responseMs = eventTime > 0 && eventTime <= now + 5 ? eventTime : now
    if (!presentation) {
      if (previousResponse && responseMs - previousResponse.atMs < 120) {
        addEvent('duplicate-response-ignored', undefined, previousResponse.trial)
      } else {
        addEvent('response-outside-window')
      }
      return
    }
    if (!primary) {
      presentation.flags.push('duplicate')
      addEvent('non-primary-pointer', undefined, presentation.trial)
      resolvePresentation(position, responseMs, pointerType)
      return
    }
    if (responseMs < presentation.onsetMs) {
      addEvent('response-before-onset', undefined, presentation.trial)
      return
    }
    if (responseMs - presentation.onsetMs > TIMING.responseWindowMs) {
      addEvent('response-after-timeout', undefined, presentation.trial)
      resolvePresentation(null, null, null)
      return
    }
    if (session.value?.mode === 'research' && pointerType !== 'touch') {
      presentation.flags.push('wrong-input')
    }
    resolvePresentation(position, responseMs, pointerType)
  }

  // A touch on the panel that reached no response area while a stimulus was on screen.
  // The trial goes on; the event lets the analysis find latencies inflated by a miss.
  function miss(pointerType: string) {
    if (step.value !== 'stimuli' || !presentation) return
    addEvent('touch-outside-response-area', pointerType, presentation.trial)
  }

  function pause(reason: PauseReason) {
    if (step.value !== 'stimuli') return
    clearTiming()
    if (presentation) {
      presentation.flags.push(reason)
      saveTrial(presentation, null, null, null)
    }
    addEvent('block-paused', reason, presentation?.trial)
    presentation = null
    activeTrial.value = null
    previousResponse = null
    feedback.value = null
    pauseReason.value = reason
    step.value = 'paused'
    persist()
  }

  function resume() {
    if (step.value !== 'paused' || document.hidden || !document.hasFocus()) return
    displayWidth = window.innerWidth
    displayHeight = window.innerHeight
    checksFullscreen = Boolean(document.fullscreenElement)
    addEvent('block-resumed', pauseReason.value ?? undefined)
    pauseReason.value = null
    step.value = 'stimuli'
    timer = window.setTimeout(presentNext, TIMING.intervalMs)
  }

  // Called after a download was requested: the local copy is kept, marked as exported,
  // until the next session starts.
  function markExported() {
    exported = true
    persist()
  }

  function reset() {
    clearTiming()
    allowSleep()
    if (session.value?.mode === 'research') clearBackup()
    presentation = null
    previousResponse = null
    plan.value = null
    session.value = null
    recordedCount.value = 0
    colorItems.value = []
    colorResult.value = null
    colorAttempt.value = 0
    exported = false
    backupFailed.value = false
    step.value = 'setup'
  }

  function onVisibility() {
    if (document.hidden) pause('visibility')
    else if (sessionRunning()) void keepAwake()
  }

  function onBlur() {
    pause('blur')
  }

  function onResize() {
    if (Math.abs(window.innerWidth - displayWidth) > 24 || Math.abs(window.innerHeight - displayHeight) > 24) {
      pause('resize')
    }
  }

  function onFullscreen() {
    if (checksFullscreen && !document.fullscreenElement) pause('fullscreen')
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('fullscreenchange', onFullscreen)
    window.addEventListener('blur', onBlur)
    window.addEventListener('resize', onResize)
  })

  onBeforeUnmount(() => {
    clearTiming()
    allowSleep()
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('fullscreenchange', onFullscreen)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('resize', onResize)
  })

  return {
    step, plan, session, blockIndex, trialIndex, repeatingTraining, block, activeTrial,
    feedback, pauseReason, finishedStatus, recordedCount, summary, cueRule,
    colorItems, colorResult, colorAttempt, backupFailed,
    startSession, startColorCheck, finishColorCheck, continueAfterColorCheck,
    startBlock, pause, resume, respond, miss, finishSession, markExported, reset,
  }
}
