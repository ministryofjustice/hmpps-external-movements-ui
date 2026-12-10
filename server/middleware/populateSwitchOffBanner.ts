import type { NextFunction, Request, Response } from 'express'
import { format } from 'date-fns'

export type SwitchOffBanner = {
  html: string
}

export const populateSwitchOffBanner = (_req: Request, res: Response, next: NextFunction) => {
  const dateString = format(new Date(), 'yyyy-MM-dd')

  if (dateString < '2027-01-17') {
    res.locals.switchOffBanner = {
      html: 'Following the rollout of the transfers service on DPS, the corresponding Transfers NOMIS screens will be switched off at your prison on Wed 17 Jan 2027. This means you can only use DPS to schedule and plan Transfers from this date. If you need access, contact your Local System Administrator for either the view only role or management role. Information and guidance can be found on our <a class="govuk-link" target="_blank" href="https://justiceuk.sharepoint.com/:u:/r/sites/prisons-digital/SitePages/External%20Movements%20-%20Transfers.aspx?d=w56ba4aaa39d0463c92e0ad70a7c22698&csf=1&web=1&e=usHP6E">SharePoint page</a>, but if you have any further questions, please contact us at <a href="mailto:external-movements-rollout@justice.gov.uk">external-movements-rollout@justice.gov.uk</a>.',
    }
  } else if (dateString < '2027-02-17') {
    res.locals.switchOffBanner = {
      html: 'We have switched off the Transfer screens on NOMIS. You must now use DPS to schedule and plan Transfers by selecting the ‘external movements’ tile on the DPS homepage. If you need access, contact your Local System Administrator for either the view only role or management role. Information and guidance can be found on our <a class="govuk-link" target="_blank" href="https://justiceuk.sharepoint.com/:u:/r/sites/prisons-digital/SitePages/External%20Movements%20-%20Transfers.aspx?d=w56ba4aaa39d0463c92e0ad70a7c22698&csf=1&web=1&e=usHP6E">SharePoint page</a>, but if you have any further questions, please contact us at <a href="mailto:external-movements-rollout@justice.gov.uk">external-movements-rollout@justice.gov.uk</a>.',
    }
  }
  next()
}
