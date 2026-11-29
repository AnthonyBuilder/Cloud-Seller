// Idiomas do site e detecção por país. Compartilhado entre servidor e navegador.
//
// - pt-BR: Brasil (BRL)
// - en-US: EUA e resto do mundo (USD)
// - en-GB: Europa (EUR) — inglês europeu (grafia britânica, datas dia/mês)

export type Locale = 'pt-BR' | 'en-US' | 'en-GB'

export const LOCALES: ReadonlyArray<{ code: Locale; label: string; short: string }> = [
  { code: 'pt-BR', label: 'Português (Brasil)', short: 'PT' },
  { code: 'en-US', label: 'English (United States)', short: 'EN-US' },
  { code: 'en-GB', label: 'English (Europe)', short: 'EN-EU' },
]

export const DEFAULT_LOCALE: Locale = 'pt-BR'

export function isLocale(value: unknown): value is Locale {
  return value === 'pt-BR' || value === 'en-US' || value === 'en-GB'
}

// Europa: UE, EEE, Reino Unido, Suíça e demais países europeus. Todos pagam em EUR e veem o site em inglês europeu.
export const EUROPE_COUNTRIES = new Set([
  // zona do euro
  'AT', 'BE', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
  // UE fora da zona do euro
  'BG', 'CZ', 'DK', 'HU', 'PL', 'RO', 'SE',
  // EEE / EFTA, Reino Unido e outros
  'NO', 'IS', 'LI', 'CH', 'GB', 'AD', 'MC', 'SM', 'VA', 'AL', 'BA', 'ME', 'MK', 'RS', 'XK', 'MD', 'UA',
])

export function isEuropeCountry(country: string | undefined | null) {
  return EUROPE_COUNTRIES.has((country || '').trim().toUpperCase())
}

// País (header x-vercel-ip-country) -> idioma. Sem país, usa o Accept-Language (pt* -> pt-BR).
export function localeForCountry(
  country: string | undefined | null,
  acceptLanguage?: string | null,
): Locale {
  const code = (country || '').trim().toUpperCase()
  if (code === 'BR') return 'pt-BR'
  if (EUROPE_COUNTRIES.has(code)) return 'en-GB'
  if (code) return 'en-US'
  const lang = (acceptLanguage || '').trim().toLowerCase()
  if (lang.startsWith('pt')) return 'pt-BR'
  if (/^en-(gb|ie)/.test(lang)) return 'en-GB'
  return 'en-US'
}

// Idioma da página de pagamento do Stripe.
export function stripeLocaleFor(locale: Locale): 'pt-BR' | 'en' | 'en-GB' {
  return locale === 'pt-BR' ? 'pt-BR' : locale === 'en-GB' ? 'en-GB' : 'en'
}
