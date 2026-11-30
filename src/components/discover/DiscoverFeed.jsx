// DiscoverFeed -- the Discover view of the home feed (GET /discover/feed).
//
// Posts render with the normal PostCard. Groups, circles and people get
// post-style cards of their own -- same spacing, byline row and type label in
// the top corner as PostCard -- so the feed reads as one stream. Each has its
// action inline: Join / Request (groups), Add to Circle (people), Heart +
// Copy (circles). The name/avatar link to the group page, the profile or the
// circle page (never a group's feed). "media" items are a horizontal row of
// square photo/video tiles. Any item may carry `pick: { by, note }`, shown as
// "Picked by <server>". Signed out, the actions become a sign-in link.
// Mirror of the mobile components/discover/DiscoverFeedItem.jsx.

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { Sparkles } from 'lucide-react'
import { discoverItemKey, discoverMediaTile, mergeDiscoverItems } from '@kowloon/client'
import PostCard from '../posts/PostCard'
import UserAvatar from '../ui/UserAvatar'
import CircleAvatar from '../ui/CircleAvatar'
import GroupAvatar from '../ui/GroupAvatar'
import Spinner from '../ui/Spinner'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadMoreButton from '../ui/LoadMoreButton'
import AddToCircleButton from '../circles/AddToCircleButton'
import CopyCircleMenu from '../circles/CopyCircleMenu'
import CircleHeartButton from '../circles/CircleHeartButton'
import DiscoverMediaTile from './DiscoverMediaTile'
import { useClient } from '../../hooks/useClient'
import { toast } from '../../app/toast'
import { canJoinGroup, joinNeedsApproval } from '../../lib/groups'
import sizedUrl from '../../lib/sizedUrl'

const enc = encodeURIComponent

// ── Shared chrome ────────────────────────────────────────────────────────────

function PickLabel({ pick }) {
  const { t } = useTranslation()
  if (!pick) return null
  return (
    <div className="flex flex-col gap-1 -mb-1">
      <span className="flex items-center gap-1.5 font-ui text-[10px] uppercase tracking-[0.16em] text-base-content/60">
        <Sparkles size={12} strokeWidth={1.9} aria-hidden="true" />
        {t('discoverFeed.pickedBy', { server: pick.by || '' })}
      </span>
      {pick.note && (
        <p dir="auto" className="font-reading italic text-sm text-base-content/75 leading-snug">{pick.note}</p>
      )}
    </div>
  )
}

// Byline row, matching PostMeta: avatar + name + second line on the start
// side, the kind label + a count on the end side (where posts show type + time).
function CardHeader({ to, avatar, name, sub, kindLabel, count, a11yLabel }) {
  return (
    <div className="flex items-center gap-3">
      <Link to={to} aria-label={a11yLabel} className="shrink-0">{avatar}</Link>
      <div className="flex flex-col min-w-0 flex-1 leading-[1.05]">
        <Link dir="auto" to={to} className="font-ui text-base font-medium text-base-content truncate !leading-[1.05] hover:text-primary transition-colors">
          {name}
        </Link>
        {sub && (
          <span dir="auto" className="font-ui text-xs text-base-content/55 dark:text-base-content/70 !leading-[1.05] truncate mt-1">
            {sub}
          </span>
        )}
      </div>
      <div className="flex flex-col items-end shrink-0 ms-2">
        <span className="font-ui text-[10px] uppercase tracking-[0.16em] leading-none text-secondary">{kindLabel}</span>
        {count && (
          <span className="font-ui text-xs text-base-content/55 dark:text-base-content/70 leading-none mt-1">{count}</span>
        )}
      </div>
    </div>
  )
}

function Banner({ src, to }) {
  if (!src) return null
  return (
    <Link to={to} tabIndex={-1} aria-hidden="true" className="block">
      <img src={sizedUrl(src, 800)} alt="" loading="lazy" className="w-full aspect-[5/2] object-cover bg-base-200" />
    </Link>
  )
}

function Summary({ text }) {
  if (!text) return null
  return <p dir="auto" className="font-reading text-base text-base-content/80 leading-snug line-clamp-4">{text}</p>
}

const primaryBtn = 'px-4 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:bg-primary/90 transition-colors disabled:opacity-60'
const outlineBtn = 'px-4 py-2 border border-base-300 text-base-content font-ui text-xs uppercase tracking-widest hover:border-base-content transition-colors disabled:opacity-60 disabled:hover:border-base-300'

