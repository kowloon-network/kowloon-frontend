// LanguageSync -- side-effect component mounted inside Provider.
// Switches the interface to the signed-in person's language preference
// (prefs.lang; "" = Automatic) when it loads or changes. Signed out, the
// browser's language is used. Renders nothing.

import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { applyLanguagePref } from '../i18n'

export default function LanguageSync() {
  const signedIn = useSelector((state) => !!state.auth.user?.id)
  const pref = useSelector((state) => state.auth.user?.prefs?.lang)

  useEffect(() => {
    if (signedIn) applyLanguagePref(pref)
  }, [signedIn, pref])

  return null
}
