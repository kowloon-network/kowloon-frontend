// GroupPage -- the group IS the conversation (Facebook-style, 2026-12-20):
// header, then tabs. Posts (a "Write something" box for members, pinned
// posts, then newest first), About (description, rules, details), Members
// (with the moderation menu), Media (photo grid) and Events (upcoming first).
// The tab lives in ?tab= so it can be linked. Edit/Delete for owner only.

import { useParams, Link, useNavigate, useSearchParams, Navigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MapPin, ExternalLink, Users, UserPlus, UserCheck, Pencil, Trash2, Inbox, Pin, Share2, Copy, Check, Compass, Flag, Ban } from 'lucide-react'
import { useClient } from '../hooks/useClient'
import { joinNeedsApproval, canJoinGroup, RSVP_POLICIES } from '../lib/groups'
import { useFeed } from '../hooks/useFeed'
import PostList, { MediaGrid } from '../components/posts/PostList'
import PostCard from '../components/posts/PostCard'
import UserAvatar from '../components/ui/UserAvatar'
import RssFeedLink from '../components/ui/RssFeedLink'
import EmptyState from '../components/ui/EmptyState'
import LoadMoreButton from '../components/ui/LoadMoreButton'
import { GroupPageContext } from '../components/groups/GroupPageContext'
import { toast } from '../app/toast'
import PostComposer from '../components/posts/PostComposer'
import TypeFilter from '../components/posts/TypeFilter'
import ComposeFab from '../components/posts/ComposeFab'
import CircleIcon from '../components/ui/CircleIcon'
import GroupMemberList from '../components/groups/GroupMemberList'
import Spinner from '../components/ui/Spinner'
import ErrorState from '../components/ui/ErrorState'
import AddToDiscoveryModal from '../components/discover/AddToDiscoveryModal'
import ReportDialog from '../components/ui/ReportDialog'
import sizedUrl from '../lib/sizedUrl'

const hexMask = {
  WebkitMaskImage: 'url(/hex-mask.svg)',
  maskImage: 'url(/hex-mask.svg)',
  maskSize: 'contain',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
}

const TABS = ['posts', 'about', 'members', 'media', 'events']

// Page-based feed response -> { items, nextCursor, hasMore } for useFeed.
function pageResult(res, page) {
  const items = res?.orderedItems ?? []
  const { totalItems = 0, itemsPerPage = 20 } = res ?? {}
  const fetchedPage = res?.page ?? page
  const hasMore = fetchedPage * itemsPerPage < totalItems
  return { items, nextCursor: hasMore ? fetchedPage + 1 : null, hasMore }
}

// ── About ─────────────────────────────────────────────────────────────────────

function GroupAbout({ group }) {
  const { t, i18n } = useTranslation()
  const policy = RSVP_POLICIES.some((p) => p.value === group.rsvpPolicy) ? group.rsvpPolicy : 'open'
  const created = group.createdAt
    ? new Date(group.createdAt).toLocaleDateString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric' })
    : null
  const heading = 'font-ui text-xs uppercase tracking-widest text-base-content/60'
  return (
    <div className="flex flex-col gap-6 pt-2">
      <section className="flex flex-col gap-2">
        <h2 className={heading}>{t('group.description')}</h2>
        <p dir="auto" className="font-reading text-base leading-relaxed whitespace-pre-wrap">
          {group.summary || <span className="text-base-content/50">{t('group.noDescription')}</span>}
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className={heading}>{t('group.rules')}</h2>
        <p dir="auto" className="font-reading text-base leading-relaxed whitespace-pre-wrap">
          {group.rules || <span className="text-base-content/50">{t('group.noRules')}</span>}
        </p>
      </section>
      <section className="flex flex-col gap-2 font-ui text-sm">
        <p>{t(`group.policyLabel.${policy}`)}</p>
        {group.location?.name && (
          <p className="flex items-center gap-1.5"><MapPin size={13} /> {group.location.name}</p>
        )}
        <p>
          {t('group.startedBy')}{' '}
          <Link to={`/users/${encodeURIComponent(group.actor?.id ?? group.actorId)}`} className="font-bold hover:text-primary">
            {group.actor?.name ?? group.actor?.id ?? group.actorId}
          </Link>
        </p>
        {created && <p>{t('group.startedOn', { date: created })}</p>}
      </section>
    </div>
  )
}

