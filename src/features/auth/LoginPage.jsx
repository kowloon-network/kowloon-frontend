import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { loginAsync, clearError } from './authSlice'
import Field from '../../components/ui/Field'
import Button from '../../components/ui/Button'
import { Heading, Eyebrow } from '../../components/ui/Heading'
import AuthSplash from '../../components/auth/AuthSplash'
import { setActiveTheme } from '../theme/themeSlice'
import { useIsDesktop } from '../../hooks/useIsDesktop'

const FIXED_SERVER = import.meta.env.VITE_SERVER_URL || window.KOWLOON_CONFIG?.apiUrl || window.location.origin
const OWN_DOMAIN = (() => {
  try { return new URL(FIXED_SERVER).hostname } catch { return window.location.hostname }
})()

// Parses "@user@domain", "user@domain", or a bare "user" (this site).
function parseKowloonId(raw) {
  const s = String(raw || '').trim().replace(/^@/, '')
  const parts = s.split('@')
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { username: parts[0], domain: parts[1].toLowerCase() }
  }
  return { username: s, domain: null }
}

// Cross-server sign-in is switched off (2026-11-29): someone who types an ID
// from another server is simply sent to that server's own login page. Their
// account lives there, and they use Kowloon through it.
function goToHomeServer(domain) {
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(domain)) return
  window.location.href = `https://${domain}/login`
}

