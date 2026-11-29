import { DEFAULT_LOCALE, LOCALES, isLocale, localeForCountry, type Locale } from '~/utils/locale'

// Idioma do visitante: escolha manual (cookie) > país detectado pela Vercel > idioma do navegador > en-US.
export function useLocale() {
  const cookie = useCookie<string | null>('cs_locale', {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
    default: () => null,
  })

  const detected = useState<Locale>('cs-detected-locale', () => {
    const headers = useRequestHeaders(['x-vercel-ip-country', 'accept-language'])
    return localeForCountry(headers['x-vercel-ip-country'], headers['accept-language'])
  })

  const locale = computed<Locale>(() => (isLocale(cookie.value) ? cookie.value : detected.value || DEFAULT_LOCALE))

  function setLocale(next: Locale) {
    if (isLocale(next)) cookie.value = next
  }

  return { locale, setLocale, locales: LOCALES }
}
