import { test, expect, setupAuthed } from './support/fixtures'

const LEGACY = {
  id: 'app-legacy',
  vacancyName: 'Legacy Role',
  organization: 'Old Co',
  status: 'Approved?',
  legacyStatus: 'Approved?',
  stage: null,
  outcome: null,
  waitingOn: null,
  ghosting: false,
  applicationDate: new Date().toISOString(),
  archived: false,
  recruiterDmReminderEnabled: false,
}

test('a legacy record cannot be saved until a stage is chosen', async ({ page }) => {
  await setupAuthed(page)
  await page.route('**/api/v1/applications/app-legacy', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: LEGACY })
      : route.fulfill({ json: { ...LEGACY, ...route.request().postDataJSON() } }),
  )
  await page.goto('/applications/app-legacy/edit')

  await expect(page.getByText('Status antigo: "Approved?". Escolha a etapa para salvar.')).toBeVisible()
  await page.getByLabel('Note', { exact: true }).fill('only a note')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()

  await page.getByLabel('Stage *', { exact: true }).selectOption('OFFER')
  await page.getByLabel('Outcome', { exact: true }).selectOption('HIRED')
  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/applications/app-legacy'))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('dialog', { name: 'Did you complete an interview?' }).getByRole('button', { name: 'No, keep count' }).click()
  const body = (await request).postDataJSON()
  expect(body).toMatchObject({ stage: 'OFFER', outcome: 'HIRED', waitingOn: null })
  expect(body).not.toHaveProperty('status')
})

test('a new application starts as sent and waiting on the company', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications/new')

  await expect(page.getByLabel('Stage *', { exact: true })).toHaveValue('APPLIED')
  await expect(page.getByLabel('Outcome', { exact: true })).toHaveValue('')
  await expect(page.getByRole('radio', { name: 'Empresa' })).toBeChecked()

  await page.getByLabel('Vacancy Name').fill('Platform Engineer')
  await page.getByLabel('Application Date').fill('2026-11-30')
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/applications'))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await request).postDataJSON()).toMatchObject({ stage: 'APPLIED', outcome: null, waitingOn: 'COMPANY' })
})

test('a draft clears the date and can only be withdrawn', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications/app-2/edit')

  await page.getByLabel('Stage *', { exact: true }).selectOption('DRAFT')
  await expect(page.getByLabel('Application Date')).toBeDisabled()
  const outcomes = await page.getByLabel('Outcome', { exact: true }).locator('option').allTextContents()
  expect(outcomes).toEqual(['Em andamento', 'Desisti'])
  await expect(page.getByRole('radio', { name: 'Empresa' })).toHaveCount(0)

  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/applications/app-2'))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await request).postDataJSON()).toMatchObject({ stage: 'DRAFT', applicationDate: null })
})

test('closing hides waiting-on and sends it as null; hired needs an offer', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications/app-1/edit')

  const outcomeOptions = () => page.getByLabel('Outcome', { exact: true }).locator('option').allTextContents()
  expect(await outcomeOptions()).not.toContain('Contratado')
  await page.getByLabel('Stage *', { exact: true }).selectOption('OFFER')
  expect(await outcomeOptions()).toContain('Contratado')

  await page.getByLabel('Outcome', { exact: true }).selectOption('ROLE_CANCELLED')
  await expect(page.getByRole('radio', { name: 'Empresa' })).toHaveCount(0)
  const request = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/applications/app-1'))
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('dialog', { name: 'Did you complete an interview?' }).getByRole('button', { name: 'No, keep count' }).click()
  expect((await request).postDataJSON()).toMatchObject({ stage: 'OFFER', outcome: 'ROLE_CANCELLED', waitingOn: null })
})

test('a hired record opens with its outcome selected', async ({ page }) => {
  await setupAuthed(page)
  await page.route('**/api/v1/applications/app-hired', (route) =>
    route.fulfill({
      json: {
        id: 'app-hired', vacancyName: 'Hired Role', status: 'Approved', stage: 'OFFER', outcome: 'HIRED',
        waitingOn: null, ghosting: false, applicationDate: new Date().toISOString(), archived: false,
      },
    }),
  )
  await page.goto('/applications/app-hired/edit')
  await expect(page.getByLabel('Outcome', { exact: true })).toHaveValue('HIRED')
  await expect(page.getByLabel('Stage *', { exact: true })).toHaveValue('OFFER')
})

test('an open stage without an application date is caught in the form', async ({ page }) => {
  await setupAuthed(page)
  await page.route('**/api/v1/applications/app-nodate', (route) =>
    route.fulfill({
      json: {
        id: 'app-nodate', vacancyName: 'No Date Role', status: 'RH', legacyStatus: 'RH', stage: null,
        outcome: null, waitingOn: null, ghosting: false, applicationDate: null, archived: false,
      },
    }),
  )
  const puts: unknown[] = []
  page.on('request', (r) => { if (r.method() === 'PUT') puts.push(r.postDataJSON()) })
  await page.goto('/applications/app-nodate/edit')
  await page.getByLabel('Stage *', { exact: true }).selectOption('APPLIED')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Application date is required')).toBeVisible()
  expect(puts).toEqual([])
})

test('a legacy record without any old status still explains the disabled save', async ({ page }) => {
  await setupAuthed(page)
  const bare = { ...LEGACY, status: null, legacyStatus: null }
  await page.route('**/api/v1/applications/app-legacy', (route) => route.fulfill({ json: bare }))
  await page.goto('/applications/app-legacy/edit')

  await expect(page.getByText('Status antigo. Escolha a etapa para salvar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
})

test('the waiting-on radios are named by their option and grouped under the field label', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications/new')

  const group = page.getByRole('group', { name: 'Waiting on' })
  await expect(group.getByRole('radio', { name: 'Empresa', exact: true })).toBeChecked()
  await expect(group.getByRole('radio', { name: 'Eu', exact: true })).toBeVisible()
})
