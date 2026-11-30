// OAuthAuthorizePage — provider side. Rendered on the user's own home server
// when a foreign server's LoginPage redirects them here. Requires an actual
// local session (bounces to /login?return_to=... first if needed, same as
// any other protected page) — the user only ever types their password on
// this, their real home server. On Allow, mints a short-lived code via
// client.oauth.authorize() and hands the browser off to the foreign server's
// callback URL.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../hooks/useClient'

// Full-page navigation away from the app. Kept outside the component so
// the React lint rules don't flag writing to window.location.
function goTo(url) {
  window.location.href = url
}

export default function OAuthAuthorizePage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const { user, sessionChecked } = useSelector((state) => state.auth)
  const client = useClient()

  const clientDomain = params.get('client_domain') || ''
  const redirectUri = params.get('redirect_uri') || ''
  const state = params.get('state') || ''

  const [status, setStatus] = useState('idle') // 'idle' | 'working' | 'error'
  const [errorMsg, setErrorMsg] = useState(null)

  if (!sessionChecked) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center">
        <span className="font-ui text-xs uppercase tracking-widest text-base-content/40 animate-pulse">{t('common.loading')}</span>
      </div>
    )
  }

  if (!user) {
    const here = `${window.location.pathname}${window.location.search}`
    return <Navigate to={`/login?return_to=${encodeURIComponent(here)}`} replace />
  }

  if (!clientDomain || !redirectUri) {
    return (
      <div className="min-h-screen bg-base-200 flex items-center justify-center px-8">
        <p role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
          {t('auth.oauth.malformed')}
        </p>
      </div>
    )
  }

  const handleAllow = async () => {
    setStatus('working')
    try {
      const result = await client.oauth.authorize({ clientDomain, redirectUri, state })
      goTo(result.redirectUri)
    } catch (err) {
      setStatus('error')
      setErrorMsg(err.message || t('auth.oauth.couldNotComplete'))
    }
  }

  // Deny never asks the server, so redirect_uri here is raw from the URL.
  // Only follow it if it's an https address on the requesting server's own
  // domain (the same rule the server applies to Allow) -- otherwise a crafted
  // link with redirect_uri=javascript:... runs script on this site when the
  // person clicks the "safe" button.
  const safeDenyTarget = () => {
    try {
      const u = new URL(redirectUri)
      const host = u.hostname.toLowerCase()
      const domain = String(clientDomain).toLowerCase()
      // https only -- http is allowed just when this site itself runs on
      // plain http (local development), matching the server's rule.
      const okProtocol = u.protocol === 'https:' || (u.protocol === 'http:' && window.location.protocol === 'http:')
      if (!okProtocol) return null
      if (host !== domain) return null
      u.searchParams.set('error', 'access_denied')
      if (state) u.searchParams.set('state', state)
      return u.toString()
    } catch {
      return null
    }
  }

  const handleDeny = () => {
    goTo(safeDenyTarget() || '/')
  }

  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center px-8">
      <div className="w-full max-w-sm mx-auto">

        <div className="mb-10">
          <h1 className="font-display text-6xl leading-none tracking-wide text-base-content">KOWLOON</h1>
          <div className="w-8 h-0.5 bg-primary mt-3" />
        </div>

        <div className="mb-8">
          <h2 className="font-display text-2xl leading-tight tracking-wide text-base-content">
            {t('auth.oauth.wantsToRecognize', { domain: clientDomain })}
          </h2>
          <p className="font-ui text-xs uppercase tracking-widest text-base-content/40 mt-3">
            {t('auth.oauth.signedInAs', { id: user.id })}
          </p>
          <p className="font-reading text-sm text-base-content/70 mt-4 leading-relaxed">
            {t('auth.oauth.explain', { domain: clientDomain })}
          </p>
        </div>

        {status === 'error' && (
          <div role="alert" className="mb-6 px-4 py-3 border-l-4 border-error bg-error/5">
            <p className="font-ui text-xs uppercase tracking-widest text-error">{errorMsg}</p>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={handleAllow}
            disabled={status === 'working'}
            className="w-full py-3 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            {status === 'working' ? t('auth.oauth.working') : t('auth.oauth.allow', { domain: clientDomain })}
          </button>
          <button
            type="button"
            onClick={handleDeny}
            disabled={status === 'working'}
            className="w-full py-3 border-2 border-base-300 font-ui text-xs uppercase tracking-widest hover:border-base-content/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {t('auth.oauth.deny')}
          </button>
        </div>

      </div>
    </div>
  )
}
