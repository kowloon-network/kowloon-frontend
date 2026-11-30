// InviteForm -- create an individual (email) or open invite. Used by
// AdminInviteNewPage at /admin/invites/new.

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../../hooks/useClient'

export default function InviteForm({ onCreated, onCancel }) {
  const { t } = useTranslation()
  const client = useClient()
  const [type, setType] = useState('individual')
  const [email, setEmail] = useState('')
  const [maxRedemptions, setMaxRedemptions] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const options = { type, note: note || undefined, expiresAt: expiresAt || undefined }
      if (type === 'individual') options.email = email
      if (type === 'open' && maxRedemptions) options.maxRedemptions = Number(maxRedemptions)
      const res = await client.admin.createInvite(options)
      onCreated(res.invite)
    } catch (err) {
      setError(err?.message || t('admin.invites.failedCreate'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && <p role="alert" className="font-ui text-xs text-error">{error}</p>}

      <div className="flex gap-0" role="radiogroup" aria-label={t('admin.invites.typeLabel')}>
        {['individual', 'open'].map((kind) => (
          <button key={kind} type="button" onClick={() => setType(kind)}
            role="radio" aria-checked={type === kind}
            className={`px-4 py-2 font-ui text-xs uppercase tracking-widest border-e border-base-300 last:border-e-0 transition-colors ${
              type === kind ? 'bg-secondary text-secondary-content' : 'bg-base-200 text-base-content/60 hover:bg-base-300'
            }`}>
            {t(`admin.invites.typeShort.${kind}`)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {type === 'individual' && (
          <div className="sm:col-span-2 flex flex-col gap-1">
            <label htmlFor="invite-email" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.invites.emailRequired')}</label>
            <input id="invite-email" value={email} onChange={(e) => setEmail(e.target.value)} required type="email"
              className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none" />
          </div>
        )}
        {type === 'open' && (
          <div className="flex flex-col gap-1">
            <label htmlFor="invite-max" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.invites.maxWeb')}</label>
            <input id="invite-max" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} type="number" min="1"
              placeholder={t('admin.invites.unlimited')}
              className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none" />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="invite-expires" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.invites.expires')}</label>
          <input id="invite-expires" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} type="date"
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none" />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="invite-note" className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.invites.note')}</label>
          <input id="invite-note" value={note} onChange={(e) => setNote(e.target.value)}
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none" />
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={saving}
          className="px-5 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest disabled:opacity-50">
          {saving ? t('admin.creating') : t('admin.invites.createInvite')}
        </button>
        <button type="button" onClick={onCancel}
          className="px-5 py-2 border border-base-300 font-ui text-xs uppercase tracking-widest hover:bg-base-200 transition-colors">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
