import type { Locale } from '~/utils/locale'
import type { Messages } from './types'

import ptBRCommon from './pt-BR/common'
import ptBRMarketing from './pt-BR/marketing'
import ptBRAuth from './pt-BR/auth'
import ptBRBilling from './pt-BR/billing'
import ptBRDashboard from './pt-BR/dashboard'
import ptBRLegal from './pt-BR/legal'
import ptBRExtras from './pt-BR/extras'

import enUSCommon from './en-US/common'
import enUSMarketing from './en-US/marketing'
import enUSAuth from './en-US/auth'
import enUSBilling from './en-US/billing'
import enUSDashboard from './en-US/dashboard'
import enUSLegal from './en-US/legal'
import enUSExtras from './en-US/extras'

import enGBCommon from './en-GB/common'
import enGBMarketing from './en-GB/marketing'
import enGBAuth from './en-GB/auth'
import enGBBilling from './en-GB/billing'
import enGBDashboard from './en-GB/dashboard'
import enGBLegal from './en-GB/legal'

const ptBR: Messages = {
  ...ptBRCommon, ...ptBRMarketing, ...ptBRAuth, ...ptBRBilling, ...ptBRDashboard, ...ptBRLegal, ...ptBRExtras,
}

const enUS: Messages = {
  ...enUSCommon, ...enUSMarketing, ...enUSAuth, ...enUSBilling, ...enUSDashboard, ...enUSLegal, ...enUSExtras,
}

// Inglês europeu = inglês dos EUA + ajustes (grafia britânica, EUR, IVA, datas).
const enGB: Messages = {
  ...enUS,
  ...enGBCommon, ...enGBMarketing, ...enGBAuth, ...enGBBilling, ...enGBDashboard, ...enGBLegal,
}

export const MESSAGES: Record<Locale, Messages> = {
  'pt-BR': ptBR,
  'en-US': enUS,
  'en-GB': enGB,
}
