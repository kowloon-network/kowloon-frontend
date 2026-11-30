// OAuthCallbackPage — consumer side. The browser lands here (own origin)
// after the home server's consent screen redirects back with ?code&state.
// Validates `state` against what LoginPage stashed before leaving (login-CSRF
// guard), then exchanges the code for a locally-issued visiting session via
// oauthExchangeAsync (client.oauth.exchange — see authSlice.js).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import i18n from 'i18next'
import { oauthExchangeAsync } from './authSlice'

export default function OAuthCallbackPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const ran = useRef(false)

  const [status, setStatus] = useState('exchanging') // 'exchanging' | 'error'
  const [errorMsg, setErrorMsg] = useState(null)

  useEffect(() => {
    if (ran.current) return
    ran.current = true

    const code = params.get('code')
    const state = params.get('state')
    const expectedState = sessionStorage.getItem('kowloon_oauth_state')
    const homeDomain = sessionStorage.getItem('kowloon_oauth_home')
    sessionStorage.removeItem('kowloon_oauth_state')
    sessionStorage.removeItem('kowloon_oauth_home')

    // Wrapped in an async fn so every failure path (validation or exchange)
    // resolves through the same .catch() below, rather than calling
    // setState synchronously during the effect's own execution.
    async function run() {
      if (!code || !homeDomain) {
        throw new Error(i18n.t('auth.oauth.missingCode'))
      }
      if (!state || state !== expectedState) {
        throw new Error(i18n.t('auth.oauth.unverified'))
      }
      await dispatch(oauthExchangeAsync({ code, homeDomain })).unwrap()
      navigate('/', { replace: true })
    }

    run().catch((err) => {
      setStatus('error')
      setErrorMsg(err?.message || err || i18n.t('auth.oauth.couldNotSignIn'))
    })
  }, [params, dispatch, navigate])

  return (
    <div className="min-h-screen bg-base-200 flex items-center justify-center px-8">
      <div className="w-full max-w-sm mx-auto">

        <div className="mb-10">
          <h1 className="font-display text-6xl leading-none tracking-wide text-base-content">KOWLOON</h1>
          <div className="w-8 h-0.5 bg-primary mt-3" />
        </div>

        {status === 'exchanging' && (
          <p role="status" className="font-ui text-xs uppercase tracking-widest text-base-content/50 animate-pulse">
            {t('auth.oauth.signingYouIn')}
          </p>
        )}

        {status === 'error' && (
          <div className="flex flex-col gap-6">
            <div role="alert" className="px-4 py-4 border-s-4 border-error bg-error/5">
              <p className="font-ui text-xs uppercase tracking-widest text-error">{errorMsg}</p>
            </div>
            <p className="font-ui text-xs uppercase tracking-widest text-base-content/40">
              <Link to="/login" className="text-primary hover:opacity-70 transition-opacity">
                {t('auth.backToSignIn')}
              </Link>
            </p>
          </div>
        )}

      </div>
    </div>
  )
}
