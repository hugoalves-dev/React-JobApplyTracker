import { useMemo, useState } from 'react'
import { Page, PageHeader } from '@/components/ui/PageHeader'
import { Panel, PanelHead } from '@/components/ui/Panel'
import { Select } from '@/components/ui/Field'
import { CenteredSpinner, ErrorNote } from '@/components/ui/feedback'
import { CalendarIcon } from '@/components/ui/icons'
import { useAsync } from '@/hooks/useAsync'
import { getApplications } from '@/api/applications'
import { getDashboardSummary } from '@/api/dashboard'
import { LEGACY_LABEL, OUTCOMES, STAGE_ORDER, isLegacy, outcomeLabel, stageIndex, stageLabel, useStageCatalog } from '@/lib/stages'
import type { Application, Stage } from '@/types'
import { Funnel, LineChart, HBars, type Bar } from '@/components/metrics/charts'

const RANGES = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
]

function withinRange(app: Application, days: number | null): boolean {
  if (days === null) return true
  if (!app.applicationDate) return false
  const t = new Date(app.applicationDate).getTime()
  if (Number.isNaN(t)) return false
  return Date.now() - t <= days * 86_400_000
}

function weeklyVolume(apps: Application[]): { label: string; value: number }[] {
  const weeks = 12
  const buckets = new Array(weeks).fill(0)
  const now = Date.now()
  for (const app of apps) {
    if (!app.applicationDate) continue
    const t = new Date(app.applicationDate).getTime()
    if (Number.isNaN(t)) continue
    const weeksAgo = Math.floor((now - t) / (7 * 86_400_000))
    if (weeksAgo >= 0 && weeksAgo < weeks) buckets[weeks - 1 - weeksAgo] += 1
  }
  return buckets.map((value, i) => ({ label: `W${i + 1}`, value }))
}

export default function Metrics() {
  const [range, setRange] = useState('90')
  const [stageFilter, setStageFilter] = useState<Stage | ''>('')
  useStageCatalog()

  const { data, loading, error } = useAsync(
    async () => {
      const [summary, page] = await Promise.all([
        getDashboardSummary(),
        getApplications({ archived: false, size: 500 }),
      ])
      return { summary, apps: page.applications ?? [] }
    },
    [],
    'Could not load metrics.',
  )

  const computed = useMemo(() => {
    if (!data) return null
    const days = range === 'all' ? null : Number(range)
    let apps = data.apps.filter((a) => withinRange(a, days))
    if (stageFilter) apps = apps.filter((a) => a.stage === stageFilter)

    const total = apps.length
    const converted = apps.filter((a) => !isLegacy(a))
    // A closed application still counts for every stage up to the one it reached.
    const reached = (stage: Stage) => converted.filter((a) => stageIndex(a.stage) >= stageIndex(stage)).length

    const funnel = [
      { label: 'Total', value: total },
      { label: stageLabel('APPLIED'), value: reached('APPLIED') },
      { label: 'Contato', value: reached('RECRUITER_SCREEN') },
      { label: stageLabel('ASSESSMENT'), value: reached('ASSESSMENT') },
      { label: stageLabel('INTERVIEW'), value: reached('INTERVIEW') },
      { label: stageLabel('OFFER'), value: reached('OFFER') },
      { label: outcomeLabel('HIRED'), value: converted.filter((a) => a.outcome === 'HIRED').length },
    ]

    const openByStage: Bar[] = STAGE_ORDER.map((stage) => ({
      label: stageLabel(stage),
      value: converted.filter((a) => a.stage === stage && !a.outcome).length,
    }))
    const closedByOutcome: Bar[] = OUTCOMES.map((outcome) => ({
      label: outcomeLabel(outcome),
      value: converted.filter((a) => a.outcome === outcome).length,
    }))
    const legacy: Bar = { label: LEGACY_LABEL, value: total - converted.length }
    const byStage = [...openByStage, ...closedByOutcome, legacy].filter((bar) => bar.value > 0)

    return { funnel, byStage, weekly: weeklyVolume(apps), total }
  }, [data, range, stageFilter])

  return (
    <Page>
      <PageHeader title="Metrics" sub="Conversion and activity across your applications" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-2 rounded border border-mono-e5 bg-mono-w px-2.5 py-[7px] text-[12.5px] text-mono-5">
          <CalendarIcon />
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="cursor-pointer border-0 bg-transparent text-[12.5px] outline-hidden"
          >
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </span>
        <Select
          aria-label="Stage filter"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as Stage | '')}
          className="w-auto min-w-[150px]"
        >
          <option value="">All stages</option>
          {STAGE_ORDER.map((stage) => (
            <option key={stage} value={stage}>
              {stageLabel(stage)}
            </option>
          ))}
        </Select>
      </div>

      {loading && <CenteredSpinner label="Crunching numbers…" />}
      {error && !loading && <ErrorNote message={error} />}

      {data && computed && !loading && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel className="lg:col-span-2">
            <PanelHead title="Conversion Funnel" count="applied → hired" />
            <div className="px-[18px] pb-5 pt-[18px]">
              <Funnel steps={computed.funnel} />
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Applications by Stage" />
            <div className="px-[18px] pb-5 pt-[18px]">
              <HBars bars={computed.byStage} />
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Pipeline Averages" />
            <div className="grid grid-cols-2 gap-4 px-[18px] py-5">
              <Stat label="Avg / day" value={data.summary.averageDailyApplications.toFixed(1)} />
              <Stat label="Avg / week" value={data.summary.averageWeeklyApplications.toFixed(1)} />
              <Stat label="Avg / month" value={data.summary.averageMonthlyApplications.toFixed(1)} />
              <Stat label="DM reminders on" value={String(data.summary.dmRemindersEnabled)} />
            </div>
          </Panel>

          <Panel className="lg:col-span-2">
            <PanelHead title="Weekly Application Volume" count="last 12 weeks" />
            <div className="px-[18px] pb-5 pt-[18px]">
              <LineChart points={computed.weekly} />
            </div>
          </Panel>
        </div>
      )}
    </Page>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono text-[24px] font-semibold leading-none">{value}</div>
      <div className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-mono-9">{label}</div>
    </div>
  )
}
