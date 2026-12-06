import { createSessionPlan, recordTrial, type Trial } from './stroopResearch'
import {
  appendResearchEvent,
  appendResearchTrial,
  completeResearchSession,
  createResearchSession,
  type ResearchDevice,
  type ResearchSession,
} from './stroopResearchData'

// A whole session answered by a fixed rule, for the tests of the report, of the joint
// tables and of the upload. It is not part of the application.

export const device: ResearchDevice = {
  deviceCode: 'TAB-01',
  browser: 'Chrome',
  browserMajor: 140,
  viewportWidthCssPx: 1024,
  viewportHeightCssPx: 768,
  screenWidthCssPx: 1024,
  screenHeightCssPx: 768,
  devicePixelRatio: 2,
  orientation: 'landscape',
  maxTouchPoints: 5,
}

// Latency set by condition, with a small spread that depends only on the trial order.
export function latencyOf(trial: Trial): number {
  const spread = ((trial.index * 37) % 11 - 5) * 6
  if (trial.kind === 'simple') return 400 + spread
  if (trial.kind === 'baseline') return (trial.rule === 'color' ? 600 : 900) + spread
  const base = trial.rule === 'color' ? 700 : 1000
  const condition = trial.condition === 'incongruent' ? 300 : trial.condition === 'neutral' ? 150 : 0
  const switching = trial.kind === 'switching' ? (trial.transition === 'switch' ? 400 : 200) : 0
  return base + condition + switching + spread
}

export function isSwitchingSlip(trial: Trial): boolean {
  return trial.kind === 'switching' && trial.condition === 'incongruent' && trial.index % 4 === 0
}

export function runSession(
  limit = Number.POSITIVE_INFINITY,
  equipment = device,
  code = 'P-777',
  allocation = 3,
): ResearchSession {
  const plan = createSessionPlan(code, allocation, 'initial')
  const session = createResearchSession({ plan, version: 'teste', device: equipment })
  let clock = 1000
  let recorded = 0
  for (const block of plan.blocks) {
    appendResearchEvent(session, { type: 'block-started', blockId: block.id, atMs: clock })
    for (const trial of block.trials) {
      if (recorded >= limit) break
      const responsePosition = isSwitchingSlip(trial) ? trial.distractorPosition : trial.targetPosition
      const record = recordTrial(trial, { responsePosition, onsetMs: clock, responseMs: clock + latencyOf(trial) })
      appendResearchTrial(session, record, { committedAtMs: clock + latencyOf(trial) + 5, frameDelayMs: 16, pointerType: 'touch' })
      clock += latencyOf(trial) + 500
      recorded += 1
    }
    appendResearchEvent(session, { type: 'block-ended', blockId: block.id, atMs: clock })
    if (recorded >= limit) break
  }
  completeResearchSession(session, recorded >= limit ? 'interrupted' : 'completed')
  return session
}