// Only ever go back to a page on THIS site: "/something", never
// "//evil.example" or "/\\evil.example", which browsers treat as another
// site (2026-11-29 audit: open redirect after login).
function safeReturnPath(raw) {
  if (!raw) return '/'
  let p
  try { p = decodeURIComponent(raw) } catch { return '/' }
  if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//') || p.startsWith('/\\')) return '/'
  return p
}

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user, sessionChecked, status, error } = useSelector((state) => state.auth)
  const { t } = useTranslation()
  // Two AuthSplash spots (desktop panel / mobile banner) are mutually
  // exclusive by viewport — only mount the one that's actually visible, so
  // its animation loop doesn't run twice at once just because a plain CSS
  // `hidden` class is hiding the other copy.
  const isDesktop = useIsDesktop()

  const [serverUrl, setServerUrl] = useState(FIXED_SERVER || '')
  const [username, setUsername]   = useState('')
  const [password, setPassword]   = useState('')

  const successMsg = searchParams.get('verified') === 'success'
    ? 'Email verified! You can now sign in.'
    : searchParams.get('reset') === 'success'
    ? 'Password updated. Sign in with your new password.'
    : null
  // Set by the client's session-expiry handler when a token stopped working (#57).
  const expiredMsg = searchParams.get('expired') === '1'
    ? 'Your session expired. Please sign in again.'
    : null

  const returnTo = searchParams.get('return_to')

  useEffect(() => { dispatch(clearError()) }, [dispatch])
  useEffect(() => {
    if (sessionChecked && user) {
      // Your saved theme follows you to this browser (2026-11-29 audit).
      if (user?.prefs?.theme && !window.location.hostname.startsWith('pics.')) {
        dispatch(setActiveTheme(user.prefs.theme))
      }
      navigate(safeReturnPath(returnTo), { replace: true })
    }
  }, [sessionChecked, user, navigate, returnTo, dispatch])

  const isLoading = status === 'loading'

  // Recomputed on every keystroke so the form can drop the password field
  // (and its `required` attribute) the moment a foreign domain is typed —
  // it's never needed here, since a foreign ID redirects to its own home
  // server's login page instead of collecting a password on this page.
  const { domain: foreignDomain } = parseKowloonId(username)
  const isForeign = !!(foreignDomain && foreignDomain !== OWN_DOMAIN)

  const handleSubmit = (e) => {
    e.preventDefault()
    const { username: parsedUsername, domain } = parseKowloonId(username)
    if (domain && domain !== OWN_DOMAIN) {
      goToHomeServer(domain)
      return
    }
    dispatch(loginAsync({ serverUrl: serverUrl.trim(), username: parsedUsername, password }))
  }

  if (!sessionChecked) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <Eyebrow className="animate-pulse">
          {t('common.loading', { defaultValue: 'Loading…' })}
        </Eyebrow>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-base-200 flex items-stretch">

      {/* Left — decorative panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-secondary flex-col justify-between p-12 relative overflow-hidden">
        {isDesktop ? <AuthSplash /> : null}
        {/* Scrim — the animated scene behind is colorful in both day and
            night modes; this guarantees the overlaid text stays legible
            regardless of which scene is showing. */}
        <div className="absolute inset-0" style={{
          background: 'linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0.15) 40%, rgba(0,0,0,0.45))',
        }} />

        <div className="relative z-10">
          <div className="w-12 h-1 bg-primary mb-8" />
          <Eyebrow className="text-white/70">
            {t('app.tagline', { defaultValue: 'Your space on the open web' })}
          </Eyebrow>
        </div>

        <div className="relative z-10">
          <Heading as="h1" className="text-9xl leading-none tracking-wide text-white">
            KOWLOON
          </Heading>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/20" />
            <Eyebrow className="text-white/50">kwln.org</Eyebrow>
          </div>
        </div>

        <div className="relative z-10">
          <p className="font-reading text-sm text-white/70 leading-relaxed max-w-xs">
            {t('app.description', { defaultValue: 'An open-source, federated social platform built for people who care about what they share.' })}
          </p>
        </div>
      </div>

      {/* Right — form panel */}
      <div className="flex-1 flex flex-col justify-center px-8 py-12 lg:px-16 bg-base-100">
        <div className="w-full max-w-sm mx-auto">

          {/* Mobile splash banner — full-bleed (cancels the panel's own
              px-8/px-16 via negative margin), same AuthSplash the desktop
              decorative panel uses, just shorter and with its own scrim +
              wordmark since there's no side panel at this width. */}
          <div className="lg:hidden relative -mx-8 mb-10 aspect-[1024/576] overflow-hidden bg-secondary">
            {!isDesktop ? <AuthSplash /> : null}
            {/* z-10 is required — AuthSplash's internal scene layers use an
                explicit zIndex: 1, which (since AuthSplash's own root
                establishes no stacking context of its own) is compared
                directly against these siblings, not just DOM order. Without
                it, the opaque building silhouette painted above whatever's
                behind it, and the scrim/text below only showed through in
                the scene's transparent sky gaps — exactly why "KOW" (over
                open sky) stayed visible while "LOON" (over the building)
                vanished entirely. */}
            <div className="absolute inset-0 z-10" style={{
              background: 'linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.55))',
            }} />
            <div className="absolute inset-x-0 bottom-0 z-10 p-6">
              <Heading as="h1" className="text-3xl leading-none tracking-wide text-white">KOWLOON</Heading>
              <div className="w-8 h-0.5 bg-primary mt-3" />
            </div>
          </div>

          <div className="mb-8">
            <Heading className="text-4xl leading-none tracking-wide">
              {t('auth.loginTitle', { defaultValue: 'Sign In' })}
            </Heading>
            <Eyebrow className="mt-2">
              {t('auth.loginSubtitle', { defaultValue: 'Welcome back' })}
            </Eyebrow>
          </div>

          {successMsg && (
            <div className="mb-6 px-4 py-3 border-l-4 border-success bg-success/5">
              <Eyebrow className="text-success">{successMsg}</Eyebrow>
            </div>
          )}

          {expiredMsg && !error && (
            <div className="mb-6 px-4 py-3 border-l-4 border-warning bg-warning/5">
              <Eyebrow className="text-warning">{expiredMsg}</Eyebrow>
            </div>
          )}

          {error && (
            <div role="alert" className="mb-6 px-4 py-3 border-l-4 border-error bg-error/5">
              <Eyebrow className="text-error">{error}</Eyebrow>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {!FIXED_SERVER && (
              <Field
                label={t('auth.serverUrl', { defaultValue: 'Server URL' })}
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder={t('auth.serverUrlPlaceholder', { defaultValue: 'https://kwln.org' })}
                required
                autoComplete="url"
              />
            )}

            <Field
              label={t('auth.username', { defaultValue: 'Kowloon ID' })}
              hint={t('auth.usernameHint', { defaultValue: 'yours, or @you@another-server' })}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t('auth.usernamePlaceholder', { defaultValue: 'yourhandle or @yourhandle@server.example' })}
              required
              autoComplete="username"
              autoFocus={!!FIXED_SERVER}
            />

            {!isForeign && (
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between">
                  <label className="font-ui text-xs uppercase tracking-[0.16em] text-base-content/70">
                    {t('auth.password', { defaultValue: 'Password' })}
                  </label>
                  <Link
                    to="/forgot-password"
                    tabIndex={-1}
                    className="font-ui text-xs uppercase tracking-[0.16em] text-base-content/30 hover:text-primary transition-colors"
                  >
                    {t('auth.forgotPassword', { defaultValue: 'Forgot?' })}
                  </Link>
                </div>
                <Field
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                />
              </div>
            )}

            {isForeign && (
              <Eyebrow className="-mt-2">
                {t('auth.foreignHintHome', { defaultValue: `That account lives on ${foreignDomain}. Sign in there.`, domain: foreignDomain })}
              </Eyebrow>
            )}

            <Button type="submit" loading={isLoading} className="mt-3 w-full">
              {isForeign
                ? t('auth.goTo', { defaultValue: `Go to ${foreignDomain}`, domain: foreignDomain })
                : t('auth.login', { defaultValue: 'Sign In' })
              }
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-base-300 flex flex-col gap-3">
            <Eyebrow>
              {t('auth.noAccount', { defaultValue: "Don't have an account?" })}{' '}
              <Link to="/register" className="text-primary hover:opacity-70 transition-opacity">
                {t('auth.signUp', { defaultValue: 'Create one' })}
              </Link>
            </Eyebrow>
            <Eyebrow>
              <Link to="/" className="text-primary hover:opacity-70 transition-opacity">
                {t('auth.backToHome', { defaultValue: 'Back to homepage' })}
              </Link>
            </Eyebrow>
          </div>

        </div>
      </div>

    </div>
  )
}
