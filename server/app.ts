import express, { NextFunction, Request, Response } from 'express'
import { getFrontendComponents, retrieveCaseLoadData } from '@ministryofjustice/hmpps-connect-dps-components'
import * as Sentry from '@sentry/node'
import { telemetryMiddleware } from '@ministryofjustice/hmpps-azure-telemetry'
import config from './config'

import nunjucksSetup from './utils/nunjucksSetup'
import errorHandler from './errorHandler'
import authorisationMiddleware from './middleware/authorisationMiddleware'

import setUpAuthentication from './middleware/setUpAuthentication'
import setUpCsrf from './middleware/setUpCsrf'
import setUpCurrentUser from './middleware/setUpCurrentUser'
import setUpHealthChecks from './middleware/setUpHealthChecks'
import setUpStaticResources from './middleware/setUpStaticResources'
import setUpWebRequestParsing from './middleware/setupRequestParsing'
import setUpWebSecurity from './middleware/setUpWebSecurity'
import setUpWebSession from './middleware/setUpWebSession'
import sentryMiddleware from './middleware/sentryMiddleware'

import routes from './routes'
import type { Services } from './services'
import logger from '../logger'
import { auditPageViewMiddleware } from './middleware/audit/auditPageViewMiddleware'
import { auditApiCallMiddleware } from './middleware/audit/auditApiCallMiddleware'
import PrisonerImageController from './routes/prisonerImageController'
import { handleApiError } from './middleware/validation/handleApiError'
import { permissionsMiddleware } from './middleware/permissions/permissionsMiddleware'
import { AuthorisedRoles } from './middleware/permissions/populateUserPermissions'
import { handleJsonErrorResponse, jsonErrorMiddleware } from './middleware/handleJsonErrorResponse'
import { populateEnabledFeatures } from './utils/featureFlag'
import { AccessibilityStatementRoutes } from './routes/accessibility-statement/routes'

export default function createApp(services: Services): express.Application {
  const app = express()

  const frontendComponentsMiddleware = getFrontendComponents({
    logger,
    requestOptions: { includeSharedData: true },
    componentApiConfig: config.apis.componentApi,
    dpsUrl: config.serviceUrls.digitalPrison,
  })

  app.set('json spaces', 2)
  app.set('trust proxy', true)
  app.set('port', process.env.PORT || 3000)

  app.use(sentryMiddleware())
  app.use(setUpHealthChecks(services.applicationInfo))
  app.use(setUpWebSecurity())
  app.use(setUpWebSession())
  app.use(setUpWebRequestParsing())
  app.use(setUpStaticResources())
  nunjucksSetup(app)
  app.use(setUpAuthentication())
  app.get('*any', auditPageViewMiddleware(services.auditService))
  app.post('*any', auditApiCallMiddleware(services.auditService))

  app.get('/auth-error', frontendComponentsMiddleware, (_req, res) => {
    res.status(401)
    return res.render('autherror')
  })

  app.use('/accessibility-statement', frontendComponentsMiddleware, AccessibilityStatementRoutes())

  app.use(
    authorisationMiddleware([
      AuthorisedRoles.EXTERNAL_MOVEMENTS_TAP_RO,
      AuthorisedRoles.EXTERNAL_MOVEMENTS_TAP_RW,
      AuthorisedRoles.TRANSFER_SCHEDULER_RO,
      AuthorisedRoles.TRANSFER_SCHEDULER_RW,
      AuthorisedRoles.RELEASE_SCHEDULER_RO,
      AuthorisedRoles.RELEASE_SCHEDULER_RW,
    ]),
  )
  app.use(setUpCsrf())
  app.use(setUpCurrentUser())
  app.use(jsonErrorMiddleware)

  app.get('/api/addresses/find/:query', async (req: Request<{ query: string }>, res: Response) => {
    try {
      const results = await services.osPlacesAddressService.getAddressesMatchingQuery(req.params.query, {
        osPlacesQueryParamOverrides: { dataset: 'LPI' },
        fuzzyMatchOptionOverrides: {
          shouldSort: true,
          threshold: 0.2,
          useExtendedSearch: true,
          ignoreLocation: true,
          keys: [{ name: 'addressString' }],
        },
      })
      res.json({ status: 200, results })
    } catch (error) {
      res.jsonError(error as { status?: number; message: string })
    }
  })

  app.get(/(.*)/, frontendComponentsMiddleware)

  app.use((_req, res, next) => {
    res.notFound = () => res.status(404).render('pages/not-found')
    res.notAuthorised = () => res.status(403).render('pages/not-authorised')
    res.conflict = () => res.status(409).render('pages/conflict')
    next()
  })

  app.use(
    retrieveCaseLoadData({
      logger,
      prisonApiConfig: config.apis.prisonApi,
    }),
  )

  app.get('/prisoner-image/:prisonNumber', new PrisonerImageController(services.prisonApiService).GET)

  app.use(populateEnabledFeatures)

  app.use(
    telemetryMiddleware.addUserMetadataToTelemetry({
      getAttributes: (req: Request) => ({ username: req.user?.username }),
    }),
  )

  app.get(/(.*)/, permissionsMiddleware)
  app.use(routes(services))

  if (config.sentry.dsn) Sentry.setupExpressErrorHandler(app)

  app.use((_req, res) => res.notFound())

  // Error handlers must go after `Sentry.setupExpressErrorHandler(app)` for errors to be captured by Sentry
  app.use(handleJsonErrorResponse)
  app.use((error: { message?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (error?.message === 'NOT_AUTHORISED' || error?.status === 403) {
      res.notAuthorised()
    } else {
      next(error)
    }
  })
  app.use(handleApiError)
  app.use(errorHandler(process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'e2e-test'))

  return app
}
