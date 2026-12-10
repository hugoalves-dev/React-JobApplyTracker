import { useSyncExternalStore } from 'react'
import { getStageCatalog } from '@/api/applications'
import type { Application, Outcome, Stage, StageCatalog, WaitingOn } from '@/types'

/** Funnel order; index comparisons ("reached at least X") rely on it. */
export const STAGE_ORDER: Stage[] = [
  'DRAFT',
  'APPLIED',
  'RECRUITER_SCREEN',
  'HIRING_MANAGER',
  'ASSESSMENT',
  'INTERVIEW',
  'OFFER',
]

export const OUTCOMES: Outcome[] = ['HIRED', 'REJECTED', 'ROLE_CANCELLED', 'WITHDREW']

export const WAITING_ON: WaitingOn[] = ['COMPANY', 'CANDIDATE']

const STAGE_LABEL: Record<Stage, string> = {
  DRAFT: 'Rascunho',
  APPLIED: 'Candidatura enviada',
  RECRUITER_SCREEN: 'Triagem com RH',
  HIRING_MANAGER: 'Etapa com gestor',
  ASSESSMENT: 'Teste técnico',
  INTERVIEW: 'Entrevistas',
  OFFER: 'Proposta',
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  HIRED: 'Contratado',
  REJECTED: 'Rejeitada',
  ROLE_CANCELLED: 'Vaga cancelada',
  WITHDREW: 'Desisti',
}

const WAITING_ON_LABEL: Record<WaitingOn, string> = {
  COMPANY: 'Empresa',
  CANDIDATE: 'Eu',
}

export const OPEN_LABEL = 'Em andamento'
export const LEGACY_LABEL = 'Status antigo'

let liveCatalog: StageCatalog | null = null

const lookup = (options: StageCatalog['stages'] | undefined, key: string) =>
  options?.find((option) => option.key === key)?.label

export const stageLabel = (stage: Stage) => lookup(liveCatalog?.stages, stage) ?? STAGE_LABEL[stage] ?? stage
export const outcomeLabel = (outcome: Outcome) => lookup(liveCatalog?.outcomes, outcome) ?? OUTCOME_LABEL[outcome] ?? outcome
export const waitingOnLabel = (waitingOn: WaitingOn) =>
  lookup(liveCatalog?.waitingOn, waitingOn) ?? WAITING_ON_LABEL[waitingOn] ?? waitingOn

export const stageIndex = (stage: Stage | null | undefined) => (stage ? STAGE_ORDER.indexOf(stage) : -1)

/** Recruiter screen or later: the part of the funnel where a human on the company side engaged. */
export const isProgress = (stage: Stage | null | undefined) => stageIndex(stage) >= stageIndex('RECRUITER_SCREEN')

/** A record the migration could not convert: it still shows its legacy status and needs a stage to be saved. */
export const isLegacy = (app: Pick<Application, 'stage'>) => !app.stage

/** HIRED only after an offer; a draft can only be withdrawn. */
export function allowedOutcomes(stage: Stage | null | undefined): Outcome[] {
  if (stage === 'DRAFT') return ['WITHDREW']
  if (stage === 'OFFER') return OUTCOMES
  return OUTCOMES.filter((outcome) => outcome !== 'HIRED')
}

export type PhaseTone = 'draft' | 'open' | 'closed' | 'legacy'

export interface Phase {
  label: string
  tone: PhaseTone
  ghosting: boolean
}

export function displayPhase(app: Pick<Application, 'stage' | 'outcome' | 'legacyStatus' | 'status' | 'ghosting'>): Phase {
  if (!app.stage) {
    return { label: app.legacyStatus ?? app.status ?? LEGACY_LABEL, tone: 'legacy', ghosting: false }
  }
  if (app.outcome) return { label: outcomeLabel(app.outcome), tone: 'closed', ghosting: false }
  return {
    label: stageLabel(app.stage),
    tone: app.stage === 'DRAFT' ? 'draft' : 'open',
    ghosting: Boolean(app.ghosting),
  }
}

let catalogRequest: Promise<void> | null = null
const listeners = new Set<() => void>()

/** One request per page load, shared by every caller; a failure is kept too, so the fallbacks stay in use. */
function loadStageCatalog() {
  catalogRequest ??= getStageCatalog().then(
    (loaded) => {
      liveCatalog = loaded
      listeners.forEach((listener) => listener())
    },
    () => undefined,
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  loadStageCatalog()
  return () => {
    listeners.delete(listener)
  }
}

/** Live labels; every helper above falls back to the constants until they arrive, and subscribers re-render when they do. */
export function useStageCatalog(): StageCatalog | null {
  return useSyncExternalStore(subscribe, () => liveCatalog)
}
