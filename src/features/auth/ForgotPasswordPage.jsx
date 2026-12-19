import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

const SERVER = import.meta.env.VITE_SERVER_URL || window.KOWLOON_CONFIG?.apiUrl || window.location.origin
const DOMAIN = (window.KOWLOON_CONFIG?.domain || window.location.hostname).toLowerCase()

// Email or username, both accepted: "ann", "@ann", "@ann@this.server" and
// "ann@this.server" are usernames; anything else with an "@" is an email.
// Either way the link goes only to the email already on the account.
function resetBody(raw) {
  const v = raw.trim()
  if (v.startsWith('@') || !v.includes('@')) return { username: v }
  if (v.slice(v.lastIndexOf('@') + 1).toLowerCase() === DOMAIN) return { username: v }
  return { email: v }
}

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [who, setWho]         = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await fetch(`${SERVER}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(resetBody(who)),
      })
    } catch {
      // Intentionally swallowed — server returns 200 regardless to
      // prevent email enumeration; we show the same message either way.
    } finally {
      setLoading(false)
      setSubmitted(true)
    }
  }

  return (
    <div className="min-h-screen bg-base-200 flex items-stretch">

      {/* Left decorative panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-secondary flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-5" style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 39px, currentColor 39px, currentColor 40px)',
          color: 'var(--color-secondary-content)',
        }} />
        <div className="relative z-10">
          <div className="w-12 h-1 bg-primary mb-8" />
        </div>
        <div className="relative z-10">
          <h1 className="font-display text-9xl leading-none tracking-wide text-secondary-content">KOWLOON</h1>
        </div>
        <div />
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex flex-col justify-center px-8 py-12 lg:px-16 bg-base-100">
        <div className="w-full max-w-sm mx-auto">

          <div className="lg:hidden mb-10">
            <h1 className="font-display text-6xl leading-none tracking-wide text-base-content">KOWLOON</h1>
            <div className="w-8 h-0.5 bg-primary mt-3" />
          </div>

          <div className="mb-8">
            <h2 className="font-display text-4xl leading-none tracking-wide text-base-content">
              {t('auth.resetPassword')}
            </h2>
            <p className="font-ui text-xs uppercase tracking-widest text-base-content/40 mt-2">
              {t('auth.resetSubtitle')}
            </p>
          </div>

          {submitted ? (
            <div className="flex flex-col gap-6">
              <div role="status" className="px-4 py-4 border-s-4 border-success bg-success/5">
                <p className="font-ui text-xs uppercase tracking-widest text-success">
                  {t('auth.resetLinkSentAccount')}
                </p>
              </div>
              <p className="font-ui text-xs uppercase tracking-widest text-base-content/40">
                {t('auth.checkSpam')}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <label htmlFor="forgot-email" className="font-ui text-xs uppercase tracking-widest text-base-content/50">
                  {t('auth.emailOrUsername')}
                </label>
                <input
                  id="forgot-email"
                  type="text"
                  value={who}
                  onChange={(e) => setWho(e.target.value)}
                  placeholder={t('auth.emailOrUsernamePlaceholder')}
                  aria-describedby="forgot-email-hint"
                  required
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="w-full px-0 py-2 bg-transparent border-b-2 border-base-300 focus:border-primary outline-none font-ui text-sm tracking-wide text-base-content placeholder:text-base-content/25 transition-colors"
                />
                <p id="forgot-email-hint" className="font-ui text-xs text-base-content/50 mt-1">
                  {t('auth.emailOrUsernameHint')}
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-3 w-full py-3 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
              >
                {loading ? t('auth.sending') : t('auth.sendResetLink')}
              </button>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-base-300 flex flex-col gap-3">
            <p className="font-ui text-xs uppercase tracking-widest text-base-content/40">
              <Link to="/login" className="text-primary hover:opacity-70 transition-opacity">
                {t('auth.backToSignIn')}
              </Link>
            </p>
          </div>

        </div>
      </div>
    </div>
  )
}
