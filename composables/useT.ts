import { MESSAGES } from '~/locales'
import type { Locale } from '~/utils/locale'

type Params = Record<string, string | number>

function interpolate(message: string, params?: Params) {
  if (!params) return message
  return message.replace(/\{(\w+)\}/g, (_, name: string) => (name in params ? String(params[name]) : `{${name}}`))
}

// Tradução: t('area.chave', { nome }) e tp('area.chave', quantidade) para plurais (chave.one / chave.other).
// Chave ausente cai para en-US e depois pt-BR; sem nenhuma, mostra a própria chave.
export function useT() {
  const { locale } = useLocale()

  function lookup(key: string, current: Locale) {
    return MESSAGES[current]?.[key] ?? MESSAGES['en-US']?.[key] ?? MESSAGES['pt-BR']?.[key]
  }

  function t(key: string, params?: Params) {
    return interpolate(lookup(key, locale.value) ?? key, params)
  }

  function tp(key: string, count: number, params?: Params) {
    const rule = new Intl.PluralRules(locale.value).select(count) === 'one' ? 'one' : 'other'
    return interpolate(lookup(`${key}.${rule}`, locale.value) ?? key, { count, ...params })
  }

  return { t, tp, locale }
}