function SignInLink({ label }) {
  return <Link to="/login" className={outlineBtn}>{label}</Link>
}

function groupVisibility(t, to, domain) {
  if (to === '@public') return t('group.vis.public')
  if (domain && to === `@${domain}`) return t('group.vis.server')
  if (typeof to === 'string' && to.startsWith('circle:')) return t('group.vis.privateCircle')
  return t('group.vis.private')
}

// ── Group ────────────────────────────────────────────────────────────────────

function GroupItem({ group }) {
  const { t } = useTranslation()
  const client = useClient()
  const user = useSelector((s) => s.auth.user)
  const server = useSelector((s) => s.server)
  // idle -> busy -> joined | pending
  const [state, setState] = useState('idle')
  const needsApproval = joinNeedsApproval(group.rsvpPolicy)
  const canJoin = canJoinGroup(group.rsvpPolicy)
  const to = `/groups/${enc(group.id)}`
  const domain = server?.domain || user?.id?.split('@').pop()

  const join = async () => {
    if (!client || state !== 'idle') return
    setState('busy')
    try {
      const res = await client.activities.joinGroup({ groupId: group.id })
      const status = res?.result?.status || res?.status
      const pending = status ? status === 'pending' : needsApproval
      setState(pending ? 'pending' : 'joined')
      toast.success(pending
        ? t('discoverFeed.requestSent', { name: group.name })
        : t('discoverFeed.joined', { name: group.name }))
    } catch (e) {
      setState('idle')
      toast.error(needsApproval ? t('group.requestFailedTitle') : t('group.joinFailedTitle'), { detail: e?.message })
    }
  }

  const sub = [groupVisibility(t, group.to, domain), t(`group.rsvp.${group.rsvpPolicy || 'open'}`, { defaultValue: '' })]
    .filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-3">
      <CardHeader
        to={to}
        avatar={<GroupAvatar group={group} size="md" />}
        name={group.name}
        sub={sub}
        kindLabel={t('discoverFeed.kind.group')}
        count={typeof group.memberCount === 'number' ? t('common.members', { count: group.memberCount }) : null}
        a11yLabel={t('discoverFeed.a11y.openGroup', { name: group.name })}
      />
      <Banner src={group.image} to={to} />
      <Summary text={group.summary} />
      <div className="flex items-center gap-2 pt-1">
        {!user ? (
          canJoin && <SignInLink label={t('discoverFeed.signInToJoin')} />
        ) : state === 'joined' ? (
          <Link to={to} className={outlineBtn}>{t('discoverFeed.openGroup')}</Link>
        ) : state === 'pending' ? (
          <button type="button" disabled className={outlineBtn}>{t('discoverFeed.requested')}</button>
        ) : canJoin ? (
          <button
            type="button"
            onClick={join}
            disabled={state === 'busy'}
            aria-busy={state === 'busy'}
            aria-label={needsApproval
              ? t('discoverFeed.a11y.requestGroup', { name: group.name })
              : t('discoverFeed.a11y.joinGroup', { name: group.name })}
            className={primaryBtn}
          >
            {state === 'busy' ? '…' : needsApproval ? t('group.request') : t('group.join')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

// ── Person ───────────────────────────────────────────────────────────────────

function PersonItem({ person }) {
  const { t } = useTranslation()
  const user = useSelector((s) => s.auth.user)
  const name = person.name || person.username || person.id
  const to = `/users/${enc(person.id)}`
  return (
    <div className="flex flex-col gap-3">
      <CardHeader
        to={to}
        avatar={<UserAvatar user={{ id: person.id, name, username: person.username, icon: person.icon }} size="md" />}
        name={name}
        sub={person.id}
        kindLabel={t('discoverFeed.kind.person')}
        count={typeof person.postCount === 'number' ? t('discoverFeed.postCount', { count: person.postCount }) : null}
        a11yLabel={t('discoverFeed.a11y.openProfile', { name })}
      />
      <Banner src={person.featuredImage} to={to} />
      {person.subtitle && <p dir="auto" className="font-ui text-sm font-bold text-base-content">{person.subtitle}</p>}
      <Summary text={person.summary} />
      <div className="flex items-center gap-2 pt-1">
        {user
          ? <AddToCircleButton user={{ id: person.id, name, handle: person.id }} compact />
          : <SignInLink label={t('discoverFeed.signInToAdd')} />}
      </div>
    </div>
  )
}

// ── Circle ───────────────────────────────────────────────────────────────────

function CircleItem({ circle }) {
  const { t } = useTranslation()
  const client = useClient()
  const user = useSelector((s) => s.auth.user)
  const to = `/circles/${enc(circle.id)}`
  // The card has no member list; Copy needs one, so fetch the full circle
  // once (at most one circle card per page).
  const [full, setFull] = useState(null)
  useEffect(() => {
    if (!client || !user) return
    let cancelled = false
    Promise.resolve(client.feeds.getCircle({ circleId: circle.id }))
      .then((res) => { if (!cancelled) setFull(res?.item || res?.circle || res || null) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [client, user, circle.id])

  const ownerName = circle.actor?.name || circle.actorId
  return (
    <div className="flex flex-col gap-3">
      <CardHeader
        to={to}
        avatar={<CircleAvatar circle={circle} size="md" />}
        name={circle.name}
        sub={ownerName ? t('discoverFeed.byOwner', { name: ownerName }) : null}
        kindLabel={t('discoverFeed.kind.circle')}
        count={t('common.members', { count: circle.memberCount ?? 0 })}
        a11yLabel={t('discoverFeed.a11y.openCircle', { name: circle.name })}
      />
      <Summary text={circle.summary} />
      {user && (
        <div className="flex items-center gap-3 pt-1">
          <CircleHeartButton circle={circle} />
          <CopyCircleMenu circle={{ ...circle, ...(full || {}) }} />
        </div>
      )}
    </div>
  )
}

// ── Media row ────────────────────────────────────────────────────────────────

function MediaRow({ posts }) {
  const { t } = useTranslation()
  const tiles = (posts || []).map(discoverMediaTile).filter(Boolean)
  if (!tiles.length) return null
  return (
    <section aria-label={t('discoverFeed.a11y.mediaRow')} className="flex flex-col gap-3">
      <h2 className="font-ui text-[10px] uppercase tracking-[0.16em] text-base-content/55">{t('discoverFeed.mediaTitle')}</h2>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5 lg:mx-0 lg:px-0">
        {tiles.map((tile) => (
          <div key={tile.id} className="shrink-0">
            <DiscoverMediaTile item={tile} size={150} showAuthor />
          </div>
        ))}
      </div>
    </section>
  )
}

// ── One item ─────────────────────────────────────────────────────────────────

function DiscoverItem({ item }) {
  if (item.kind === 'post') {
    // PostCard spaces itself (py-5 mb-8); a pick label sits just above it.
    return (
      <div data-discover-kind="post">
        {item.pick && <PickLabel pick={item.pick} />}
        <PostCard post={item.post} />
      </div>
    )
  }
  let body = null
  if (item.kind === 'group') body = <GroupItem group={item.group} />
  else if (item.kind === 'person') body = <PersonItem person={item.person} />
  else if (item.kind === 'circle') body = <CircleItem circle={item.circle} />
  else if (item.kind === 'media') body = <MediaRow posts={item.posts} />
  if (!body) return null
  return (
    <article data-discover-kind={item.kind} className="flex flex-col gap-3 py-5 mb-8">
      {item.pick && <PickLabel pick={item.pick} />}
      {body}
    </article>
  )
}

// ── List ─────────────────────────────────────────────────────────────────────

export default function DiscoverFeed({ items = [], loading, error, hasMore, loadingMore, onLoadMore }) {
  const { t } = useTranslation()
  const sentinelRef = useRef(null)

  // Infinite scroll: load the next page as the end comes into view. The
  // Load more button stays as the keyboard / no-observer fallback.
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) onLoadMore?.()
    }, { rootMargin: '800px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, onLoadMore, items.length])

  if (loading) return <Spinner centered />
  if (error && !items.length) return <ErrorState message={t('discoverFeed.loadFailed')} />
  const list = mergeDiscoverItems([], items)
  if (!list.length) return <EmptyState message={t('discoverFeed.empty')} />

  return (
    <div role="feed" aria-busy={!!loadingMore} aria-label={t('discoverFeed.title')} className="flex flex-col">
      {list.map((item) => <DiscoverItem key={discoverItemKey(item)} item={item} />)}
      <div ref={sentinelRef} aria-hidden="true" />
      <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={onLoadMore} />
    </div>
  )
}
