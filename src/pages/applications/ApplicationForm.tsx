import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import { Page, PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Switch, ToggleRow } from '@/components/ui/Toggle'
import { SelectButton } from '@/components/ui/SelectButton'
import { Dialog } from '@/components/ui/Dialog'
import { CenteredSpinner, ErrorNote, Spinner } from '@/components/ui/feedback'
import { useAsync } from '@/hooks/useAsync'
import { formatDateTime, toApiDate, toDateInputValue } from '@/lib/format'
import { type ApplicationRequest, type Outcome, type Stage, type WaitingOn } from '@/types'
import { requiresInterviewConfirmation } from '@/lib/interviews'
import {
  LEGACY_LABEL,
  OPEN_LABEL,
  STAGE_ORDER,
  WAITING_ON,
  allowedOutcomes,
  outcomeLabel,
  stageLabel,
  useStageCatalog,
  waitingOnLabel,
} from '@/lib/stages'
import {
  createApplication,
  getApplication,
  markDmSent,
  updateApplication,
} from '@/api/applications'
import { getBaseResumes } from '@/api/resumes'

interface FormValues {
  vacancyName: string
  recruiterName: string
  organization: string
  vacancyLink: string
  /** Empty only while a legacy record has not been given a stage. */
  stage: Stage | ''
  outcome: Outcome | ''
  waitingOn: WaitingOn
  applicationDate: string
  nextStepDate: string
  nextStepTime: string
  note: string
  platform: string
  baseResumeId: string
  markDmSent: boolean
  interviewCount: number
}

