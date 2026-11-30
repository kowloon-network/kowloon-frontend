// UserForm -- create an account directly, skipping registration. Used by
// AdminUserNewPage at /admin/users/new. Two things this has to get right that
// a plain form wouldn't:
//  - the username is a handle (it becomes @user@domain and the actor URL), so
//    it's validated as a slug here rather than letting the server 400;
//  - when no password is given the server generates one and returns it ONCE.
//    onCreated gets the full response so the page can show that password.

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../../hooks/useClient'

const inputCls = 'w-full px-3 py-2 border-2 border-base-300 focus:border-primary bg-base-100 font-ui text-sm outline-none transition-colors'
const labelCls = 'font-ui text-xs uppercase tracking-widest text-base-content/50 mb-1 block'

export default function UserForm({ onCreated, onCancel }) {
  const { t } = useTranslation()
  const client = useClient()
  const [username, setUsername] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const badUsername = username.length > 0 && !/^[a-z0-9_]{2,32}$/.test(username)
  const badPassword = password.length > 0 && password.length < 8
  const canSubmit = username.length > 0 && !badUsername && !badPassword && !busy

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      const res = await client.admin.createUser({
        username,
        name: name || undefined,
        email: email || undefined,
        password: password || undefined,
      })
      onCreated(res)
    } catch (err) {
      setError(err?.message || t('admin.userNew.couldNotCreate'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && <p role="alert" className="font-ui text-xs text-error">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="new-user-username">{t('auth.username')}</label>
          <input id="new-user-username" type="text" value={username} autoFocus
            onChange={(e) => setUsername(e.target.value)}
            aria-describedby="new-user-username-hint" aria-invalid={badUsername || undefined}
            placeholder={t('admin.userNew.usernamePlaceholder')} className={inputCls} />
          <p id="new-user-username-hint" className={`font-reading text-xs italic mt-1 ${badUsername ? 'text-error' : 'text-base-content/40'}`}>
            {badUsername
              ? t('admin.userNew.badUsername')
              : t('admin.userNew.usernameHint')}
          </p>
        </div>

        <div>
          <label className={labelCls} htmlFor="new-user-name">{t('auth.displayName')}</label>
          <input id="new-user-name" type="text" value={name} onChange={(e) => setName(e.target.value)}
            placeholder={t('admin.userNew.namePlaceholder')} className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="new-user-email">{t('auth.email')}</label>
          <input id="new-user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder={t('admin.userNew.emailPlaceholder')} className={inputCls} />
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="new-user-password">{t('auth.password')}</label>
          <input id="new-user-password" type="text" value={password} onChange={(e) => setPassword(e.target.value)}
            aria-describedby="new-user-password-hint" aria-invalid={badPassword || undefined}
            placeholder={t('admin.userNew.passwordPlaceholder')} className={inputCls} />
          <p id="new-user-password-hint" className={`font-reading text-xs italic mt-1 ${badPassword ? 'text-error' : 'text-base-content/40'}`}>
            {badPassword ? t('admin.userNew.badPassword') : t('admin.userNew.passwordHint')}
          </p>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={!canSubmit}
          className="px-5 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed">
          {busy ? t('admin.creating') : t('admin.userNew.createUser')}
        </button>
        <button type="button" onClick={onCancel}
          className="px-5 py-2 border border-base-300 font-ui text-xs uppercase tracking-widest hover:bg-base-200 transition-colors">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
