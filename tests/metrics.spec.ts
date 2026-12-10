import { test, expect, setupAuthed } from './support/fixtures'

test.describe('Metrics', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthed(page)
    await page.goto('/metrics')
  })

  test('renders the monochrome chart panels', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Metrics' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Conversion Funnel' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Applications by Stage' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Weekly Application Volume' })).toBeVisible()
  })

  test('the funnel counts the furthest stage each application reached', async ({ page }) => {
    const funnel = page.locator('section', {
      has: page.getByRole('heading', { name: 'Conversion Funnel' }),
    })
    const step = (label: string) =>
      funnel.locator('div.flex.items-center', { has: page.getByText(label, { exact: true }) }).first()
    // Seed, last 90 days: 10 dated applications (drafts have no date).
    await expect(step('Total')).toContainText('10')
    await expect(step('Candidatura enviada')).toContainText('10')
    await expect(step('Contato')).toContainText('5')
    await expect(step('Teste técnico')).toContainText('3')
    await expect(step('Entrevistas')).toContainText('1')
    await expect(step('Proposta')).toContainText('1')
    await expect(step('Contratado')).toContainText('0')
  })

  test('the breakdown has one bar per stage and per outcome', async ({ page }) => {
    const bars = page.locator('section', {
      has: page.getByRole('heading', { name: 'Applications by Stage' }),
    })
    await expect(bars.getByText('Candidatura enviada', { exact: true })).toBeVisible()
    await expect(bars.getByText('Rejeitada', { exact: true })).toBeVisible()
  })
})