const EMPTY: FormValues = {
  vacancyName: '',
  recruiterName: '',
  organization: '',
  vacancyLink: '',
  stage: 'APPLIED',
  outcome: '',
  waitingOn: 'COMPANY',
  applicationDate: '',
  nextStepDate: '',
  nextStepTime: '',
  note: '',
  platform: '',
  baseResumeId: '',
  markDmSent: false,
  interviewCount: 0,
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7 first-of-type:mt-0">
      <h2 className="eyebrow mb-3 border-b border-mono-e5 pb-2">{title}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function buildRequest(
  values: FormValues,
  reminderEnabled: boolean,
  interviewScheduled: boolean,
  rhAcceptedConnection: boolean,
): ApplicationRequest {
  const nextStep = values.nextStepDate
    ? `${values.nextStepDate}T${values.nextStepTime || '09:00'}:00`
    : null
  return {
    vacancyName: values.vacancyName.trim(),
    recruiterName: values.recruiterName.trim() || undefined,
    organization: values.organization.trim() || undefined,
    vacancyLink: values.vacancyLink.trim() || undefined,
    stage: values.stage as Stage,
    outcome: values.outcome || null,
    waitingOn: values.outcome || values.stage === 'DRAFT' ? null : values.waitingOn,
    applicationDate: values.stage === 'DRAFT' ? null : toApiDate(values.applicationDate),
    nextStepDateTime: nextStep,
    note: values.note.trim() || undefined,
    platform: values.platform.trim() || undefined,
    interviewScheduled,
    recruiterDmReminderEnabled: reminderEnabled,
    rhAcceptedConnection,
    interviewCount: values.interviewCount,
  }
}

export default function ApplicationForm() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const navigate = useNavigate()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [resumeDialog, setResumeDialog] = useState(false)
  const [interviewConfirmation, setInterviewConfirmation] = useState<{
    resolve: (answer: boolean | null) => void
  } | null>(null)

  function answerInterviewConfirmation(answer: boolean | null) {
    interviewConfirmation?.resolve(answer)
    setInterviewConfirmation(null)
  }

  // preserved fields not directly edited in the form
  const [reminderEnabled, setReminderEnabled] = useState(true)
  const [interviewScheduled, setInterviewScheduled] = useState(false)
  const [rhAcceptedConnection, setRhAcceptedConnection] = useState(false)
  const [alreadyDmSent, setAlreadyDmSent] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ defaultValues: EMPTY })

  const existing = useAsync(
    async () => (isEdit && id ? getApplication(id) : null),
    [id],
    'Could not load this application.',
  )

  const resumes = useAsync(
    () => getBaseResumes().catch(() => []),
    [],
    'Could not load resumes.',
  )

  useStageCatalog()

  // hydrate the form once the application loads
  useEffect(() => {
    const app = existing.data
    if (!app) return
    const next = app.nextStepDateTime ? new Date(app.nextStepDateTime) : null
    const pad = (n: number) => String(n).padStart(2, '0')
    reset({
      vacancyName: app.vacancyName ?? '',
      recruiterName: app.recruiterName ?? '',
      organization: app.organization ?? '',
      vacancyLink: app.vacancyLink ?? '',
      stage: app.stage ?? '',
      outcome: app.outcome ?? '',
      waitingOn: app.waitingOn ?? 'COMPANY',
      applicationDate: app.stage === 'DRAFT' ? '' : toDateInputValue(app.applicationDate),
      nextStepDate: next ? `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}` : '',
      nextStepTime: next ? `${pad(next.getHours())}:${pad(next.getMinutes())}` : '',
      note: app.note ?? '',
      platform: app.platform ?? '',
      baseResumeId: '',
      markDmSent: !!app.recruiterDmSentAt,
      interviewCount: app.interviewCount ?? 0,
    })
    setReminderEnabled(app.recruiterDmReminderEnabled ?? true)
    setInterviewScheduled(app.interviewScheduled ?? false)
    setRhAcceptedConnection(app.rhAcceptedConnection ?? false)
    setAlreadyDmSent(!!app.recruiterDmSentAt)
  }, [existing.data, reset])

  const stage = watch('stage')
  const outcome = watch('outcome')
  const markDm = watch('markDmSent')
  const isDraft = stage === 'DRAFT'
  const legacyRecord = existing.data && !existing.data.stage ? existing.data : null
  const legacyStatus = legacyRecord?.legacyStatus ?? legacyRecord?.status ?? null
  const outcomeOptions = stage ? allowedOutcomes(stage) : []

  // An outcome the new stage does not allow (e.g. HIRED after leaving OFFER) is dropped, not silently sent.
  useEffect(() => {
    if (outcome && stage && !allowedOutcomes(stage).includes(outcome)) setValue('outcome', '', { shouldDirty: true })
    if (stage === 'DRAFT') setValue('applicationDate', '', { shouldDirty: true })
  }, [stage, outcome, setValue])

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null)
    try {
      const payload = buildRequest(values, reminderEnabled, interviewScheduled, rhAcceptedConnection)
      if (requiresInterviewConfirmation(existing.data?.stage ?? null, payload.stage)) {
        const completed = await new Promise<boolean | null>((resolve) => {
          setInterviewConfirmation({ resolve })
        })
        if (completed === null) return
        // Send an absolute total so retries cannot increment a second time.
        if (completed) payload.interviewCount = values.interviewCount + 1
      }
      const saved = isEdit && id ? await updateApplication(id, payload) : await createApplication(payload)
      // Mark recruiter DM as sent if newly checked.
      if (values.markDmSent && !alreadyDmSent) {
        await markDmSent(saved.id)
      }
      navigate('/applications')
    } catch (error) {
      const msg =
        (typeof error === 'object' && error && 'response' in error
          ? (error as { response?: { data?: { message?: string } } }).response?.data?.message
          : null) ?? 'Could not save the application.'
      setSubmitError(msg)
    }
  })

  if (isEdit && existing.loading) return <CenteredSpinner label="Loading application…" />
  if (isEdit && existing.error) {
    return (
      <Page>
        <ErrorNote message={existing.error} />
      </Page>
    )
  }

  return (
    <Page>
      <div className="mx-auto max-w-form">
        <PageHeader
          title={isEdit ? 'Edit Application' : 'New Application'}
          sub="Track a vacancy you're applying to"
        />
      </div>

      <form onSubmit={onSubmit} className="mx-auto max-w-form">
        {isDirty && (
          <div className="mb-5 flex items-center gap-2.5 rounded border border-mono-e5 border-l-[3px] border-l-mono-2 bg-surface-highlight px-3.5 py-2.5 text-[13px] text-mono-2">
            <span className="mono text-[11px]">●</span>
            You have unsaved changes.
          </div>
        )}

        {submitError && (
          <div className="mb-5">
            <ErrorNote message={submitError} />
          </div>
        )}

        <Section title="Vacancy">
          <Field label="Vacancy Name" required full htmlFor="vacancyName" error={errors.vacancyName?.message}>
            <Input
              id="vacancyName"
              placeholder="Senior Frontend Engineer"
              aria-invalid={!!errors.vacancyName}
              {...register('vacancyName', { required: 'Vacancy name is required' })}
            />
          </Field>
          <Field label="Organization" htmlFor="organization">
            <Input id="organization" placeholder="e.g. Linear" {...register('organization')} />
          </Field>
          <Field label="Platform" htmlFor="platform" hint="where you found this vacancy">
            <Input id="platform" placeholder="e.g. LinkedIn" {...register('platform')} />
          </Field>
          <Field label="Vacancy Link" full hint="paste the job posting URL" htmlFor="vacancyLink">
            <Input id="vacancyLink" className="mono" placeholder="https://…" {...register('vacancyLink')} />
          </Field>
        </Section>

        <Section title="Status">
          {legacyRecord && (
            <div className="col-span-full rounded border border-mono-e5 border-l-[3px] border-l-mono-2 bg-surface-highlight px-3.5 py-2.5 text-[13px] text-mono-2">
              {legacyStatus ? `${LEGACY_LABEL}: "${legacyStatus}"` : LEGACY_LABEL}. Escolha a etapa para salvar.
            </div>
          )}
          <Field label="Stage" required htmlFor="stage" error={errors.stage?.message}>
            <Select id="stage" {...register('stage', { required: 'Choose a stage' })}>
              {!stage && <option value="">— Choose a stage —</option>}
              {STAGE_ORDER.map((key) => (
                <option key={key} value={key}>
                  {stageLabel(key)}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Application Date"
            required={!isDraft}
            htmlFor="applicationDate"
            hint={isDraft ? 'set once you actually apply' : undefined}
            error={errors.applicationDate?.message}
          >
            <Input
              id="applicationDate"
              type="date"
              disabled={isDraft}
              aria-invalid={!!errors.applicationDate}
              {...register('applicationDate', {
                validate: (value) =>
                  getValues('stage') === 'DRAFT' || !!value || 'Application date is required',
              })}
            />
          </Field>
          <Field label="Outcome" htmlFor="outcome" hint="leave open while the process is running">
            <Select id="outcome" disabled={!stage} {...register('outcome')} value={outcome}>
              <option value="">{OPEN_LABEL}</option>
              {outcomeOptions.map((key) => (
                <option key={key} value={key}>
                  {outcomeLabel(key)}
                </option>
              ))}
            </Select>
          </Field>
          {stage && !isDraft && !outcome && (
            <Field label="Waiting on" group hint="who owes the next move">
              <SelectButton
                id="waitingOn"
                options={WAITING_ON.map((key) => ({ value: key, label: waitingOnLabel(key) }))}
                {...register('waitingOn')}
              />
            </Field>
          )}
        </Section>

        <Section title="Interviews & next step">
          <Field label="Next Step — Date" htmlFor="nextStepDate">
            <Input id="nextStepDate" type="date" {...register('nextStepDate')} />
          </Field>
          <Field label="Next Step — Time" htmlFor="nextStepTime" hint="defaults to 09:00">
            <Input id="nextStepTime" className="mono" type="time" {...register('nextStepTime')} />
          </Field>
          <Field
            label="Interviews"
            htmlFor="interviewCount"
            hint="completed interviews for this application"
            error={errors.interviewCount?.message}
          >
            <Input
              id="interviewCount"
              type="number"
              min={0}
              step={1}
              aria-invalid={!!errors.interviewCount}
              {...register('interviewCount', {
                valueAsNumber: true,
                required: 'Enter the number of completed interviews',
                min: { value: 0, message: 'The count cannot be negative' },
                validate: (value) => Number.isInteger(value) || 'Enter a whole number',
              })}
            />
          </Field>
          <div className="col-span-full">
            <ToggleRow title="Interview Scheduled" sub="An interview has been booked">
              <Switch aria-label="Interview scheduled" checked={interviewScheduled} onChange={setInterviewScheduled} />
            </ToggleRow>
          </div>
        </Section>

        <Section title="Recruiter">
          <Field label="Recruiter Name" full htmlFor="recruiterName">
            <Input id="recruiterName" placeholder="e.g. Priya Nayar" {...register('recruiterName')} />
          </Field>
          <div className="col-span-full">
            <ToggleRow title="Recruiter Accepted Connection" sub="The recruiter accepted my LinkedIn connection request">
              <Switch
                aria-label="Recruiter accepted connection"
                checked={rhAcceptedConnection}
                onChange={setRhAcceptedConnection}
              />
            </ToggleRow>
            <ToggleRow title="DM Sent" sub="I've already messaged the recruiter directly">
              <Switch
                aria-label="Mark DM sent"
                checked={markDm}
                onChange={(v) => setValue('markDmSent', v, { shouldDirty: true })}
              />
            </ToggleRow>
          </div>
        </Section>

        <Section title="Resume">
          <Field label="Base Resume" full htmlFor="baseResumeId">
            <div className="flex gap-2.5">
              <Select id="baseResumeId" className="flex-1" {...register('baseResumeId')}>
                <option value="">— Select a base resume —</option>
                {(resumes.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.language ? ` (${r.language})` : ''}
                  </option>
                ))}
              </Select>
              <Button type="button" onClick={() => setResumeDialog(true)}>
                Create Resume
              </Button>
            </div>
          </Field>
          {isEdit && (existing.data?.driveResumeDocumentUrl || existing.data?.driveResumeFileId) && (
            <div className="col-span-full rounded border border-mono-e5 border-l-[3px] border-l-mono-2 bg-surface-highlight px-3.5 py-3">
              <div className="mb-1 text-[11px] uppercase tracking-wide text-mono-5">Generated CV</div>
              <div className="text-[13px] text-mono-2">
                {existing.data?.driveResumeFileName ?? 'Generated resume'}
              </div>
              {existing.data?.driveResumeGeneratedAt && (
                <div className="mt-0.5 text-xs text-mono-5">
                  Generated {formatDateTime(existing.data.driveResumeGeneratedAt)}
                </div>
              )}
              {existing.data?.driveResumeDocumentUrl && (
                <a
                  href={existing.data.driveResumeDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-[13px] text-mono-2 underline underline-offset-2 hover:text-mono-0"
                >
                  Open in Google Docs ↗
                </a>
              )}
            </div>
          )}
        </Section>

        <Section title="Notes">
          <Field label="Note" full htmlFor="note">
            <Textarea id="note" rows={4} placeholder="Context, contacts, things to remember…" {...register('note')} />
          </Field>
        </Section>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-mono-e5 pt-[18px]">
          <Button variant="ghost" onClick={() => navigate('/applications')}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting || !stage}>
            {isSubmitting ? <Spinner className="border-mono-5 border-t-mono-w" /> : 'Save'}
          </Button>
        </div>
      </form>

      <Dialog
        open={interviewConfirmation !== null}
        onClose={() => answerInterviewConfirmation(null)}
        title="Did you complete an interview?"
        footer={
          <>
            <Button onClick={() => answerInterviewConfirmation(false)}>No, keep count</Button>
            <Button variant="primary" onClick={() => answerInterviewConfirmation(true)}>Yes, add interview</Button>
          </>
        }
      >
        Did you actually attend an interview for this application? Choose Yes to add one
        completed interview, or No to save the stage without increasing the count.
        Scheduled or cancelled interviews and asynchronous technical tests do not count.
      </Dialog>

      <Dialog
        open={resumeDialog}
        onClose={() => setResumeDialog(false)}
        title="Generate a tailored resume"
        footer={
          <Button variant="primary" onClick={() => setResumeDialog(false)}>
            Got it
          </Button>
        }
      >
        Save this application first, then connect Google Drive under Account Settings to
        generate a tailored resume from your selected base resume.
      </Dialog>
    </Page>
  )
}
