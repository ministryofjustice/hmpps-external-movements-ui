import { test } from '@playwright/test'
import componentsApi from '../../../integration_tests/mockApis/componentsApi'
import { signIn } from '../../../integration_tests/steps/signIn'
import { AccessibilityStatementHomepage } from './test.page'
import auth from '../../../integration_tests/mockApis/auth'

test.describe('accessibility-statement', () => {
  test.beforeEach(async () => {
    await Promise.all([auth.stubSignIn(), componentsApi.stubComponents()])
  })

  test('should render accessibility statement page without role check', async ({ page }) => {
    await signIn(page, { name: 'A TestUser', roles: [] })
    await page.goto('/accessibility-statement')
    await new AccessibilityStatementHomepage(page).verifyContent()
  })
})
