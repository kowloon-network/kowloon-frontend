// GroupBlockedPage -- /groups/:id/blocked
// People blocked from a group, with Unblock. Owner, admins and moderators
// only (GET /groups/:id/blocked). Mirrors the app's app/group/[id]/blocked.js.
// Unblocking doesn't add anyone back; it lets them ask to join again.

import { useParams, Link } from 'react-router-dom'
import { useEffect, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../hooks/useClient'
import Spinner from '../components/ui/Spinner'
import ErrorState from '../components/ui/ErrorState'
import { toast } from '../app/toast'
import sizedUrl from '../lib/sizedUrl'

export default function GroupBlockedPage() {
  const { id } = useParams()
  const client = useClient()
  const { t } = useTranslation()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    if (!client) return
    setLoading(true)
    setError(null)
    try {
      const res = await client.feeds.getGroupBlocked({ groupId: id })
      setItems(res?.blocked || [])
    } catch (e) {
      setError(
        e?.statusCode === 403 || e?.status === 403
          ? t('group.mod.blockedForbidden')
          : e?.message || t('group.mod.blockedLoadFailed')
      )
    } finally {
      setLoading(false)
    }
  }, [client, id, t])

  useEffect(() => { load() }, [load])

  const unblock = async (user) => {
    if (busyId) return
    setBusyId(user.id)
    try {
      await client.activities.unblockFromGroup({ groupId: id, userId: user.id })
      setItems((arr) => arr.filter((u) => u.id !== user.id))
      toast.success(t('group.mod.done.unblock', { name: user.name || user.id }))
    } catch (e) {
      toast.error(t('group.mod.unblockFailed'), { detail: e?.message })
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <Spinner centered />
  if (error) return <ErrorState message={error} onRetry={load} />

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link
          to={`/groups/${encodeURIComponent(id)}`}
          className="font-ui text-xs uppercase tracking-widest text-base-content/50 hover:text-primary transition-colors self-start"
        >
          <span aria-hidden="true" className="inline-block rtl:-scale-x-100">{'←'}</span> {t('group.backToGroup')}
        </Link>
        <h1 className="font-display text-4xl tracking-wide">{t('group.mod.blockedTitle')}</h1>
      </div>

      {items.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-ui text-lg text-base-content/70 mb-1">{t('group.mod.noBlocked')}</p>
          <p className="font-ui text-sm text-base-content/50">{t('group.mod.noBlockedHint')}</p>
        </div>
      ) : (
        <ul className="flex flex-col border-t border-base-300">
          {items.map((u) => (
            <li key={u.id} className="flex items-center gap-3 py-3 border-b border-base-300">
              <Link
                to={`/users/${encodeURIComponent(u.id)}`}
                aria-label={t('a11y.openProfile', { name: u.name || u.id })}
                className="w-10 h-10 shrink-0 rounded-full overflow-hidden bg-primary"
              >
                {u.icon && <img src={sizedUrl(u.icon, 200)} alt="" className="w-full h-full object-cover" loading="lazy" />}
              </Link>
              <div className="flex flex-col min-w-0 flex-1">
                <Link dir="auto" to={`/users/${encodeURIComponent(u.id)}`} className="font-ui text-sm font-bold text-base-content truncate hover:text-primary transition-colors">
                  {u.name || u.id}
                </Link>
                <span dir="auto" className="font-ui text-xs text-base-content/55 truncate">{u.id}</span>
              </div>
              <button
                onClick={() => unblock(u)}
                disabled={busyId === u.id}
                aria-busy={busyId === u.id}
                aria-label={t('group.a11y.unblock', { name: u.name || u.id })}
                className="shrink-0 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-40"
              >
                {t('group.mod.unblock')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
