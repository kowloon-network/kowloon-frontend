// Text for the web app comes from the shared phrasebook in @kowloon/client,
// the same catalog the mobile app uses. It's bundled, so there's no fetch and
// no flash of raw keys on first paint.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { i18nOptions, isRtlLanguage, chosenLanguage, switchLanguage } from '@kowloon/client/locales'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nOptions,
    react: { useSuspense: false },
  })

// Keep <html lang> and <html dir> in step with the language in use (screen
// readers pick their voice from lang; dir mirrors the layout for Arabic,
// Hebrew, etc.). localStorage "kowloon_dir" = "rtl" | "ltr" forces a
// direction, for checking the mirrored layout before a translation exists.
const forcedDir = () => {
  try {
    const v = localStorage.getItem('kowloon_dir')
    return v === 'rtl' || v === 'ltr' ? v : null
  } catch {
    return null
  }
}
const syncLang = (lng) => {
  if (typeof document === 'undefined' || !lng) return
  document.documentElement.lang = lng
  document.documentElement.dir = forcedDir() || (isRtlLanguage(lng) ? 'rtl' : 'ltr')
}
syncLang(i18n.resolvedLanguage || i18n.language)
i18n.on('languageChanged', syncLang)

// Only English is bundled; any other detected language loads its catalog
// now (English shows until it arrives).
if (i18n.language && !i18n.language.startsWith('en')) switchLanguage(i18n, i18n.language)

// The signed-in person's language preference (prefs.lang): a language code,
// or "" = Automatic (the browser's language). Called by app/LanguageSync.jsx
// whenever the saved preference changes. The detector caches the choice in
// localStorage, so the next visit opens in it before sign-in finishes.
let appliedPref
export function applyLanguagePref(pref) {
  const value = pref || ''
  if (value === appliedPref) return
  appliedPref = value
  const code = chosenLanguage(value)
  if (code) {
    switchLanguage(i18n, code)
    return
  }
  // Automatic: forget a cached choice and detect from the browser again.
  try {
    localStorage.removeItem('i18nextLng')
  } catch {
    // storage blocked: detection still falls through to the browser
  }
  i18n.changeLanguage().then(() => switchLanguage(i18n, i18n.language))
}

export default i18n
