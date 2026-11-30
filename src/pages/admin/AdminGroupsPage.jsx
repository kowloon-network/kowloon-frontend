import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Trash2, RotateCcw, ExternalLink, Pencil } from 'lucide-react'
import { useClient } from '../../hooks/useClient'
import { useBatchSelect } from '../../hooks/useBatchSelect'
import Spinner from '../../components/ui/Spinner'
import BatchActionBar from '../../components/admin/BatchActionBar'
import { toast } from '../../app/toast'
import { AdminListHeader } from '../../components/admin/AdminPageHeader'

function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

// Mirrors the server's getServerActorId() fallback (`@${domain}`) -- used only
// to decide whether to show the Edit affordance. The server is the source of
// truth: it 403s if a custom `actorId` setting makes this guess wrong.
function serverActorId(client) {
  try {
    return `@${new URL(client.http.baseUrl).host}`
  } catch {
    return null
  }
}

export default function AdminGroupsPage() {
  const client = useClient()
  const { t } = useTranslation()
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [filter, setFilter] = useState('active')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [pending, setPending] = useState(false)
  const { selected, toggle, selectAll, clear, isSelected, allSelected, someSelected, count } = useBatchSelect(groups)

  const ownActorId = serverActorId(client)

  const load = useCallback(async () => {
    if (!client) return
    setLoading(true)
    try {
      const params = { page }
      if (filter === 'deleted') params.showDeleted = true
      const res = await client.admin.getGroups(params)
      setGroups(res?.orderedItems ?? [])
      setTotal(res?.totalItems ?? 0)
    } catch (err) {
      if (err?.status === 403 || err?.statusCode === 403) setDenied(true)
    } finally {
      setLoading(false)
    }
  }, [client, filter, page])

  useEffect(() => { load() }, [load])
  useEffect(() => { clear() }, [filter, page])

  const handleDelete = async (groupId) => {
    setPending(true)
    try {
      await client.admin.deleteGroup({ groupId })
      setGroups((prev) => prev.map((g) => g.id === groupId ? { ...g, deletedAt: new Date().toISOString() } : g))
    } catch (e) {
      // Say so (2026-11-29 audit: admin actions failed with no message).
      toast.error(t('adminContent.actionFailed'), { detail: e?.message })
    }
    setPending(false)
  }

  const handleRestore = async (groupId) => {
    setPending(true)
    try {
      await client.admin.restoreGroup({ groupId })
      setGroups((prev) => prev.map((g) => g.id === groupId ? { ...g, deletedAt: null } : g))
    } catch (e) {
      // Say so (2026-11-29 audit: admin actions failed with no message).
      toast.error(t('adminContent.actionFailed'), { detail: e?.message })
    }
    setPending(false)
  }

  const handleBatchSoftDelete = async () => {
    if (!confirm(t('adminContent.groups.softDelete', { count }))) return
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.deleteGroup({ groupId: id })))
    clear()
    await load()
    setPending(false)
  }

  const handleBatchHardDelete = async () => {
    if (!confirm(t('adminContent.groups.hardDelete', { count }))) return
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.deleteGroup({ groupId: id, fullDelete: true })))
    clear()
    await load()
    setPending(false)
  }

  const handleBatchRestore = async () => {
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.restoreGroup({ groupId: id })))
    clear()
    await load()
    setPending(false)
  }

  if (denied) return (
    <div className="py-16 text-center"><p className="font-display text-3xl tracking-wide">{t('adminContent.accessDenied')}</p></div>
  )

  const FILTERS = [['active', t('adminContent.active')], ['deleted', t('adminContent.deleted')]]
  const limit = 20
  const pages = Math.ceil(total / limit)

  return (
    <div>
      <AdminListHeader title={t('adminContent.groups.title')} newTo="/admin/groups/new" newLabel={t('adminContent.groups.newGroup')}
        aside={<span className="font-ui text-xs uppercase tracking-widest text-base-content/40">{t('adminContent.total', { count: total })}</span>} />

      <div className="flex gap-0 mb-4">
        {FILTERS.map(([val, label]) => (
          <button key={val} aria-pressed={filter === val} onClick={() => { setFilter(val); setPage(1) }}
            className={`px-4 py-2 font-ui text-xs uppercase tracking-widest border-e border-base-300 last:border-e-0 transition-colors ${
              filter === val ? 'bg-secondary text-secondary-content' : 'bg-base-200 text-base-content/60 hover:bg-base-300'
            }`}>
            {label}
          </button>
        ))}
      </div>

      <BatchActionBar count={count} filter={filter} busy={pending}
        onSoftDelete={handleBatchSoftDelete} onHardDelete={handleBatchHardDelete}
        onRestore={handleBatchRestore} onClear={clear} />

      {loading ? <Spinner centered /> : (
        <>
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-base-300">
                <th className="pb-2 pe-3 w-6">
                  <input type="checkbox" checked={allSelected} ref={(el) => { if (el) el.indeterminate = someSelected }}
                    aria-label={t('adminContent.a11y.selectAll')}
                    onChange={() => allSelected ? clear() : selectAll()} className="cursor-pointer" />
                </th>
                {['name', 'creator', 'members', 'created', 'status', ''].map((h) => (
                  <th key={h || 'actions'} className="font-ui text-xs uppercase tracking-widest text-base-content/50 text-start pb-2 pe-4 last:pe-0">{h ? t(`adminContent.col.${h}`) : <span className="sr-only">{t('adminContent.col.actions')}</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id} className={`border-b border-base-300 hover:bg-base-200 ${g.deletedAt ? 'opacity-50' : ''} ${isSelected(g.id) ? 'bg-secondary/10' : ''}`}>
                  <td className="py-3 pe-3">
                    <input type="checkbox" checked={isSelected(g.id)} aria-label={t('adminContent.a11y.selectItem', { name: g.name ?? g.id })} onChange={() => toggle(g.id)} className="cursor-pointer" />
                  </td>
                  <td className="py-3 pe-4">
                    {/* Only server-owned items are editable; others link to the public view. */}
                    <Link dir="auto" to={!g.deletedAt && ownActorId && g.actorId === ownActorId
                      ? `/admin/groups/${encodeURIComponent(g.id)}/edit`
                      : `/groups/${encodeURIComponent(g.id)}`}
                      className="font-ui text-sm hover:text-primary transition-colors">
                      {g.name ?? g.id}
                    </Link>
                  </td>
                  <td dir="auto" className="py-3 pe-4 font-ui text-xs text-base-content/50 max-w-28 truncate">{g.actorId}</td>
                  <td className="py-3 pe-4 font-ui text-sm">{g.memberCount ?? '—'}</td>
                  <td className="py-3 pe-4 font-ui text-xs text-base-content/50 whitespace-nowrap">{fmtDate(g.createdAt)}</td>
                  <td className="py-3 pe-4">
                    <span className={`font-ui text-xs uppercase tracking-widest px-2 py-0.5 ${g.deletedAt ? 'bg-error/15 text-error' : 'bg-success/15 text-success'}`}>
                      {g.deletedAt ? t('adminContent.deleted') : t('adminContent.active')}
                    </span>
                  </td>
                  <td className="py-3 text-end whitespace-nowrap">
                    <Link to={`/groups/${encodeURIComponent(g.id)}`}
                      className="p-1 text-base-content/30 hover:text-base-content transition-colors inline-block me-1" title={t('adminContent.view')} aria-label={t('adminContent.a11y.viewItem', { name: g.name ?? g.id })}>
                      <ExternalLink size={13} />
                    </Link>
                    {!g.deletedAt && ownActorId && g.actorId === ownActorId && (
                      <Link to={`/admin/groups/${encodeURIComponent(g.id)}/edit`}
                        className="p-1 text-base-content/30 hover:text-base-content transition-colors inline-block me-1" title={t('common.edit')} aria-label={t('adminContent.a11y.editItem', { name: g.name ?? g.id })}>
                        <Pencil size={13} />
                      </Link>
                    )}
                    {g.deletedAt ? (
                      <button onClick={() => handleRestore(g.id)} disabled={pending}
                        className="p-1 text-base-content/40 hover:text-success transition-colors disabled:opacity-30" title={t('adminContent.restore')} aria-label={t('adminContent.a11y.restoreItem', { name: g.name ?? g.id })}>
                        <RotateCcw size={14} />
                      </button>
                    ) : (
                      <button onClick={() => handleDelete(g.id)} disabled={pending}
                        className="p-1 text-base-content/40 hover:text-error transition-colors disabled:opacity-30" title={t('common.delete')} aria-label={t('adminContent.a11y.deleteItem', { name: g.name ?? g.id })}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {groups.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center font-ui text-xs uppercase tracking-widest text-base-content/40">{t('adminContent.groups.emptyTable')}</td></tr>
              )}
            </tbody>
          </table>

          {pages > 1 && (
            <div className="flex items-center gap-3 mt-6">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}
                className="font-ui text-xs uppercase tracking-widest px-3 py-1.5 border border-base-300 disabled:opacity-30 hover:bg-base-200 transition-colors">
                {t('pagination.prevShort')}
              </button>
              <span className="font-ui text-xs text-base-content/50">{t('pagination.pageSlash', { page, total: pages })}</span>
              <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages}
                className="font-ui text-xs uppercase tracking-widest px-3 py-1.5 border border-base-300 disabled:opacity-30 hover:bg-base-200 transition-colors">
                {t('pagination.next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
