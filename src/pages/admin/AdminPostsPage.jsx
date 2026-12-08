import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Trash2, RotateCcw, ExternalLink, Compass, Search, X } from 'lucide-react'
import { useClient } from '../../hooks/useClient'
import { useBatchSelect } from '../../hooks/useBatchSelect'
import stripHtml from '../../lib/stripHtml'
import Spinner from '../../components/ui/Spinner'
import BatchActionBar from '../../components/admin/BatchActionBar'
import AddToDiscoveryModal from '../../components/discover/AddToDiscoveryModal'
import { toast } from '../../app/toast'
import { AdminListHeader } from '../../components/admin/AdminPageHeader'

const SEARCH_DEBOUNCE_MS = 300
const SEARCH_MIN_CHARS = 2

function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

const TYPE_COLORS = {
  Note: 'bg-[#b76c00]/15 text-[#b76c00]',
  Article: 'bg-[#006893]/15 text-[#006893]',
  Media: 'bg-[#009084]/15 text-[#009084]',
  Link: 'bg-[#417843]/15 text-[#417843]',
  Event: 'bg-[#cc272e]/15 text-[#cc272e]',
}

// Mirrors the server's getServerActorId() fallback (`@${domain}`) — used only
// to decide whether to show the Edit affordance. The server is the source of
// truth: it 403s if a custom `actorId` setting makes this guess wrong.
function serverActorId(client) {
  try {
    return `@${new URL(client.http.baseUrl).host}`
  } catch {
    return null
  }
}

