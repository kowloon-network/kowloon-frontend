// ProfilePage — edit current user's profile and preferences.
// Sections: Avatar, Identity, Bio/Links, Preferences, Account (read-only).

import { useState, useEffect, useRef, useCallback, useId, createContext, useContext } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { useTranslation, Trans } from 'react-i18next'
import { Upload, Plus, X, Check } from 'lucide-react'
import { PREFS, PREF_GROUPS, getPrefValue, prefGroupText, prefText, prefOptionLabel } from '@kowloon/client'
import { languagePickerOptions } from '@kowloon/client/locales'
import { useClient } from '../hooks/useClient'
import CircleSelector from '../components/circles/CircleSelector'
import { useJoinedGroups } from '../hooks/useJoinedGroups'
import { setActiveTheme } from '../features/theme/themeSlice'
import { patchUser, logoutAsync } from '../features/auth/authSlice'
import { useNavigate } from 'react-router-dom'
import { useTypography } from '../lib/TypographyProvider'
import { toast } from '../app/toast'
import {
  FONTS,
  FONT_SIZE_ORDER,
  LINE_SPACING_ORDER,
  COLUMN_WIDTH_ORDER,
} from '../lib/typography'

const hexMask = {
  WebkitMaskImage: 'url(/hex-mask.svg)',
  maskImage: 'url(/hex-mask.svg)',
  maskSize: 'contain',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
}

// ── Mock user (fallback when not auth'd in dev) ───────────────────────────────

const MOCK_USER = {
  id: '@jzellis@kwln.org',
  username: 'jzellis',
  displayName: 'Joshua Ellis',
  profile: {
    name: 'Joshua Ellis',
    description: 'Writer, musician, technologist. Making things on the internet since 1994. Currently building Kowloon.',
    icon: 'https://picsum.photos/seed/jzellis/400/400',
    urls: ['https://jzellis.com', 'https://github.com/jzellis'],
    pronouns: 'he/him',
  },
  preferences: {
    defaultPostTypes: ['Note', 'Article'],
  },
}

// ── Section wrapper ───────────────────────────────────────────────────────────

function Section({ title, hint, children }) {
  return (
    <section className="flex flex-col gap-4 pb-8 border-b border-base-300 last:border-b-0">
      <h2 className="font-display text-2xl tracking-wide">{title}</h2>
      {hint ? <p className="font-ui text-sm text-base-content/60 -mt-2">{hint}</p> : null}
      {children}
    </section>
  )
}

// Field gives its label an id; the control inside picks it up from context
// (aria-labelledby) so screen readers announce the label with the control.
const FieldLabelContext = createContext({})

function Field({ label, hint, children }) {
  const id = useId()
  const labelId = `${id}-label`
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label id={labelId} className="font-ui text-xs uppercase tracking-widest text-base-content/50">{label}</label>
      <FieldLabelContext.Provider value={{ labelId, hintId }}>
        {children}
      </FieldLabelContext.Provider>
      {hint && <p id={hintId} className="font-reading text-xs text-base-content/40 italic">{hint}</p>}
    </div>
  )
}

