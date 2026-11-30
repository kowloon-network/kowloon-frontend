// AdminInvitesPage -- list and deactivate invites. Creating one lives on
// AdminInviteNewPage.

import { useState, useEffect, useCallback } from 'react'
import { Trash2, Copy, Check, QrCode, Download, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'
import { toast } from '../../app/toast'
import { AdminListHeader } from '../../components/admin/AdminPageHeader'

function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function QRModal({ invite, onClose }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  const handleSave = () => {
    const a = document.createElement('a')
    a.href = invite.qrCode
    a.download = `invite-${invite.code}.png`
    a.click()
  }

  const handleCopyImage = async () => {
    try {
      const res = await fetch(invite.qrCode)
      const blob = await res.blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Fallback: copy the URL instead
      await navigator.clipboard.writeText(invite.url ?? invite.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-base-content/40" onClick={onClose}>
      <div className="bg-base-100 border-2 border-base-content p-6 flex flex-col gap-4 w-80" onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-labelledby="invite-qr-title">
        <div className="flex items-baseline justify-between">
          <h2 id="invite-qr-title" className="font-display text-2xl tracking-wide">{t('admin.invites.qrTitle')}</h2>
          <button onClick={onClose} aria-label={t('common.close')} className="p-1 text-base-content/40 hover:text-base-content transition-colors">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <img src={invite.qrCode} alt={t('admin.invites.qrAlt')} className="w-full" />

        <p className="font-mono text-xs text-base-content/50 break-all">{invite.url ?? invite.code}</p>

        <div className="flex gap-2">
          <button onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest">
            <Download size={13} aria-hidden="true" /> {t('common.save')}
          </button>
          <button onClick={handleCopyImage}
            className="flex items-center gap-2 px-4 py-2 border-2 border-base-300 font-ui text-xs uppercase tracking-widest hover:bg-base-200 transition-colors">
            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            {copied ? t('admin.copiedBang') : t('common.copy')}
          </button>
        </div>
      </div>
    </div>
  )
}

function CopyButton({ text, label }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button onClick={handleCopy} className="p-1 text-base-content/30 hover:text-base-content transition-colors" title={t('common.copy')}
      aria-label={copied ? t('admin.copied') : (label ?? t('common.copy'))}>
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
    </button>
  )
}

export default function AdminInvitesPage() {
  const { t } = useTranslation()
  const client = useClient()
  const [invites, setInvites] = useState([])
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [filter, setFilter] = useState('active')
  const [pending, setPending] = useState(null)
  const [qrInvite, setQrInvite] = useState(null)

  const load = useCallback(async () => {
    if (!client) return
    setLoading(true)
    try {
      const params = { limit: 100 }
      if (filter === 'active') params.active = true
      else if (filter === 'inactive') params.active = false
      const res = await client.admin.getInvites(params)
      setInvites(res?.orderedItems ?? [])
    } catch (err) {
      if (err?.status === 403 || err?.statusCode === 403) setDenied(true)
    } finally {
      setLoading(false)
    }
  }, [client, filter])

  useEffect(() => { load() }, [load])

  const handleDeactivate = async (inviteId) => {
    if (!confirm(t('admin.invites.confirmDeactivate'))) return
    setPending(inviteId)
    try {
      await client.admin.deleteInvite({ inviteId })
      setInvites((prev) => prev.map((i) => i.id === inviteId ? { ...i, active: false } : i))
    } catch (e) {
      // Say so (2026-11-29 audit: admin actions failed with no message).
      toast.error(t('admin.didntWork'), { detail: e?.message })
    }
    setPending(null)
  }

  if (denied) return (
    <div className="py-16 text-center"><p className="font-display text-3xl tracking-wide">{t('admin.accessDenied')}</p></div>
  )

  const FILTERS = [['active', t('admin.active')], ['inactive', t('admin.inactive')], ['all', t('admin.all')]]
  const typeShort = (type) => (type === 'open' || type === 'individual' ? t(`admin.invites.typeShort.${type}`) : type)

  return (
    <div>
      {qrInvite && <QRModal invite={qrInvite} onClose={() => setQrInvite(null)} />}

      <AdminListHeader title={t('admin.invites.title')} newTo="/admin/invites/new" newLabel={t('admin.invites.newInvite')} />

      <div className="flex gap-0 mb-6">
        {FILTERS.map(([val, label]) => (
          <button key={val} onClick={() => setFilter(val)} aria-pressed={filter === val}
            className={`px-4 py-2 font-ui text-xs uppercase tracking-widest border-e border-base-300 last:border-e-0 transition-colors ${
              filter === val ? 'bg-secondary text-secondary-content' : 'bg-base-200 text-base-content/60 hover:bg-base-300'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {loading ? <Spinner centered /> : (
        <table className="w-full">
          <thead>
            <tr className="border-b-2 border-base-300">
              {[
                t('admin.invites.colType'), t('admin.invites.colCode'), t('admin.invites.colRecipient'),
                t('admin.invites.colRedeemed'), t('admin.invites.colExpires'), t('admin.invites.colStatus'),
              ].map((h) => (
                <th key={h} className="font-ui text-xs uppercase tracking-widest text-base-content/50 text-start pb-2 pe-4 last:pe-0">{h}</th>
              ))}
              <th className="font-ui text-xs uppercase tracking-widest text-base-content/50 text-start pb-2 pe-4 last:pe-0">
                <span className="sr-only">{t('admin.invites.colActions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invites.map((inv) => (
              <tr key={inv.id} className={`border-b border-base-300 hover:bg-base-200 ${!inv.active ? 'opacity-50' : ''}`}>
                <td className="py-3 pe-4">
                  <span className="font-ui text-xs uppercase tracking-widest px-2 py-0.5 bg-base-200">{typeShort(inv.type)}</span>
                </td>
                <td className="py-3 pe-4">
                  <span className="font-mono text-xs">{inv.code}</span>
                  <CopyButton text={inv.url ?? inv.code} label={t('admin.invites.copyLinkFor', { code: inv.code })} />
                </td>
                <td className="py-3 pe-4 font-ui text-xs text-base-content/60 max-w-36 truncate">
                  {inv.email ?? inv.note ?? '—'}
                </td>
                <td className="py-3 pe-4 font-ui text-xs text-base-content/60">
                  {inv.type === 'open'
                    ? `${inv.redemptionCount ?? 0}${inv.maxRedemptions ? ` / ${inv.maxRedemptions}` : ''}`
                    : inv.usedAt ? fmtDate(inv.usedAt) : t('admin.invites.notRedeemedShort')
                  }
                </td>
                <td className="py-3 pe-4 font-ui text-xs text-base-content/50 whitespace-nowrap">{fmtDate(inv.expiresAt)}</td>
                <td className="py-3 pe-4">
                  <span className={`font-ui text-xs uppercase tracking-widest px-2 py-0.5 ${inv.active ? 'bg-success/15 text-success' : 'bg-base-300 text-base-content/50'}`}>
                    {inv.active ? t('admin.active') : t('admin.inactive')}
                  </span>
                </td>
                <td className="py-3 text-end whitespace-nowrap">
                  {inv.qrCode && (
                    <button onClick={() => setQrInvite(inv)}
                      className="p-1 text-base-content/30 hover:text-base-content transition-colors me-1" title={t('admin.invites.showQr')} aria-label={t('admin.invites.showQr')}>
                      <QrCode size={14} aria-hidden="true" />
                    </button>
                  )}
                  {inv.active && (
                    <button onClick={() => handleDeactivate(inv.id)} disabled={pending === inv.id}
                      className="p-1 text-base-content/40 hover:text-error transition-colors disabled:opacity-30" title={t('admin.deactivate')} aria-label={t('admin.deactivate')}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {invites.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center font-ui text-xs uppercase tracking-widest text-base-content/40">{t('admin.invites.noneFound')}</td></tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  )
}
