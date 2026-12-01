import { test, expect, setupAuthed } from './support/fixtures'

test('the table shows the outcome when closed, the stage when open and a ghosting tag', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications')

  await expect(page.getByRole('row', { name: /Frontend Engineer II/ })).toContainText('Rejeitada')
  await expect(page.getByRole('row', { name: /Senior Frontend Engineer/ })).toContainText('Teste técnico')
  const ghosted = page.getByRole('row', { name: /Design Systems Lead/ })
  await expect(ghosted).toContainText('Candidatura enviada')
  await expect(ghosted).toContainText('ghosting')
  await expect(page.getByRole('row', { name: /UX Engineer/ })).not.toContainText('ghosting')
})

test('legacy records and responses without a stage fall back to the legacy text', async ({ page }) => {
  await setupAuthed(page)
  await page.route('**/api/v1/applications?**', (route) =>
    route.fulfill({
      json: {
        applications: [
          { id: 'l1', vacancyName: 'Legacy Role', status: 'Approved?', legacyStatus: 'Approved?', stage: null, archived: false },
          { id: 'l2', vacancyName: 'Race Role', status: 'RH', archived: false },
        ],
        pageNumber: 0,
        pageSize: 12,
        totalElements: 2,
        totalPages: 1,
      },
    }),
  )
  await page.goto('/applications')

  await expect(page.getByRole('row', { name: /Legacy Role/ })).toContainText('Approved?')
  await expect(page.getByRole('row', { name: /Race Role/ })).toContainText('RH')
})

test('the board groups open applications by stage and closed ones together', async ({ page }) => {
  await setupAuthed(page)
  await page.goto('/applications')
  await page.getByRole('tab', { name: 'Board' }).click()

  const column = (name: string) => page.getByRole('region', { name })
  await expect(column('Candidatura enviada')).toContainText('Product Designer, Growth')
  await expect(column('Teste técnico')).toContainText('Senior Frontend Engineer')
  await expect(column('Encerradas')).toContainText('Frontend Engineer II')
  await expect(column('Encerradas')).toContainText('Rejeitada')
  await expect(page.getByRole('region', { name: 'Status antigo' })).toHaveCount(0)
})
