import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { NoteIcon } from '@/components/ui/icons'
import { PHASE_BADGE, PHASE_DOT, PhaseBadge } from '@/components/ui/PhaseBadge'
import { formatDate } from '@/lib/format'
import { LEGACY_LABEL, STAGE_ORDER, isLegacy, stageLabel, useStageCatalog, type PhaseTone } from '@/lib/stages'
import type { Application } from '@/types'

interface Column {
  key: string
  label: string
  tone: PhaseTone
  cards: Application[]
}

function columns(items: Application[]): Column[] {
  const open = STAGE_ORDER.map((stage) => ({
    key: stage,
    label: stageLabel(stage),
    tone: (stage === 'DRAFT' ? 'draft' : 'open') as PhaseTone,
    cards: items.filter((a) => a.stage === stage && !a.outcome),
  }))
  const closed = { key: 'CLOSED', label: 'Encerradas', tone: 'closed' as PhaseTone, cards: items.filter((a) => a.stage && a.outcome) }
  const legacy = { key: 'LEGACY', label: LEGACY_LABEL, tone: 'legacy' as PhaseTone, cards: items.filter(isLegacy) }
  return [...open, closed, ...(legacy.cards.length > 0 ? [legacy] : [])]
}

export function ApplicationsBoard({ items }: { items: Application[] }) {
  useStageCatalog()
  return (
    <div className="grid auto-cols-[minmax(190px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
      {columns(items).map(({ key, label, tone, cards }) => (
        <section
          key={key}
          aria-label={label}
          className="flex min-h-[200px] flex-col rounded border border-mono-e5 bg-surface-subtle"
        >
          <div className="flex items-center gap-2 border-b border-mono-e5 px-3 py-[11px]">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-xs leading-none',
                PHASE_BADGE[tone],
              )}
            >
              <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', PHASE_DOT[tone])} />
              <span className="max-w-[130px] truncate" title={label}>{label}</span>
            </span>
            <span className="ml-auto font-mono text-[11px] text-mono-9">{cards.length}</span>
          </div>
          <div className="flex flex-col gap-2 p-2.5">
            {cards.length === 0 ? (
              <div className="p-2 text-center font-mono text-[11px] text-mono-c">empty</div>
            ) : (
              cards.map((app) => (
                <Link
                  key={app.id}
                  to={`/applications/${app.id}/edit`}
                  className="rounded border border-mono-e5 bg-mono-w p-[11px] text-left hover:border-mono-c"
                >
                  <div className="text-[13px] font-semibold leading-tight">{app.vacancyName}</div>
                  <div className="mt-0.5 text-[11.5px] text-mono-9">
                    {[app.organization, app.recruiterName].filter(Boolean).join(' · ') || '—'}
                  </div>
                  {(key === 'CLOSED' || key === 'LEGACY' || app.ghosting) && (
                    <PhaseBadge app={app} className="mt-2" />
                  )}
                  <div className="mt-2.5 flex items-center gap-2">
                    {app.note && (
                      <span className="text-mono-5">
                        <NoteIcon />
                      </span>
                    )}
                    <span className="ml-auto font-mono text-[10.5px] text-mono-9">
                      {formatDate(app.applicationDate)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
