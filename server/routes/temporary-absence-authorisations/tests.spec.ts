import { expect, test } from '@playwright/test'
import auth from '../../../integration_tests/mockApis/auth'
import componentsApi from '../../../integration_tests/mockApis/componentsApi'
import { signIn } from '../../../integration_tests/steps/signIn'
import {
  stubGetAbsenceCategoryFilters,
  stubSearchTapAuthorisation,
} from '../../../integration_tests/mockApis/externalMovementsApi'
import { BrowseTapAuthorisationsPage } from './test.page'
import { verifyAuditEvents } from '../../../integration_tests/steps/verifyAuditEvents'

test.describe('/temporary-absence-authorisations', () => {
  test.beforeAll(async () => {
    await Promise.all([
      auth.stubSignIn(),
      componentsApi.stubComponents(),
      stubGetAbsenceCategoryFilters({
        types: [],
        subTypes: [],
        reasons: [],
        workTypes: [],
      }),
    ])
  })

  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('should show search TAP occurrences page', async ({ page }) => {
    await stubSearchTapAuthorisation({
      metadata: { totalElements: 27 },
      content: [
        {
          id: 'authorisation-id-1',
          person: {
            personIdentifier: 'A9965EA',
            firstName: 'PRISONER-NAME',
            lastName: 'PRISONER-SURNAME',

            cellLocation: '2-1-005',
          },
          status: { code: 'APPROVED', description: 'Approved' },
          absenceType: {
            code: 'RR',
            description: 'Restricted ROTL (Release on Temporary Licence)',
          },
          absenceSubType: {
            code: 'RDR',
            description: 'RDR (Resettlement Day Release)',
            hintText: 'For prisoners to carry out activities linked to objectives in their sentence plan.',
          },
          absenceReasonCategory: { code: 'PW', description: 'Paid work' },
          absenceReason: { code: 'R15', description: 'IT and communication' },
          repeat: false,
          start: '2001-01-01',
          end: '2001-01-01',
          locations: [{ uprn: 1001, description: 'Random Street, UK' }],
          occurrenceCount: 1,
          absenceCategorisation:
            'Restricted ROTL (Release on Temporary Licence) > RDR (Resettlement Day Release) > Paid work > IT and communication',
          accompaniedBy: { code: 'U', description: 'Unaccompanied' },
        },
        {
          id: 'authorisation-id-2',
          person: {
            personIdentifier: 'A9965EB',
            firstName: 'ANOTHER',
            lastName: 'Name',

            cellLocation: '2-1-005',
          },
          status: { code: 'PENDING', description: 'To be reviewed' },
          absenceType: {
            code: 'PP',
            description: 'Police production',
          },
          repeat: true,
          start: '2001-01-02',
          end: '2001-03-01',
          locations: [
            { uprn: 1001, description: 'Random Street, UK' },
            { uprn: 1002, description: 'Random Street 2, UK' },
          ],
          occurrenceCount: 12,
          absenceCategorisation: 'Police production',
          accompaniedBy: { code: 'U', description: 'Unaccompanied' },
        },
      ],
    })
    await page.goto(
      `/temporary-absence-authorisations?searchTerm=test&start=01/01/2001&end=02/01/2001&page=2&status=APPROVED`,
    )

    // verify page content
    const testPage = await new BrowseTapAuthorisationsPage(page).verifyContent()

    // verify query strings are populated into filter fields
    await expect(testPage.searchField()).toBeVisible()
    await expect(testPage.searchField()).toHaveValue('test')
    await expect(testPage.startDateField()).toBeVisible()
    await expect(testPage.startDateField()).toHaveValue('01/01/2001')
    await expect(testPage.endDateField()).toBeVisible()
    await expect(testPage.endDateField()).toHaveValue('02/01/2001')
    await expect(testPage.statusCheckbox()).toBeChecked()

    // verify search results are rendered
    await expect(page.getByText('Showing 26 to 27 of 27 total results')).toHaveCount(2)
    await testPage.verifyTableRow(1, [
      /Prisoner-Surname, Prisoner-Name(.*)A9965EA/,
      '1 January 2001',
      '1 January 2001',
      'Restricted ROTL (Release on Temporary Licence) > RDR (Resettlement Day Release) > Paid work > IT and communication',
      'Random Street, UK',
      'Unaccompanied',
      'Single',
      'Approved',
    ])
    await testPage.verifyTableRow(2, [
      /Name, Another(.*)A9965EB/,
      '2 January 2001',
      '1 March 2001',
      'Police production',
      'Multiple locations',
      'Unaccompanied',
      'Repeating (12 occurrences)',
      'To be reviewed',
    ])

    // verify validation error
    await testPage.startDateField().fill('25/12/2001')
    await testPage.clickButton('Apply filters')
    await testPage.link('Enter a valid date range').click()
    await expect(testPage.startDateField()).toBeFocused()
    await expect(page.getByText('Enter a valid filter to search and view temporary absence plans.')).toBeVisible()

    // verify audit event
    await verifyAuditEvents([
      {
        what: 'PAGE_VIEW__SEARCH_TEMPORARY_ABSENCE_AUTHORISATIONS',
        subjectType: 'SEARCH_TERM',
        subjectId: 'test',
        details:
          '{"pageUrl":"/temporary-absence-authorisations?searchTerm=test&start=01%2F01%2F2001&end=02%2F01%2F2001&page=2&status=APPROVED","pageName":"SEARCH_TEMPORARY_ABSENCE_AUTHORISATIONS","query":"test","activeCaseLoadId":"LEI"}',
        service: 'hmpps-external-movements-ui',
        who: 'USER1',
        correlationId: expect.any(String),
        when: expect.any(String),
      },
    ])
  })

  test('should not search TAP authorisations if start and end date are missing and the search term is not a invalid prison number', async ({
    page,
  }) => {
    await page.goto(`/temporary-absence-authorisations?searchTerm=AA1234BB&start=&end=&page=2&status=APPROVED`)

    // verify page content
    const testPage = new BrowseTapAuthorisationsPage(page)

    // verify validation errors
    await testPage.link('Enter or select a start date from').click()
    await expect(testPage.startDateField()).toBeFocused()
    await testPage.link('Enter or select a end date to').click()
    await expect(testPage.endDateField()).toBeFocused()

    await expect(page.getByText('Enter a valid filter to search and view temporary absence plans.')).toBeVisible()
  })

  test('should not search TAP authorisations if date range is over 31 days and the search term is not a invalid prison number', async ({
    page,
  }) => {
    await page.goto(
      `/temporary-absence-authorisations?searchTerm=&start=01/01/2001&end=01/03/2001&page=2&status=APPROVED`,
    )

    // verify page content
    const testPage = new BrowseTapAuthorisationsPage(page)

    // verify validation errors
    await testPage.link('Enter a date range less than 31 days').click()
    await expect(testPage.endDateField()).toBeFocused()

    await expect(page.getByText('Enter a valid filter to search and view temporary absence plans.')).toBeVisible()
  })
})
