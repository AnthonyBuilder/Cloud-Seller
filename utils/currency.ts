import type { Currency } from './plan-catalog'
import { EUROPE_COUNTRIES, type Locale } from './locale.ts'

export type PaymentProviderName = 'stripe' | 'mercadopago'

export function isCurrency(value: unknown): value is Currency {
  return value === 'BRL' || value === 'USD' || value === 'EUR'
}

export function enabledCurrencies(enableEur: boolean): Currency[] {
  return enableEur ? ['BRL', 'USD', 'EUR'] : ['BRL', 'USD']
}

// País (ISO 3166-1 alfa-2, ex.: header x-vercel-ip-country) -> moeda.
// Brasil: BRL. Europa (UE, EEE, Reino Unido, Suíça...): EUR. Demais países: USD.
// Sem país, usa o idioma do navegador (pt-BR -> BRL; en-GB -> EUR).
export function currencyForCountry(
  country: string | undefined | null,
  options: { enableEur?: boolean; acceptLanguage?: string | null } = {},
): Currency {
  const code = (country || '').trim().toUpperCase()
  if (code === 'BR') return 'BRL'
  if (EUROPE_COUNTRIES.has(code)) return options.enableEur ? 'EUR' : 'USD'
  if (!code) {
    const lang = (options.acceptLanguage || '').trim().toLowerCase()
    if (lang.startsWith('pt')) return 'BRL'
    if (options.enableEur && /^en-(gb|ie)/.test(lang)) return 'EUR'
  }
  return 'USD'
}

export function providerForCurrency(currency: Currency): PaymentProviderName {
  return currency === 'BRL' ? 'mercadopago' : 'stripe'
}

// Só para assinaturas antigas sem moeda gravada (Stripe sempre foi USD até a chegada do EUR).
export function currencyForProvider(provider: PaymentProviderName): Currency {
  return provider === 'mercadopago' ? 'BRL' : 'USD'
}

// Formata o valor no padrão do idioma da tela (R$ 14,90 · $3.99 · €3.69).
export function formatMoney(cents: number, currency: Currency, locale: Locale = 'pt-BR') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}
