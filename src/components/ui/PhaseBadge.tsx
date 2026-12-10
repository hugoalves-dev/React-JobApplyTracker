import { cn } from '@/lib/utils'
import { displayPhase, useStageCatalog, type PhaseTone } from '@/lib/stages'
import type { Application } from '@/types'

/** Monochrome hierarchy carried over from the status families: drafts faint, closed outlined, open solid. */
export const PHASE_BADGE: Record<PhaseTone, string> = {
  draft: 'bg-mono-f5 text-mono-5',
  open: 'bg-mono-e5 text-mono-1',
  closed: 'bg-mono-w text-mono-9 border border-mono-e5',
  legacy: 'bg-mono-f5 text-mono-5 italic',
}

export const PHASE_DOT: Record<PhaseTone, string> = {
  draft: 'bg-mono-9',
  open: 'bg-mono-1',
  closed: 'border-[1.5px] border-mono-9 bg-transparent',
  legacy: 'bg-mono-c',
}

type PhaseSource = Pick<Application, 'stage' | 'outcome' | 'legacyStatus' | 'status' | 'ghosting'>

export function PhaseBadge({ app, className }: { app: PhaseSource; className?: string }) {
  useStageCatalog()
  const phase = displayPhase(app)
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        title={phase.label}
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs leading-none',
          PHASE_BADGE[phase.tone],
        )}
      >
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', PHASE_DOT[phase.tone])} />
        <span className="max-w-[180px] truncate">{phase.label}</span>
      </span>
      {phase.ghosting && (
        <span
          title="Sem atualização há mais de 30 dias, aguardando a empresa"
          className="rounded border border-dashed border-mono-9 px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-mono-5"
        >
          ghosting
        </span>
      )}
    </span>
  )
}