export default function AdminPostsPage() {
  const client = useClient()
  const { t } = useTranslation()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const [filter, setFilter] = useState('active')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [pending, setPending] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [discoveryItem, setDiscoveryItem] = useState(null)
  const { selected, toggle, selectAll, clear, isSelected, allSelected, someSelected, count } = useBatchSelect(posts)

  const ownActorId = serverActorId(client)

  // Same debounce as AdminUsersPage: text in the title/summary/body, or an
  // exact post id.
  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed.length > 0 && trimmed.length < SEARCH_MIN_CHARS) return
    // Back to page 1 with each new search (only runs when the text changes).
    const timer = setTimeout(() => { setSearch(trimmed); setPage(1) }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    if (!client) return
    setLoading(true)
    try {
      const params = { page }
      if (filter === 'deleted') params.showDeleted = true
      if (search) params.search = search
      const res = await client.admin.getPosts(params)
      setPosts(res?.orderedItems ?? [])
      setTotal(res?.totalItems ?? 0)
    } catch (err) {
      if (err?.status === 403 || err?.statusCode === 403) setDenied(true)
    } finally {
      setLoading(false)
    }
  }, [client, filter, page, search])

  useEffect(() => { load() }, [load])
  useEffect(() => { clear() }, [filter, page, search])

  const handleDelete = async (postId) => {
    setPending(true)
    try {
      await client.admin.deletePost({ postId })
      setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, deletedAt: new Date().toISOString() } : p))
    } catch (e) {
      // Say so (2026-11-29 audit: admin actions failed with no message).
      toast.error(t('adminContent.actionFailed'), { detail: e?.message })
    }
    setPending(false)
  }

  const handleRestore = async (postId) => {
    setPending(true)
    try {
      await client.admin.restorePost({ postId })
      setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, deletedAt: null } : p))
    } catch (e) {
      // Say so (2026-11-29 audit: admin actions failed with no message).
      toast.error(t('adminContent.actionFailed'), { detail: e?.message })
    }
    setPending(false)
  }

  const handleBatchSoftDelete = async () => {
    if (!confirm(t('adminContent.posts.softDelete', { count }))) return
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.deletePost({ postId: id })))
    clear()
    await load()
    setPending(false)
  }

  const handleBatchHardDelete = async () => {
    if (!confirm(t('adminContent.posts.hardDelete', { count }))) return
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.deletePost({ postId: id, fullDelete: true })))
    clear()
    await load()
    setPending(false)
  }

  const handleBatchRestore = async () => {
    setPending(true)
    await Promise.allSettled([...selected].map((id) => client.admin.restorePost({ postId: id })))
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
      <AdminListHeader title={t('adminContent.posts.title')} newTo="/admin/posts/new" newLabel={t('adminContent.posts.newPost')}
        aside={<span className="font-ui text-xs uppercase tracking-widest text-base-content/40">{t('adminContent.total', { count: total })}</span>} />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex gap-0">
          {FILTERS.map(([val, label]) => (
            <button key={val} aria-pressed={filter === val} onClick={() => { setFilter(val); setPage(1) }}
              className={`px-4 py-2 font-ui text-xs uppercase tracking-widest border-e border-base-300 last:border-e-0 transition-colors ${
                filter === val ? 'bg-secondary text-secondary-content' : 'bg-base-200 text-base-content/60 hover:bg-base-300'
              }`}>
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full max-w-64">
          <Search size={13} aria-hidden="true" className="absolute start-3 top-1/2 -translate-y-1/2 text-base-content/40" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('adminContent.posts.searchPlaceholder')}
            aria-label={t('adminContent.posts.searchPlaceholder')}
            className="w-full ps-8 pe-8 py-2 border border-base-300 focus:border-primary bg-base-100 font-ui text-sm outline-none"
          />
          {searchInput && (
            <button onClick={() => setSearchInput('')} title={t('a11y.clearSearch')} aria-label={t('a11y.clearSearch')}
              className="absolute end-2 top-1/2 -translate-y-1/2 text-base-content/40 hover:text-base-content transition-colors">
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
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
                {['id', 'type', 'titleContent', 'author', 'date', 'visibility', ''].map((h) => (
                  <th key={h || 'actions'} className="font-ui text-xs uppercase tracking-widest text-base-content/50 text-start pb-2 pe-4 last:pe-0">{h ? t(`adminContent.col.${h}`) : <span className="sr-only">{t('adminContent.col.actions')}</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id} className={`border-b border-base-300 hover:bg-base-200 ${p.deletedAt ? 'opacity-50' : ''} ${isSelected(p.id) ? 'bg-secondary/10' : ''}`}>
                  <td className="py-3 pe-3">
                    <input type="checkbox" checked={isSelected(p.id)} aria-label={t('adminContent.a11y.selectItem', { name: p.title || p.name || p.id })} onChange={() => toggle(p.id)} className="cursor-pointer" />
                  </td>
                  <td className="py-3 pe-4 max-w-32">
                    <Link dir="auto"
                      to={`/posts/${encodeURIComponent(p.id)}`}
                      title={p.id}
                      className="font-mono text-xs text-base-content/60 hover:text-primary transition-colors truncate block"
                    >
                      {p.id}
                    </Link>
                  </td>
                  <td className="py-3 pe-4">
                    <span className={`font-ui text-xs uppercase tracking-widest px-2 py-0.5 ${TYPE_COLORS[p.type] ?? 'bg-base-200 text-base-content/60'}`}>
                      {p.type ?? '?'}
                    </span>
                  </td>
                  <td className="py-3 pe-4 max-w-xs">
                    {(() => {
                      // || not ?? -- an empty-body Media post's stripHtml().slice() is "", which
                      // is non-nullish and would otherwise win over the "Untitled" fallback.
                      const label = p.title || p.name || p.summary || stripHtml(p.body).slice(0, 60) || <span className="italic text-base-content/40">{t('adminContent.untitled')}</span>
                      // Only server-owned posts are editable (server 403s otherwise).
                      return !p.deletedAt && ownActorId && p.actorId === ownActorId ? (
                        <Link to={`/admin/posts/${encodeURIComponent(p.id)}/edit`}
                          className="font-ui text-sm line-clamp-1 text-base-content/80 hover:text-primary transition-colors">
                          {label}
                        </Link>
                      ) : (
                        <span className="font-ui text-sm line-clamp-1 text-base-content/80">{label}</span>
                      )
                    })()}
                  </td>
                  <td dir="auto" className="py-3 pe-4 font-ui text-xs text-base-content/50 max-w-28 truncate">{p.actorId}</td>
                  <td className="py-3 pe-4 font-ui text-xs text-base-content/50 whitespace-nowrap">{fmtDate(p.createdAt)}</td>
                  <td className="py-3 pe-4">
                    <span className="font-ui text-xs uppercase tracking-widest text-base-content/40">{p.to ?? '—'}</span>
                  </td>
                  <td className="py-3 text-end whitespace-nowrap">
                    <Link to={`/posts/${encodeURIComponent(p.id)}`} className="p-1 text-base-content/30 hover:text-base-content transition-colors inline-block me-1" title={t('adminContent.view')} aria-label={t('adminContent.view')}>
                      <ExternalLink size={13} />
                    </Link>
                    {!p.deletedAt && (
                      <button onClick={() => setDiscoveryItem(p)}
                        className="p-1 text-base-content/30 hover:text-base-content transition-colors inline-block me-1" title={t('adminContent.addToDiscovery')} aria-label={t('adminContent.addToDiscovery')}>
                        <Compass size={13} />
                      </button>
                    )}
                    {p.deletedAt ? (
                      <button onClick={() => handleRestore(p.id)} disabled={pending}
                        className="p-1 text-base-content/40 hover:text-success transition-colors disabled:opacity-30" title={t('adminContent.restore')} aria-label={t('adminContent.a11y.restoreItem', { name: p.title || p.name || p.id })}>
                        <RotateCcw size={14} />
                      </button>
                    ) : (
                      <button onClick={() => handleDelete(p.id)} disabled={pending}
                        className="p-1 text-base-content/40 hover:text-error transition-colors disabled:opacity-30" title={t('common.delete')} aria-label={t('adminContent.a11y.deleteItem', { name: p.title || p.name || p.id })}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {posts.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center font-ui text-xs uppercase tracking-widest text-base-content/40">{search ? t('adminContent.posts.noMatches') : t('adminContent.posts.emptyTable')}</td></tr>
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

      <AddToDiscoveryModal
        item={discoveryItem}
        refType="Post"
        open={!!discoveryItem}
        onClose={() => setDiscoveryItem(null)}
      />
    </div>
  )
}
