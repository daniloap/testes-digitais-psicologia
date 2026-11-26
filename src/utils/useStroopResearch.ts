import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  createSessionPlan,
  PROTOCOL_VERSION,
  recordTrial,
  summarizeSession,
  TIMING,
  TRAINING_CRITERION,
  type Block,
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
  type ResearchMode,
  type ResearchSession,
} from './stroopResearchData'

type Step = 'setup' | 'instructions' | 'stimuli' | 'paused' | 'review'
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
  const block = computed<Block | null>(() => {
    if (!plan.value) return null
    return repeatingTraining.value
      ? plan.value.repeatTraining
      : (plan.value.blocks[blockIndex.value] ?? null)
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

  function addEvent(type: string, reason?: string, trial?: Trial) {
    if (!session.value) return
    appendResearchEvent(session.value, {
      type,
      reason,
      trialId: trial?.id,
      blockId: trial?.blockId ?? block.value?.id,
    })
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
    return result
  }

  function finishSession(status: SessionStatus) {
    clearTiming()
    activeTrial.value = null
    pauseReason.value = null
    feedback.value = null
    presentation = null
    previousResponse = null
    finishedStatus.value = status
    if (session.value) completeResearchSession(session.value, status)
    step.value = 'review'
  }

  function endBlock() {
    const current = block.value
    if (!current || !session.value) return
    addEvent('block-ended')
    if (current.kind === 'training') {
      const correct = session.value.recordedTrials.filter(
        (item) => item.blockId === current.id && item.outcome === 'correct',
      ).length
      addEvent(correct >= TRAINING_CRITERION ? 'training-passed' : 'training-criterion-not-met')
      if (correct < TRAINING_CRITERION) {
        if (repeatingTraining.value) {
          finishSession('training-failed')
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
    if (displayed.trial.kind === 'training') {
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

  function reset() {
    clearTiming()
    plan.value = null
    session.value = null
    recordedCount.value = 0
    step.value = 'setup'
  }

  function onVisibility() {
    if (document.hidden) pause('visibility')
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
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('fullscreenchange', onFullscreen)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('resize', onResize)
  })

  return {
    step, plan, session, blockIndex, trialIndex, repeatingTraining, block, activeTrial,
    feedback, pauseReason, finishedStatus, recordedCount, summary,
    startSession, startBlock, pause, resume, respond, finishSession, reset,
  }
}