// ── Media: photos and videos from the group's posts ───────────────────────────

function GroupMediaTab({ client, groupId, refreshKey }) {
  const { t } = useTranslation()
  const fetchMedia = useCallback(async (cursor) => {
    const page = cursor ?? 1
    const res = await client.feeds.getGroupPosts({ groupId, page, kinds: ['photo', 'video'] })
    return pageResult(res, page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, groupId, refreshKey])
  const { items, hasMore, loading, loadingMore, error, loadMore } = useFeed(client ? fetchMedia : null)
  if (loading) return <Spinner centered />
  if (error) return <ErrorState message={error} />
  if (!items.length) return <EmptyState message={t('group.noMedia')} />
  return <MediaGrid posts={items} hasMore={hasMore} loadingMore={loadingMore} onLoadMore={loadMore} />
}

// ── Events: upcoming first (soonest at the top), then past ones ───────────────

function GroupEventsTab({ client, groupId, refreshKey }) {
  const { t } = useTranslation()
  const fetchEvents = useCallback(async (cursor) => {
    const page = cursor ?? 1
    const res = await client.feeds.getGroupPosts({ groupId, page, type: 'Event' })
    return pageResult(res, page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, groupId, refreshKey])
  const { items, hasMore, loading, loadingMore, error, loadMore, removeItem } = useFeed(client ? fetchEvents : null)
  const [upcoming, past] = useMemo(() => splitEvents(items), [items])
  if (loading) return <Spinner centered />
  if (error) return <ErrorState message={error} />
  if (!items.length) return <EmptyState message={t('group.noEvents')} />
  const heading = 'font-ui text-xs uppercase tracking-widest text-base-content/60 border-b border-base-300 pb-2'
  return (
    <div className="flex flex-col gap-4">
      {upcoming.length > 0 && <h2 className={heading}>{t('group.upcoming')}</h2>}
      {upcoming.map((p) => <PostCard key={p.id} post={p} onDeleted={removeItem} />)}
      {past.length > 0 && <h2 className={heading}>{t('group.past')}</h2>}
      {past.map((p) => <PostCard key={p.id} post={p} onDeleted={removeItem} />)}
      <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={loadMore} />
    </div>
  )
}

function splitEvents(items, now = Date.now()) {
  const start = (p) => new Date(p.startTime ?? p.event?.startDate ?? p.publishedAt ?? 0).getTime()
  const end = (p) => new Date(p.endTime ?? p.event?.endDate ?? p.startTime ?? p.event?.startDate ?? 0).getTime()
  const upcoming = items.filter((p) => Math.max(start(p), end(p)) >= now).sort((a, b) => start(a) - start(b))
  const past = items.filter((p) => Math.max(start(p), end(p)) < now).sort((a, b) => start(b) - start(a))
  return [upcoming, past]
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GroupPage() {
  const { id } = useParams()
  const client = useClient()
  const authUser = useSelector((state) => state.auth.user)
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { activeTypes } = useSelector((state) => state.feed)

  const [group, setGroup]     = useState(null)
  const [members, setMembers] = useState([])
  const [viewerCanReview, setViewerCanReview] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)
  const [joined, setJoined]   = useState(false)
  const [requested, setRequested] = useState(false)
  const [joinError, setJoinError] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'posts'
  const setTab = (next) => setSearchParams(next === 'posts' ? {} : { tab: next }, { replace: true })
  const [pinned, setPinned] = useState([])
  const [refreshKey, setRefreshKey] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [discoveryOpen, setDiscoveryOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerType, setComposerType] = useState('Note')

  const containerRef = useRef(null)
  const [shadowProgress, setShadowProgress] = useState(0)

  // Load group metadata + members
  const loadGroup = useCallback(async () => {
    if (!client) return
    setLoading(true)
    setError(null)
    try {
      const [groupRes, membersRes] = await Promise.all([
        client.feeds.getGroup({ groupId: id }),
        client.feeds.getGroupMembers({ groupId: id }).catch(() => null),
      ])
      const g = groupRes?.item ?? groupRes
      setGroup(g)
      // GET /groups/:id/members answers { members, totalItems }; the other
      // shapes are kept for safety. Reading only orderedItems/items left the
      // list empty and every member looking like an outsider (2026-11-29).
      const memberList = membersRes?.members ?? membersRes?.orderedItems ?? membersRes?.items ?? []
      setMembers(memberList)
      setViewerCanReview(!!membersRes?.viewerCanReview)
      if (authUser) {
        setJoined(memberList.some((m) => m.id === authUser.id))
      }
    } catch (err) {
      setError(err.message || t('group.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [client, id, authUser, t])

  useEffect(() => { loadGroup() }, [loadGroup])

  // After a moderation action: refresh just the roster, without the
  // full-page spinner (keeps the reader's place and keyboard focus).
  const reloadMembers = useCallback(async () => {
    if (!client) return
    try {
      const res = await client.feeds.getGroupMembers({ groupId: id })
      const list = res?.members ?? res?.orderedItems ?? res?.items ?? []
      setMembers(list)
      setViewerCanReview(!!res?.viewerCanReview)
      if (authUser) setJoined(list.some((m) => m.id === authUser.id))
    } catch {}
  }, [client, id, authUser])

  // Scroll-driven header shadow
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let parent = el.parentElement
    while (parent && getComputedStyle(parent).overflowY === 'visible') {
      parent = parent.parentElement
    }
    if (!parent) return
    const handleScroll = () => setShadowProgress(Math.min(parent.scrollTop / 60, 1))
    parent.addEventListener('scroll', handleScroll, { passive: true })
    return () => parent.removeEventListener('scroll', handleScroll)
  }, [])

  // Posts feed via useFeed
  const fetchPosts = useCallback(async (cursor) => {
    const page = cursor ?? 1
    const res = await client.feeds.getGroupPosts({
      groupId: id,
      page,
      // Group feeds filter by a single server-side `type` — send the first
      // active type (matches mobile; the group route can't multi-filter).
      type: activeTypes[0],
    })
    // Pinned posts arrive on page 1 of the unfiltered list only.
    if (page === 1) setPinned(res?.pinned ?? [])
    return pageResult(res, page)
  }, [client, id, activeTypes, refreshKey])

  const { items: posts, hasMore, loading: postsLoading, loadingMore, error: postsError, loadMore, removeItem } = useFeed(
    client && group && tab === 'posts' ? fetchPosts : null
  )

  // Owner, admins and moderators pin up to 3 posts (POST /groups/:id/pin).
  const togglePin = useCallback(async (post, pin) => {
    try {
      await client.feeds.pinGroupPost({ groupId: id, postId: post.id, pinned: pin })
      toast.success(pin ? t('group.pinnedToast') : t('group.unpinnedToast'))
      setRefreshKey((k) => k + 1)
    } catch (err) {
      toast.error(t('group.pinFailed'), { detail: err?.message })
    }
  }, [client, id, t])

  const groupCtx = useMemo(() => ({
    groupId: group?.id ?? id,
    canPin: viewerCanReview,
    pinnedIds: pinned.map((p) => p.id),
    togglePin,
  }), [group?.id, id, viewerCanReview, pinned, togglePin])

  // A join to an approval-only group is a REQUEST: the server answers
  // status "pending", and the button must say so rather than "Joined".
  // Failures are shown, not swallowed (2026-11-29 audit).
  const handleJoinToggle = async () => {
    if (!client || requested) return
    setJoinError(null)
    try {
      if (joined) {
        await client.activities.leaveGroup({ groupId: id })
        setJoined(false)
      } else {
        const res = await client.activities.joinGroup({ groupId: id })
        if (res?.result?.status === 'pending') setRequested(true)
        else setJoined(true)
      }
    } catch (err) {
      setJoinError(err?.message || t('group.joinFailed'))
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(t('group.confirmDelete'))) return
    setDeleting(true)
    try {
      await client.activities.deleteGroup({ groupId: id })
      navigate('/groups', { replace: true })
    } catch (err) {
      setError(err.message || t('group.deleteFailed'))
      setDeleting(false)
    }
  }

  if (loading) return <Spinner centered />
  if (error)   return <ErrorState message={error} onRetry={loadGroup} />
  if (!group)  return null

  const isLoggedIn    = !!authUser
  const isOwner       = authUser && group.actor?.id === authUser.id
  const isMember      = joined
  const needsApproval = joinNeedsApproval(group.rsvpPolicy)
  // Groups are server-only for now (the server refuses cross-server joins),
  // so no Join on another server's group.
  const groupDomain   = String(group.id || id || '').split('@').pop()
  const viewerDomain  = String(authUser?.id || '').split('@').pop()
  const groupIsRemote = !!viewerDomain && !!groupDomain && groupDomain !== viewerDomain
  const canJoin       = canJoinGroup(group.rsvpPolicy) && !groupIsRemote


  // In-network share: the group's page URL on this server.
  const shareUrl = `${window.location.origin}/groups/${encodeURIComponent(group.id)}`

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  return (
    <GroupPageContext.Provider value={groupCtx}>
    <div ref={containerRef} className="flex flex-col gap-6">
      {group.to === '@public' && (
        <RssFeedLink href={`/groups/${encodeURIComponent(group.id)}/posts?rss`} title={t('group.rssTitle', { name: group.name ?? id })} />
      )}

      {/* Hero banner — scrolls away, not sticky */}
      {group.image && (
        <div className="-mx-0 -mt-0 w-full overflow-hidden" style={{ aspectRatio: '3/1' }}>
          <img
            src={sizedUrl(group.image, 1200)}
            alt=""
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Sticky group header */}
      <div
        className="sticky top-0 bg-base-100 z-10 flex flex-col gap-4 pt-6 pb-6 px-4 border-b-2 border-base-300"
        style={{
          filter: `drop-shadow(${shadowProgress * 8}px ${shadowProgress * 8}px ${shadowProgress * 2}px rgba(0,0,0,${(shadowProgress * 0.35).toFixed(3)}))`,
          transform: `translate(${shadowProgress * -3}px, ${shadowProgress * -3}px)`,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          {/* Icon + name/meta — actions drop below this on narrow screens */}
          <div className="flex items-start gap-4 min-w-0 flex-1 w-full">
          {/* Icon */}
          {group.icon
            ? <img src={sizedUrl(group.icon, 200)} alt="" className="w-20 h-20 object-cover shrink-0" style={hexMask} />
            : <div className="w-20 h-20 bg-secondary flex items-center justify-center shrink-0" style={hexMask}>
                <CircleIcon type="group" size="lg" className="text-secondary-content opacity-70" />
              </div>
          }

          {/* Name + meta */}
          <div className="flex flex-col gap-2 min-w-0 pt-1 flex-1">
            <h1 dir="auto" className="font-display text-4xl leading-none tracking-wide">{group.name}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-ui text-xs uppercase tracking-widest text-base-content/60">
              <Link dir="auto"
                to={`/users/${encodeURIComponent(group.actor?.id)}`}
                className="font-bold hover:text-primary transition-colors"
              >
                {group.actor?.name ?? group.actor?.id}
              </Link>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Users size={10} />
                {t('common.members', { count: group.memberCount ?? members.length })}
              </span>
              {group.location?.name && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <MapPin size={10} />
                    {group.location.name}
                  </span>
                </>
              )}
              <span>·</span>
              <span>
                {t(`group.policyLabel.${
                  RSVP_POLICIES.some((p) => p.value === group.rsvpPolicy) ? group.rsvpPolicy : 'open'
                }`)}
              </span>
            </div>

            {group.summary && (
              <p className="font-reading text-base text-base-content/80 leading-relaxed">
                {group.summary}
              </p>
            )}

            {group.urls?.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {group.urls.map((url) => {
                  let display = url
                  try { display = new URL(url).hostname.replace(/^www\./, '') } catch {}
                  return (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 font-ui text-xs uppercase tracking-widest text-primary hover:opacity-70 transition-opacity"
                    >
                      <ExternalLink size={10} />
                      {display}
                    </a>
                  )
                })}
              </div>
            )}
          </div>
          </div>

          {/* Actions — a wrapping row under the name on mobile, a right-aligned
              column beside it from sm: up (so buttons never overlap the title) */}
          <div className="flex flex-row flex-wrap sm:flex-col items-start sm:items-end gap-2 shrink-0 pt-1 w-full sm:w-auto">
            {/* Share — post the group as a Link to your network (in-network) */}
            {isLoggedIn && (
              <button
                onClick={() => setSharing(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
              >
                <Share2 size={12} /> {t('group.share')}
              </button>
            )}
            <button
              onClick={handleCopyLink}
              aria-live="polite"
              className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
            >
              {copied
                ? <><Check size={12} /> {t('group.copied')}</>
                : <><Copy size={12} /> {t('group.copyLink')}</>
              }
            </button>
            {isLoggedIn && !isOwner && (joined || canJoin) && (
              <button
                onClick={handleJoinToggle}
                aria-pressed={joined}
                className={`flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest transition-colors ${
                  joined
                    ? 'bg-primary text-primary-content hover:bg-primary/80'
                    : 'border border-base-300 text-base-content/60 hover:border-primary hover:text-primary'
                }`}
              >
                {joined
                  ? <><UserCheck size={12} /> {t('group.joined')}</>
                  : requested
                    ? <><UserCheck size={12} /> {t('group.requested')}</>
                  : needsApproval
                    ? <><UserPlus size={12} /> {t('group.requestJoin')}</>
                    : <><UserPlus size={12} /> {t('group.join')}</>
                }
              </button>
            )}
            {joinError && (
              <p role="alert" className="font-ui text-xs text-error">{joinError}</p>
            )}
            {isLoggedIn && !isOwner && !joined && !canJoin && (
              <span className="font-ui text-xs uppercase tracking-widest text-base-content/40">
                {groupIsRemote
                  ? t('group.otherServerOnly', {  domain: groupDomain })
                  : t('group.inviteOnly')}
              </span>
            )}
            {isLoggedIn && !isOwner && (
              <button
                onClick={() => setReportOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
              >
                <Flag size={12} /> {t('group.report')}
              </button>
            )}
            {(authUser?.isServerAdmin || authUser?.isServerMod) && (
              <button
                onClick={() => setDiscoveryOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
              >
                <Compass size={12} /> {t('discovery.addTitle')}
              </button>
            )}
            {/* Owner, admins and moderators review requests and blocks. */}
            {viewerCanReview && (
              <>
                <Link
                  to={`/groups/${encodeURIComponent(group.id)}/pending`}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
                >
                  <Inbox size={12} /> {t('group.pending')}
                </Link>
                <Link
                  to={`/groups/${encodeURIComponent(group.id)}/blocked`}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
                >
                  <Ban size={12} /> {t('group.mod.blocked')}
                </Link>
              </>
            )}
            {isOwner && (
              <>
                <Link
                  to={`/groups/${encodeURIComponent(group.id)}/edit`}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
                >
                  <Pencil size={12} /> {t('common.edit')}
                </Link>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  aria-busy={deleting}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-error/40 font-ui text-xs uppercase tracking-widest text-error/60 hover:border-error hover:text-error disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Trash2 size={12} />
                  {deleting
                    ? t('common.deleting')
                    : t('common.delete')
                  }
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label={group.name} className="flex items-center gap-0 border-b border-base-300 overflow-x-auto -mt-2">
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            id={`group-tab-${key}`}
            aria-selected={tab === key}
            aria-controls="group-tabpanel"
            onClick={() => setTab(key)}
            className={`px-4 py-3 font-ui text-xs uppercase tracking-widest whitespace-nowrap transition-colors border-b-2 -mb-px ${
              tab === key
                ? 'border-primary text-base-content font-bold'
                : 'border-transparent text-base-content/50 hover:text-base-content'
            }`}
          >
            {key === 'members'
              ? `${t('group.tab.members')} ${group.memberCount ?? members.length}`
              : t(`group.tab.${key}`)}
          </button>
        ))}
      </div>

      <div id="group-tabpanel" role="tabpanel" aria-labelledby={`group-tab-${tab}`} className="flex flex-col gap-4">
        {tab === 'posts' && (
          <>
            {(isMember || isOwner) && isLoggedIn && (
              <button
                onClick={() => { setComposerType('Note'); setComposerOpen(true) }}
                className="flex items-center gap-3 p-3 border border-base-300 text-start hover:border-primary transition-colors"
              >
                <UserAvatar user={authUser} size="sm" />
                <span className="font-reading text-base text-base-content/50">{t('group.writeSomething')}</span>
              </button>
            )}
            <div className="flex items-center justify-end border-b border-base-300 pb-3">
              <TypeFilter />
            </div>
            {!postsLoading && pinned.length > 0 && (
              <section aria-label={t('group.pinnedLabel')} className="flex flex-col border-b-2 border-base-300 mb-2">
                {pinned.map((p) => (
                  <div key={p.id} className="flex flex-col">
                    <span className="flex items-center gap-1.5 font-ui text-[11px] uppercase tracking-[0.16em] text-primary pt-3">
                      <Pin size={11} /> {t('group.pinnedLabel')}
                    </span>
                    <PostCard post={p} onDeleted={() => setRefreshKey((k) => k + 1)} />
                  </div>
                ))}
              </section>
            )}
            {(posts.length > 0 || postsLoading || postsError || pinned.length === 0) && (
              <PostList onDeleted={removeItem}
                posts={posts}
                loading={postsLoading}
                error={postsError}
                hasMore={hasMore}
                loadingMore={loadingMore}
                onLoadMore={loadMore}
                emptyMessage={(isMember || isOwner) ? t('group.noPostsMember') : t('group.noPosts')}
              />
            )}
          </>
        )}

        {tab === 'about' && <GroupAbout group={group} />}

        {tab === 'members' && (
          members.length > 0
            ? <GroupMemberList members={members} groupId={group.id} viewerId={authUser?.id} onChanged={reloadMembers} />
            : <EmptyState message={t('group.noMembers')} />
        )}

        {tab === 'media' && <GroupMediaTab client={client} groupId={id} refreshKey={refreshKey} />}

        {tab === 'events' && <GroupEventsTab client={client} groupId={id} refreshKey={refreshKey} />}
      </div>

      {/* Compose — members/owner only, via the floating hexagon FAB. */}
      {(isMember || isOwner) && isLoggedIn && (
        <>
          <PostComposer
            hideTrigger
            open={composerOpen}
            onOpenChange={setComposerOpen}
            onPostCreated={() => setRefreshKey((k) => k + 1)}
            initialValues={{ to: id, type: composerType }}
            prompt={t('composer.promptGroup', { name: group?.name ?? '…' })}
          />
          <ComposeFab onSelectType={(type) => { setComposerType(type); setComposerOpen(true) }} />
        </>
      )}

      {/* Share this group as a Link post to your network */}
      {sharing && (
        <PostComposer
          defaultOpen
          initialValues={{
            type: 'Link',
            href: shareUrl,
            title: group.name,
            content: group.summary
              ? group.summary.split('\n').map((l) => `> ${l}`).join('\n')
              : '',
            featuredImage: group.icon ?? null,
            to: 'public',
          }}
          onClose={() => setSharing(false)}
          onPostCreated={() => setSharing(false)}
          prompt={t('composer.shareGroupPrompt')}
        />
      )}

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetId={group.id}
        noun="group"
      />

      {(authUser?.isServerAdmin || authUser?.isServerMod) && (
        <AddToDiscoveryModal
          item={group}
          refType="Group"
          open={discoveryOpen}
          onClose={() => setDiscoveryOpen(false)}
        />
      )}

    </div>
    </GroupPageContext.Provider>
  )
}

// /groups/:id/posts used to be a separate page; it's the Posts tab now.
export function GroupPostsRedirect() {
  const { id } = useParams()
  return <Navigate to={`/groups/${encodeURIComponent(id)}`} replace />
}
