// Text for the web app comes from the shared phrasebook in @kowloon/client,
// the same catalog the mobile app uses. It's bundled, so there's no fetch and
// no flash of raw keys on first paint.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { i18nOptions } from '@kowloon/client/locales'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nOptions,
    react: { useSuspense: false },
  })

// Keep <html lang> in step with the language in use (screen readers pick
// their voice from it).
const syncLang = (lng) => {
  if (typeof document !== 'undefined' && lng) document.documentElement.lang = lng
}
syncLang(i18n.resolvedLanguage || i18n.language)
i18n.on('languageChanged', syncLang)

export default i18n
