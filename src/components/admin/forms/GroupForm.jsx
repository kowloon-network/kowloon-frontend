// GroupForm -- create or edit a server-owned Group. Used by
// AdminGroupEditPage for both /admin/groups/new and /admin/groups/:id/edit.

import { useTranslation } from 'react-i18next'
import { useState, useRef } from 'react'
import { X, ImagePlus } from 'lucide-react'
import { useClient } from '../../../hooks/useClient'

const RSVP_OPTIONS = ['open', 'serverOpen', 'serverApproval', 'approvalOnly', 'inviteOnly']

const VISIBILITY_OPTIONS = [
  { value: '@public', labelKey: 'visibility.Public' },
  { value: '@server', labelKey: 'adminContent.serverOnly' },
]

export default function GroupForm({ initial, onSave, onCancel }) {
  const client = useClient()
  const { t } = useTranslation()
  const [name, setName] = useState(initial?.name ?? '')
  const [summary, setSummary] = useState(initial?.summary ?? '')
  const [rsvpPolicy, setRsvpPolicy] = useState(initial?.rsvpPolicy ?? 'open')
  const [to, setTo] = useState(initial?.to || '@public')
  const [iconFile, setIconFile] = useState(null)
  const [iconPreview, setIconPreview] = useState(initial?.icon ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const iconInputRef = useRef(null)

  const handleIconChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIconFile(file)
    setIconPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      let iconValue
      if (iconFile) {
        const res = await client.files.upload({
          file: iconFile,
          filename: iconFile.name,
          contentType: iconFile.type,
          to,
          generateThumbnail: true,
        })
        iconValue = res?.file?.url
      }

      const opts = {
        name,
        summary: summary,
        rsvpPolicy,
        to,
        canReply: to,
        canReact: to,
        ...(iconValue ? { icon: iconValue } : {}),
      }

      let res
      if (initial?.id) {
        res = await client.admin.updateGroup({ groupId: initial.id, updates: opts })
        onSave(res.group)
      } else {
        res = await client.admin.createGroup(opts)
        onSave(res.group)
      }
    } catch (err) {
      setError(
        err?.status === 403 || err?.statusCode === 403
          ? t('adminContent.groups.onlyServer')
          : err?.message || t('adminContent.groups.saveFailed')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">

      {error && <p className="font-ui text-xs text-error">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('adminContent.field.nameRequired')}</label>
          <input value={name} onChange={(e) => setName(e.target.value)} required aria-label={t('adminContent.field.name')}
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none" />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2">
          <label className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('adminContent.field.description')}</label>
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} aria-label={t('adminContent.field.description')}
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none resize-y" />
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <label className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('adminContent.field.icon')}</label>
          {iconPreview ? (
            <div className="relative w-24">
              <img src={iconPreview} alt={t('adminContent.iconAlt')} className="w-24 h-24 object-cover" />
              <button type="button" onClick={() => { setIconFile(null); setIconPreview(null) }}
                className="absolute top-1 right-1 p-1 bg-base-100/90 text-base-content hover:text-error transition-colors" title={t('adminContent.removeIcon')} aria-label={t('adminContent.removeIcon')}>
                <X size={12} />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => iconInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-base-300 hover:border-primary text-base-content/40 hover:text-primary transition-colors font-ui text-xs uppercase tracking-widest self-start">
              <ImagePlus size={14} aria-hidden="true" /> {t('adminContent.uploadIcon')}
            </button>
          )}
          <input ref={iconInputRef} type="file" accept="image/*" aria-hidden="true" tabIndex={-1} onChange={handleIconChange} className="hidden" />
        </div>

        <div className="flex flex-col gap-1">
          <label className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('adminContent.field.joinPolicy')}</label>
          <select value={rsvpPolicy} onChange={(e) => setRsvpPolicy(e.target.value)} aria-label={t('adminContent.field.joinPolicy')}
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none">
            {RSVP_OPTIONS.map((v) => (
              <option key={v} value={v}>{t(`adminContent.rsvpSelect.${v}`)}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('adminContent.field.visibility')}</label>
          <select value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('adminContent.field.visibility')}
            className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none">
            {VISIBILITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{t(o.labelKey)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={saving || !name.trim()}
          className="px-5 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest disabled:opacity-50">
          {saving ? t('adminContent.savingDots') : initial?.id ? t('common.saveChanges') : t('adminContent.groups.create')}
        </button>
        <button type="button" onClick={onCancel}
          className="px-5 py-2 border border-base-300 font-ui text-xs uppercase tracking-widest hover:bg-base-200 transition-colors">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