// Change your own password. Separate from the Save button at the bottom of
// the page: this posts straight to /auth/change-password rather than going
// through the profile Update activity, since the server has to verify the
// current password before it will touch the stored hash.
function ChangePasswordSection({ client, t }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)

  const tooShort = next.length > 0 && next.length < 8
  const mismatch = confirm.length > 0 && next !== confirm
  const canSubmit =
    current.length > 0 && next.length >= 8 && next === confirm && !busy

  const handleSubmit = async () => {
    setBusy(true)
    setError(null)
    setDone(false)
    try {
      await client.auth.changePassword({
        currentPassword: current,
        newPassword: next,
      })
      setCurrent('')
      setNext('')
      setConfirm('')
      setDone(true)
    } catch (err) {
      setError(err?.message || t('profile.changePasswordFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t('profile.password')}>
      <p className="font-reading text-xs text-base-content/40 italic -mt-2">
        {t('profile.passwordHint')}
      </p>

      <Field label={t('profile.currentPassword')}>
        <TextInput type="password" value={current} onChange={setCurrent} />
      </Field>

      <Field
        label={t('profile.newPassword')}
        hint={
          tooShort
            ? t('profile.passwordTooShort', { count: 8 })
            : undefined
        }
      >
        <TextInput type="password" value={next} onChange={setNext} />
      </Field>

      <Field
        label={t('profile.confirmPassword')}
        hint={
          mismatch
            ? t('profile.passwordMismatch')
            : undefined
        }
      >
        <TextInput type="password" value={confirm} onChange={setConfirm} />
      </Field>

      <div className="flex items-center justify-end gap-4">
        {error && (
          <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
            {error}
          </span>
        )}
        {done && (
          <span className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-success">
            <Check size={13} />
            {t('profile.passwordChanged')}
          </span>
        )}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="px-6 py-2.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {busy
            ? t('profile.changingPassword')
            : t('profile.changePassword')
          }
        </button>
      </div>
    </Section>
  )
}

// Change your email. Like the password, this posts straight to
// /auth/change-email: the server wants your password before it will move
// the address your account is recovered through.
function ChangeEmailSection({ client, t, user, dispatch }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  const looksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const canSubmit = looksValid && password.length > 0 && !busy

  const handleSubmit = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const res = await client.auth.changeEmail({ password, email: email.trim() })
      dispatch(patchUser({ email: res.email, emailVerified: false }))
      setEmail('')
      setPassword('')
      setDone(res)
    } catch (err) {
      setError(err?.message || t('profile.changeEmailFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t('profile.email')}>
      <Field
        label={t('profile.currentEmail')}
        hint={user.email && user.emailVerified === false
          ? t('profile.emailUnverified')
          : t('profile.emailHint')}
      >
        <TextInput value={user.email || ''} readOnly />
      </Field>
      <Field label={t('profile.newEmail')}>
        <TextInput type="email" value={email} onChange={setEmail} />
      </Field>
      <Field label={t('profile.currentPassword')}>
        <TextInput type="password" value={password} onChange={setPassword} />
      </Field>
      <div className="flex items-center justify-end gap-4">
        {error && (
          <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
            {error}
          </span>
        )}
        {done && (
          <span className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-success">
            <Check size={13} />
            {done.verificationSent
              ? t('profile.emailChanged')
              : t('profile.emailChangedNoMail')}
          </span>
        )}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="px-6 py-2.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {busy
            ? t('profile.changingEmail')
            : t('profile.changeEmail')}
        </button>
      </div>
    </Section>
  )
}

// Delete your account for good. Same server route the app uses
// (/auth/delete-account): it needs your password, and removes the account
// and everything you've posted here. Copies already on other servers stay
// there (the privacy policy says so).
// Ends every other session (phones, other browsers); this one carries on
// with a fresh token the SDK stores.
function SignOutEverywhereSection({ client, t }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState(null)

  const handle = async () => {
    setBusy(true)
    setError(null)
    setDone(false)
    try {
      await client.auth.signOutEverywhere()
      setDone(true)
    } catch (err) {
      setError(err?.message || t('profile.signOutEverywhereFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={t('profile.sessions')}>
      <p className="font-reading text-sm text-base-content/70 max-w-prose">
        {t('profile.sessionsBody')}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={handle}
          disabled={busy}
          className="px-6 py-2.5 border border-base-content/30 font-ui text-xs uppercase tracking-widest hover:bg-base-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {busy
            ? t('profile.signingOut')
            : t('profile.signOutEverywhere')}
        </button>
        {done && (
          <span className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-success">
            <Check size={13} />
            {t('profile.signedOutElsewhere')}
          </span>
        )}
        {error && (
          <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
            {error}
          </span>
        )}
      </div>
    </Section>
  )
}

const formatSize = (bytes) => {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
}

// "Download my data": asks the server to build a zip in the background,
// shows progress while it builds, then offers a download link (signed, good
// for an hour; a fresh one comes with every status check).
function DataExportSection({ client, t }) {
  const [exp, setExp] = useState(undefined) // undefined = loading, null = none
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const building = exp && (exp.status === 'pending' || exp.status === 'running')

  useEffect(() => {
    let alive = true
    client.auth.getDataExport().then((e) => { if (alive) setExp(e) }).catch(() => { if (alive) setExp(null) })
    return () => { alive = false }
  }, [client])

  // While it builds, check every few seconds.
  useEffect(() => {
    if (!building) return
    const timer = setInterval(() => {
      client.auth.getDataExport().then(setExp).catch(() => {})
    }, 4000)
    return () => clearInterval(timer)
  }, [building, client])

  const handleRequest = async () => {
    setBusy(true)
    setError(null)
    try {
      setExp(await client.auth.requestDataExport())
    } catch (err) {
      setError(err?.message || t('profile.dataExportStartFailed'))
    } finally {
      setBusy(false)
    }
  }

  const dateFmt = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : '')

  return (
    <Section title={t('profile.dataExport')}>
      <p className="font-reading text-sm text-base-content/70 max-w-prose">
        {t('profile.dataExportBody')}
      </p>

      {exp?.status === 'done' && (
        <div className="flex flex-col gap-1 border-s-4 border-s-primary bg-base-200 px-4 py-3">
          <a
            href={exp.downloadUrl}
            className="self-start px-6 py-2.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90"
          >
            {exp.sizeBytes
              ? t('profile.dataExportDownloadSize', { size: formatSize(exp.sizeBytes) })
              : t('profile.dataExportDownload')}
          </a>
          <span className="font-ui text-xs text-base-content/60 mt-1">
            {t('profile.dataExportReady', {
              made: dateFmt(exp.readyAt),
              until: dateFmt(exp.expiresAt),
            })}
          </span>
        </div>
      )}

      {building && (
        <p role="status" className="font-ui text-xs uppercase tracking-widest text-base-content/60">
          {exp.stage
            ? t('profile.dataExportBuildingStage', { stage: exp.stage })
            : t('profile.dataExportBuilding')}
        </p>
      )}

      {exp?.status === 'failed' && (
        <p role="alert" className="font-ui text-xs text-error">
          {exp.error
            ? t('profile.dataExportFailedDetail', { error: exp.error })
            : t('profile.dataExportFailed')}
        </p>
      )}

      {!building && exp !== undefined && (
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={handleRequest}
            disabled={busy}
            className="px-6 py-2.5 border border-base-content/30 font-ui text-xs uppercase tracking-widest hover:bg-base-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {exp?.status === 'done'
              ? t('profile.dataExportAgain')
              : t('profile.dataExportStart')}
          </button>
          {error && (
            <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
              {error}
            </span>
          )}
        </div>
      )}
    </Section>
  )
}

function DeleteAccountSection({ client, t, dispatch }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmText, setConfirmText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const word = t('profile.deleteWord')
  const canSubmit = password.length > 0 && confirmText.trim().toUpperCase() === word && !busy

  const handleDelete = async () => {
    setBusy(true)
    setError(null)
    try {
      await client.auth.deleteAccount({ password })
      await dispatch(logoutAsync())
      navigate('/', { replace: true })
    } catch (err) {
      setError(err?.message || t('profile.deleteFailed'))
      setBusy(false)
    }
  }

  return (
    <Section title={t('profile.deleteAccount')}>
      <p className="font-reading text-sm text-base-content/70 max-w-prose">
        {t('profile.deleteAccountBody')}
      </p>
      {!open ? (
        <div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="px-6 py-2.5 border border-error text-error font-ui text-xs uppercase tracking-widest hover:bg-error hover:text-error-content transition-colors"
          >
            {t('profile.deleteAccountStart')}
          </button>
        </div>
      ) : (
        <>
          <Field label={t('profile.currentPassword')}>
            <TextInput type="password" value={password} onChange={setPassword} />
          </Field>
          <Field
            label={t('profile.deleteConfirmLabel', { word })}
          >
            <TextInput value={confirmText} onChange={setConfirmText} />
          </Field>
          <div className="flex flex-wrap items-center justify-end gap-4">
            {error && (
              <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
                {error}
              </span>
            )}
            <button
              type="button"
              onClick={() => { setOpen(false); setPassword(''); setConfirmText(''); setError(null) }}
              disabled={busy}
              className="px-4 py-2.5 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:text-base-content"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={!canSubmit}
              className="px-6 py-2.5 bg-error text-error-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
            >
              {busy
                ? t('common.deleting')
                : t('profile.deleteForever')}
            </button>
          </div>
        </>
      )}
    </Section>
  )
}

// Foreign servers currently able to act as this user via a cross-server
// OAuth grant (see features/auth/authSlice.js's oauthExchangeAsync — this is
// the OTHER side of that: servers THIS account has granted access to, not
// servers this account is visiting). Revoking cuts a domain off immediately
// (client.oauth.revoke -> server checks the block/grant state on every
// request, not just at grant time — see kowloon repo's routes/outbox/post.js).
function ConnectedServersSection({ client, t }) {
  const [grants, setGrants] = useState(null) // null = loading
  const [busyDomain, setBusyDomain] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    client?.oauth?.listGrants?.()
      .then((list) => { if (!cancelled) setGrants(list) })
      .catch(() => { if (!cancelled) setGrants([]) })
    return () => { cancelled = true }
  }, [client])

  if (grants !== null && grants.length === 0) return null

  const handleRevoke = async (clientDomain) => {
    setBusyDomain(clientDomain)
    setError(null)
    try {
      await client.oauth.revoke({ clientDomain })
      setGrants((prev) => prev.filter((g) => g.clientDomain !== clientDomain))
    } catch (err) {
      setError(err.message || t('profile.revokeFailed'))
    } finally {
      setBusyDomain(null)
    }
  }

  return (
    <Section title={t('profile.connectedServers')}>
      <p className="font-reading text-xs text-base-content/40 italic -mt-2">
        {t('profile.connectedServersHint')}
      </p>
      {error && (
        <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">{error}</span>
      )}
      {grants === null ? (
        <p className="font-ui text-xs uppercase tracking-widest text-base-content/40 animate-pulse">
          {t('common.loading')}
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-base-300 border-2 border-base-300">
          {grants.map((g) => (
            <div key={g.clientDomain} className="flex items-center justify-between px-4 py-3">
              <span className="font-ui text-sm">{g.clientDomain}</span>
              <button
                type="button"
                onClick={() => handleRevoke(g.clientDomain)}
                disabled={busyDomain === g.clientDomain}
                className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-error hover:opacity-70 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
              >
                <X size={13} />
                {busyDomain === g.clientDomain
                  ? t('profile.revoking')
                  : t('profile.revoke')
                }
              </button>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function TextInput({ value, onChange, placeholder, type = 'text', readOnly = false }) {
  const { labelId, hintId } = useContext(FieldLabelContext)
  return (
    <input
      aria-labelledby={labelId}
      aria-describedby={hintId}
      type={type}
      value={value}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      readOnly={readOnly}
      placeholder={placeholder}
      className={`w-full px-4 py-3 border-2 font-ui text-sm tracking-wide outline-none transition-colors ${
        readOnly
          ? 'bg-base-200 border-base-300 text-base-content/50 cursor-default'
          : 'bg-base-100 border-base-300 focus:border-primary text-base-content placeholder:text-base-content/30'
      }`}
    />
  )
}

// ── Segmented control (stepped typography prefs) ──────────────────────────────

function Segmented({ options, value, onChange }) {
  const { labelId } = useContext(FieldLabelContext)
  return (
    <div role="group" aria-labelledby={labelId} className="inline-flex items-center border border-base-300 self-start">
      {options.map(({ key, label }) => {
        const active = value === key
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={active}
            className={`px-3.5 py-2 font-ui text-xs uppercase tracking-widest transition-colors border-e border-base-300 last:border-e-0 ${
              active ? 'bg-primary text-primary-content' : 'bg-base-100 text-base-content/60 hover:bg-base-200'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

// ── Preference toggle switch ──────────────────────────────────────────────────

function Toggle({ checked, onChange }) {
  const { labelId, hintId } = useContext(FieldLabelContext)
  return (
    <button
      type="button"
      role="switch"
      aria-labelledby={labelId}
      aria-describedby={hintId}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center w-10 h-5 transition-colors focus:outline-none shrink-0 ${
        checked ? 'bg-primary' : 'bg-base-300'
      }`}
    >
      <span
        className={`absolute w-3.5 h-3.5 bg-white transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

// ── Pill (single- / multi-select option) ──────────────────────────────────────

function PrefPill({ label, active, onClick, lang }) {
  return (
    <button
      type="button"
      lang={lang}
      onClick={onClick}
      aria-pressed={active}
      className={`px-3.5 py-2 font-ui text-xs uppercase tracking-widest transition-colors border ${
        active
          ? 'bg-primary text-primary-content border-primary'
          : 'bg-base-100 text-base-content/60 border-base-300 hover:bg-base-200'
      }`}
    >
      {label}
    </button>
  )
}

function PillGroup({ children }) {
  const { labelId } = useContext(FieldLabelContext)
  return <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">{children}</div>
}

// ── One preference row, rendered generically from a shared-manifest entry ──────

function PrefControl({ entry, value, onChange, isAdmin, circles, groups, serverTo }) {
  const { t } = useTranslation()
  const label = prefText(t, entry, 'label')
  const hint = prefText(t, entry, 'hint')
  // Audience prefs store canonical `to` strings ("@public" / "@<domain>" / id).
  // The web CircleSelector speaks 'public' / 'server' / id — map between them.
  const toSelector = (v) => {
    if (v == null || v === '@public') return 'public'
    if (v === serverTo || v === '@server' || v === 'server') return 'server'
    return v
  }
  const toCanonical = (v) => {
    if (v === 'public') return '@public'
    if (v === 'server') return serverTo
    return v
  }

  switch (entry.type) {
    case 'toggle':
      return (
        <Field label={label} hint={hint}>
          <Toggle checked={!!value} onChange={onChange} />
        </Field>
      )
    case 'select': {
      // Hide admin-only options (e.g. the Admin home screen) from non-admins.
      const options = entry.options.filter((o) => !o.adminOnly || isAdmin)
      return (
        <Field label={label} hint={hint}>
          <PillGroup>
            {options.map((o) => (
              <PrefPill key={o.value} label={prefOptionLabel(t, entry, o)} active={value === o.value} onClick={() => onChange(o.value)} />
            ))}
          </PillGroup>
        </Field>
      )
    }
    case 'multiselect': {
      const arr = Array.isArray(value) ? value : []
      return (
        <Field label={label} hint={hint}>
          <PillGroup>
            {entry.options.map((o) => {
              const active = arr.includes(o.value)
              return (
                <PrefPill
                  key={o.value}
                  label={prefOptionLabel(t, entry, o)}
                  active={active}
                  onClick={() => {
                    const next = active ? arr.filter((x) => x !== o.value) : [...arr, o.value]
                    // Never allow an empty filter — keep at least one type.
                    if (next.length) onChange(next)
                  }}
                />
              )
            })}
          </PillGroup>
        </Field>
      )
    }
    case 'language': {
      // Hidden until a second language is switched on. Each language is
      // named in itself ("Español"), marked with lang for screen readers.
      // Choosing one switches the interface at once (app/LanguageSync.jsx).
      const options = languagePickerOptions(t)
      if (!options) return null
      return (
        <Field label={label} hint={hint}>
          <PillGroup>
            {options.map((o) => (
              <PrefPill key={o.value || 'auto'} label={o.label} lang={o.lang} active={(value || '') === o.value} onClick={() => onChange(o.value)} />
            ))}
          </PillGroup>
        </Field>
      )
    }
    case 'audience':
      return (
        <Field label={label} hint={hint}>
          <CircleSelector
            circles={circles}
            groups={groups}
            value={toSelector(value)}
            onChange={(v) => onChange(toCanonical(v))}
            showAudience
          />
        </Field>
      )
    default:
      return null
  }
}

// Short labels for the Appearance segmented control — matches the app's
// Auto/Light/Dark wording (server theme.name is the longer "Kowloon Light"
// etc., used nowhere else now that the theme picker isn't a swatch grid).
const THEME_LABEL_KEYS = { system: 'settings.themes.system', 'kowloon-light': 'settings.themes.light', 'kowloon-dark': 'settings.themes.dark' }
const BUILT_IN_THEME_IDS = ['system', 'kowloon-light', 'kowloon-dark']

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const authUser = useSelector((state) => state.auth.user)
  const { serverUrl } = useSelector((state) => state.auth)
  const { available: availableThemes, activeId: activeThemeId, serverDefault } = useSelector((state) => state.theme)
  const dispatch = useDispatch()
  const client = useClient()
  const { t } = useTranslation()
  const { typography, setTypography } = useTypography()
  const { items: myCircles } = useSelector((state) => state.myCircles)
  const joinedGroups = useJoinedGroups()

  const user = authUser ?? MOCK_USER
  // Cross-server visiting identity (see features/auth/authSlice.js's
  // oauthExchangeAsync) — the server already refuses profile-edit/upload
  // activities for a visiting session (routes/outbox/post.js's scope
  // check), but presenting a fully editable form that silently fails is
  // bad UX, so skip rendering it at all.
  const isVisiting = !!authUser?.visiting
  const homeDomain = isVisiting ? (user.id || '').split('@').pop() : null

  // Canonical "server" audience value ("@<own-domain>") and admin status, used
  // by the manifest-driven preferences below.
  const ownDomain = (() => {
    const m = /^@[^@]+@([^@]+)$/.exec(user.id || '')
    if (m) return m[1]
    try { return serverUrl ? new URL(serverUrl).host : null } catch { return null }
  })()
  const serverTo = ownDomain ? `@${ownDomain}` : '@public'
  const isAdmin = !!authUser?.isServerAdmin

  const fileInputRef = useRef(null)
  const featuredInputRef = useRef(null)

  // Profile fields
  const [displayName, setDisplayName] = useState(user.profile?.name ?? user.displayName ?? '')
  const [pronouns, setPronouns]       = useState(user.profile?.pronouns ?? '')
  const [bio, setBio]                 = useState(user.profile?.description ?? '')
  const [urls, setUrls]               = useState(user.profile?.urls ?? [])
  const [newUrl, setNewUrl]           = useState('')
  const [iconUrl, setIconUrl]         = useState(user.profile?.icon ?? '')
  const [iconPreview, setIconPreview] = useState(user.profile?.icon ?? '')
  const [featuredUrl, setFeaturedUrl]         = useState(user.profile?.featuredImage ?? '')
  const [featuredPreview, setFeaturedPreview] = useState(user.profile?.featuredImage ?? '')

  // Preferences — rendered generically from the shared manifest (@kowloon/client)
  // and written live (like theme/typography), so the Save button below only
  // covers the profile fields. `prefsRef` guards against stale bases when several
  // prefs are edited in quick succession.
  const [prefs, setPrefs] = useState(() => ({ ...(user.prefs || {}) }))
  const prefsRef = useRef(prefs)

  const writePref = useCallback((key, value) => {
    const prev = prefsRef.current
    let nextPrefs
    let payload
    const dot = key.indexOf('.')
    if (dot > 0) {
      // Nested prefs (notifications.*, contentWarnings.*): send the whole
      // nested object, since the Update handler may replace it wholesale.
      const head = key.slice(0, dot)
      const sub = key.slice(dot + 1)
      const nextNested = { ...(prev[head] || {}), [sub]: value }
      nextPrefs = { ...prev, [head]: nextNested }
      payload = { [head]: nextNested }
    } else {
      nextPrefs = { ...prev, [key]: value }
      payload = { [key]: value }
    }
    prefsRef.current = nextPrefs
    setPrefs(nextPrefs)
    dispatch(patchUser({ prefs: nextPrefs }))
    // Replace, never mutate: _user can be the same object Redux holds, and
    // Redux freezes it ("Cannot assign to read only property 'prefs'").
    if (client?.auth?._user) client.auth._user = { ...client.auth._user, prefs: nextPrefs }
    client?.activities?.updateProfile?.({ updates: { prefs: payload } }).catch((e) => toast.error(t('profile.settingSaveFailed'), { detail: e?.message }))
  }, [client, dispatch, t])

  // Save state
  const [saving, setSaving] = useState(false)
  const [saved, setSaved]   = useState(false)
  const [error, setError]   = useState(null)
  // Uploads in flight: Save waits for them, and a failed upload says so and
  // puts the old picture back (2026-11-29 audit: a failed upload looked
  // saved, and Save mid-upload stored the old picture).
  const [uploading, setUploading] = useState(0)

  const handleIconFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const previous = iconPreview
    setIconPreview(URL.createObjectURL(file))
    setUploading((n) => n + 1)
    setError(null)
    try {
      const res = await client.files.upload({
        file,
        filename: file.name,
        contentType: file.type,
        to: '@public',
      })
      if (res?.file?.id) {
        setIconUrl(client.files.serveUrl(res.file.id))
      } else if (res?.file?.url) {
        setIconUrl(res.file.url)
      }
    } catch (err) {
      setIconPreview(previous)
      setError(t('profile.uploadFailed', { msg: err?.message || t('profile.uploadFailedFallback') }))
    } finally {
      setUploading((n) => n - 1)
    }
  }

  const handleFeaturedFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const previous = featuredPreview
    setFeaturedPreview(URL.createObjectURL(file))
    setUploading((n) => n + 1)
    setError(null)
    try {
      const res = await client.files.upload({
        file,
        filename: file.name,
        contentType: file.type,
        to: '@public',
      })
      if (res?.file?.id) {
        setFeaturedUrl(client.files.serveUrl(res.file.id))
      } else if (res?.file?.url) {
        setFeaturedUrl(res.file.url)
      }
    } catch (err) {
      setFeaturedPreview(previous)
      setError(t('profile.uploadFailed', { msg: err?.message || t('profile.uploadFailedFallback') }))
    } finally {
      setUploading((n) => n - 1)
    }
  }

  const addUrl = () => {
    const trimmed = newUrl.trim()
    if (trimmed && !urls.includes(trimmed)) setUrls([...urls, trimmed])
    setNewUrl('')
  }

  const removeUrl = (url) => setUrls(urls.filter((u) => u !== url))

  const handleThemeSelect = (themeId) => {
    dispatch(setActiveTheme(themeId))
    if (client) {
      client.activities.updateProfile({ prefs: { theme: themeId } }).catch((e) => toast.error(t('profile.settingSaveFailed'), { detail: e?.message }))
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      await client.activities.updateProfile({
        updates: {
          profile: {
            name: displayName,
            description: bio,
            icon: iconUrl,
            featuredImage: featuredUrl,
            urls,
            pronouns,
          },
        },
      })
      // Update Redux store so header/avatar refresh immediately
      const profilePatch = { name: displayName, description: bio, icon: iconUrl, featuredImage: featuredUrl, urls, pronouns }
      dispatch(patchUser({ profile: profilePatch }))
      // Keep client's cached user in sync so actor fields stay fresh
      if (client.auth._user) {
        client.auth._user = {
          ...client.auth._user,
          profile: { ...client.auth._user.profile, ...profilePatch },
        }
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (err) {
      setError(err.message || t('profile.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  if (isVisiting) {
    return (
      <div className="flex flex-col gap-8">
        <div className="border-b-2 border-base-300 pb-4">
          <h1 className="font-display text-5xl tracking-wide leading-none">
            {t('profile.title')}
          </h1>
        </div>
        <div className="px-4 py-4 border-s-4 border-warning bg-warning/5 max-w-xl">
          <p className="font-ui text-xs uppercase tracking-widest text-warning">
            {t('profile.visitingNotice', { domain: homeDomain })}
          </p>
          <p className="font-reading text-sm text-base-content/70 mt-2">
            <Trans
              i18nKey="profile.visitingNoticeDetail"
              values={{ domain: homeDomain }}
              components={{ 1: <a href={`https://${homeDomain}/profile`} className="text-primary hover:opacity-70 transition-opacity" /> }}
            />
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">

      {/* Page header */}
      <div className="border-b-2 border-base-300 pb-4">
        <h1 className="font-display text-5xl tracking-wide leading-none">
          {t('profile.title')}
        </h1>
      </div>

      {/* Avatar */}
      <Section title={t('profile.avatar')}>
        <div className="flex items-center gap-6">
          <div
            className="w-20 h-20 shrink-0 rounded-full overflow-hidden bg-primary cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => fileInputRef.current?.click()}
          >
            {iconPreview && (
              <img src={iconPreview} alt="" className="w-full h-full object-cover" />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 border-2 border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors self-start"
            >
              <Upload size={13} />
              {t('profile.uploadAvatar')}
            </button>
            <p className="font-reading text-xs text-base-content/40 italic">
              {t('profile.avatarHint')}
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleIconFile}
          />
        </div>
      </Section>

      {/* Cover image */}
      <Section title={t('profile.coverImage')}>
        <div className="flex flex-col gap-3">
          <div
            className="w-full bg-base-200 border-2 border-base-300 overflow-hidden cursor-pointer hover:opacity-90 transition-opacity"
            style={{ aspectRatio: '3 / 1' }}
            onClick={() => featuredInputRef.current?.click()}
          >
            {featuredPreview && (
              <img src={featuredPreview} alt="" className="w-full h-full object-cover" />
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => featuredInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 border-2 border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors self-start"
            >
              <Upload size={13} />
              {t('profile.uploadCover')}
            </button>
            {featuredPreview && (
              <button
                type="button"
                onClick={() => { setFeaturedUrl(''); setFeaturedPreview('') }}
                className="font-ui text-xs uppercase tracking-widest text-base-content/40 hover:text-error transition-colors"
              >
                {t('common.remove')}
              </button>
            )}
          </div>
          <p className="font-reading text-xs text-base-content/40 italic">
            {t('profile.coverHint')}
          </p>
          <input
            ref={featuredInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFeaturedFile}
          />
        </div>
      </Section>

      {/* Identity */}
      <Section title={t('profile.identity')}>
        <Field label={t('profile.displayName')}>
          <TextInput value={displayName} onChange={setDisplayName} placeholder={t('profile.displayNamePlaceholder')} />
        </Field>
        <Field label={t('profile.pronounsOptional')}>
          <TextInput value={pronouns} onChange={setPronouns} placeholder={t('profile.pronounsPlaceholder')} />
        </Field>
        <Field label={t('profile.bio')}>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            aria-label={t('profile.bio')}
            placeholder={t('profile.bioPlaceholder')}
            rows={4}
            className="w-full px-4 py-3 bg-base-100 border-2 border-base-300 focus:border-primary outline-none font-reading text-sm text-base-content placeholder:text-base-content/30 resize-none transition-colors"
          />
        </Field>
      </Section>

      {/* Links */}
      <Section title={t('profile.links')}>
        <div className="flex flex-col gap-2">
          {urls.map((url) => {
            let display = url
            try { display = new URL(url).hostname.replace(/^www\./, '') } catch {}
            return (
              <div key={url} className="flex items-center gap-2 px-4 py-2.5 bg-base-200 border border-base-300">
                <span className="font-ui text-xs uppercase tracking-widest text-base-content/80 flex-1 truncate">{display}</span>
                <span className="font-reading text-xs text-base-content/40 truncate flex-1 hidden sm:block">{url}</span>
                <button
                  type="button"
                  onClick={() => removeUrl(url)}
                  className="p-1 text-base-content/30 hover:text-error transition-colors shrink-0"
                  aria-label={t('profile.a11y.removeLink', { url })}
                >
                  <X size={13} />
                </button>
              </div>
            )
          })}
          <div className="flex gap-2">
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addUrl() } }}
              placeholder={t('profile.linkPlaceholder')}
              aria-label={t('profile.a11y.newLink')}
              className="flex-1 px-4 py-2.5 bg-base-100 border-2 border-base-300 focus:border-primary outline-none font-ui text-sm text-base-content placeholder:text-base-content/30 transition-colors"
            />
            <button
              type="button"
              onClick={addUrl}
              disabled={!newUrl.trim()}
              className="flex items-center gap-1.5 px-4 py-2.5 border-2 border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Plus size={13} />
              {t('common.add')}
            </button>
          </div>
        </div>
      </Section>

      {/* Appearance — Auto/Light/Dark always; "Site Theme" only appears when
          the server admin has actually set a custom (non-built-in) theme as
          the site default. Every OTHER custom theme an admin might have lying
          around (created but not set live) stays admin-only — this picker is
          "use the site's look, or override with a system one", not a full
          theme gallery. */}
      {availableThemes.length > 0 && (() => {
        const customSiteTheme = availableThemes.find(
          (theme) => theme.id === serverDefault && !BUILT_IN_THEME_IDS.includes(theme.id)
        )
        const themeOptions = [
          ...(customSiteTheme
            ? [{ key: customSiteTheme.id, label: t('profile.siteTheme') }]
            : []),
          ...availableThemes
            .filter((theme) => BUILT_IN_THEME_IDS.includes(theme.id))
            .map((theme) => ({ key: theme.id, label: THEME_LABEL_KEYS[theme.id] ? t(THEME_LABEL_KEYS[theme.id]) : theme.name })),
        ]
        return (
          <Section title={t('profile.appearance')}>
            <Field
              label={t('profile.theme')}
              hint={t('profile.themeHint')}
            >
              <Segmented value={activeThemeId} onChange={handleThemeSelect} options={themeOptions} />
            </Field>
          </Section>
        )
      })()}

      {/* Reading typography */}
      <Section title={t('profile.reading')}>
        {/* Live preview — inherits the CSS vars TypographyProvider sets globally,
            so it updates the moment any control below changes. */}
        <div className="reading-surface border-2 border-base-300 p-5 bg-base-100">
          <div className="prose max-w-none">
            <p>
              {t('profile.readingPreview')}
            </p>
          </div>
        </div>

        <Field
          label={t('profile.typeface')}
          hint={t('profile.typefaceHint')}
        >
          <PillGroup>
            {FONTS.map((f) => {
              const active = typography.fontFamily === f.key
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTypography({ fontFamily: f.key })}
                  aria-pressed={active}
                  style={{ fontFamily: f.stack }}
                  className={`px-4 py-2.5 border-2 text-start transition-colors ${
                    active ? 'border-primary' : 'border-base-300 hover:border-base-content/30'
                  }`}
                >
                  <span className="block text-lg leading-tight">{f.label}</span>
                  <span className="block font-ui text-[10px] uppercase tracking-widest text-base-content/40 mt-0.5">
                    {t(`settings.fontClass.${f.classification}`)}
                  </span>
                </button>
              )
            })}
          </PillGroup>
        </Field>

        <Field label={t('profile.textSize')}>
          <Segmented
            value={typography.fontSize}
            onChange={(k) => setTypography({ fontSize: k })}
            options={FONT_SIZE_ORDER.map((key) => ({ key, label: t(`settings.fontSizes.${key}`) }))}
          />
        </Field>

        <Field label={t('profile.lineSpacing')}>
          <Segmented
            value={typography.lineSpacing}
            onChange={(k) => setTypography({ lineSpacing: k })}
            options={LINE_SPACING_ORDER.map((key) => ({ key, label: t(`settings.lineSpacings.${key}`) }))}
          />
        </Field>

        <Field
          label={t('profile.columnWidth')}
          hint={t('profile.columnWidthHint')}
        >
          <Segmented
            value={typography.columnWidth}
            onChange={(k) => setTypography({ columnWidth: k })}
            options={COLUMN_WIDTH_ORDER.map((key) => ({ key, label: t(`settings.columnWidths.${key}`) }))}
          />
        </Field>
      </Section>

      {/* Preferences — one Section per manifest group, controls rendered by type.
          Changes are written live (no Save button needed for these). */}
      {PREF_GROUPS.map((group) => {
        const entries = PREFS.filter((p) => p.group === group.key)
        if (!entries.length) return null
        return (
          <Section key={group.key} title={prefGroupText(t, group, 'label')} hint={prefGroupText(t, group, 'hint')}>
            {entries.map((entry) => (
              <PrefControl
                key={entry.key}
                entry={entry}
                value={getPrefValue(prefs, entry)}
                onChange={(v) => writePref(entry.key, v)}
                isAdmin={isAdmin}
                circles={myCircles}
                groups={joinedGroups}
                serverTo={serverTo}
              />
            ))}
          </Section>
        )
      })}

      {/* Account (read-only) */}
      <Section title={t('profile.account')}>
        <Field label={t('profile.handle')} hint={t('profile.handleHint')}>
          <TextInput value={user.id} readOnly />
        </Field>
        <Field label={t('profile.server')} hint={t('profile.serverHint')}>
          <TextInput value={serverUrl ?? t('profile.serverLocal')} readOnly />
        </Field>
      </Section>

      <ChangePasswordSection client={client} t={t} />

      {!isVisiting && authUser && <ChangeEmailSection client={client} t={t} user={user} dispatch={dispatch} />}

      <ConnectedServersSection client={client} t={t} />

      {/* Save */}
      <div className="flex items-center justify-end gap-4 pt-4 border-t-2 border-base-300">
        {error && (
          <span role="alert" className="font-ui text-xs uppercase tracking-widest text-error">
            {error}
          </span>
        )}
        {saved && (
          <span className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-success">
            <Check size={13} />
            {t('common.saved')}
          </span>
        )}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || uploading > 0}
          className="px-6 py-2.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {saving
            ? t('common.saving')
            : t('common.save')
          }
        </button>
      </div>

      {!isVisiting && authUser && (
        <div className="pt-8 flex flex-col gap-8">
          <SignOutEverywhereSection client={client} t={t} />
          <DataExportSection client={client} t={t} />
          <DeleteAccountSection client={client} t={t} dispatch={dispatch} />
        </div>
      )}

    </div>
  )
}
