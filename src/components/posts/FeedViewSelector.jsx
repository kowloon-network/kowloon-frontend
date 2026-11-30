// FeedViewSelector — pick what you're reading on the home feed.
//
// Mirrors the mobile FeedViewSelector. Choices:
//   'discover'     — Discover (a shuffled mix)                → getDiscoverFeed
//   'all'          — Community Posts (merged public + server)  → getServerPosts
//   'mine'         — My Posts (everything you've posted)       → getUserPosts
//   'circle:<id>…' — one of your circles                       → getCirclePosts
//   'group:<id>…'  — a joined group                            → getGroupPosts
//
// The trigger shows the current view's icon + label; tapping opens a dropdown.

import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Search, Compass, Pin } from 'lucide-react'
import { sortByPins, togglePin } from '@kowloon/client'
import CircleIcon from '../ui/CircleIcon'
import ServerFeedIcon from './ServerFeedIcon'
import sizedUrl from '../../lib/sizedUrl'
import { useClient } from '../../hooks/useClient'
import { fetchMyCircles } from '../../features/circles/myCirclesSlice'
import { patchUser } from '../../features/auth/authSlice'

const hexMask = {
  WebkitMaskImage: 'url(/hex-mask.svg)',
  maskImage: 'url(/hex-mask.svg)',
  maskSize: 'contain',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
}

// Discover's icon: a compass on the Klein-blue header square (as in the app).
function DiscoverIcon({ size = 22 }) {
  return (
    <span
      className="flex items-center justify-center shrink-0"
      style={{ width: size, height: size, background: 'var(--color-header, #002fa7)', color: 'var(--color-header-content, #fff)' }}
      aria-hidden="true"
    >
      <Compass size={Math.round(size * 0.68)} strokeWidth={1.9} />
    </span>
  )
}

function HexIcon({ url, type = 'circle', size = 20 }) {
  if (url) {
    return <img src={sizedUrl(url, 200)} alt="" className="object-cover shrink-0" style={{ width: size, height: size, ...hexMask }} />
  }
  return (
    <div className="bg-secondary flex items-center justify-center shrink-0" style={{ width: size, height: size, ...hexMask }}>
      <CircleIcon type={type} size="sm" className="text-secondary-content opacity-70" />
    </div>
  )
}

export default function FeedViewSelector({
  value = 'all',
  onChange,
  circles = [],
  groups = [],
  account,
  allowCreate = false,
  onCreateCircle,
  subject = null,
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const client = useClient()
  const user = useSelector((state) => state.auth.user)
  const server = useSelector((state) => state.server)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  // Locally-refreshed groups (useJoinedGroups doesn't expose a refetch), so a
  // just-joined group appears the moment the dropdown is reopened.
  const [freshGroups, setFreshGroups] = useState(null)
  const containerRef = useRef(null)

  useEffect(() => {
    function handleClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // Refetch circles (via redux) AND groups (locally) every time the dropdown
  // opens — mirrors mobile's openDropdown so new/just-joined ones show up.
  const refreshLists = () => {
    if (user?.id) dispatch(fetchMyCircles())
    const groupsCircleId = user?.groups || user?.circles?.groups
    if (client && groupsCircleId) {
      client.feeds
        .getCircle({ circleId: groupsCircleId })
        .then((res) => {
          const c = res?.item || res?.circle || res
          const members = Array.isArray(c?.members) ? c.members : []
          setFreshGroups(members.filter((m) => m?.id?.startsWith?.('group:')))
        })
        .catch(() => {})
    }
  }

  const toggleOpen = () => {
    setOpen((o) => {
      const next = !o
      if (next) refreshLists()
      return next
    })
  }

  const effectiveGroups = freshGroups ?? groups

  const isMine = value === 'mine'
  const isDiscover = value === 'discover'
  const isCircle = typeof value === 'string' && value.startsWith('circle:')
  const isGroup = typeof value === 'string' && value.startsWith('group:')
  const activeCircle = circles.find((c) => c.id === value)
  const activeGroup = effectiveGroups.find((g) => g.id === value)
  // A circle/group you don't own/haven't joined, resolved by the parent.
  const subjectForValue = subject && subject.id === value ? subject : null

  const currentLabel =
    (isDiscover && t('discoverFeed.title')) ||
    (isMine && t('feed.myPosts')) ||
    activeCircle?.name ||
    activeGroup?.name ||
    subjectForValue?.name ||
    t('feed.communityPosts')

  const currentIcon = isDiscover
    ? <DiscoverIcon size={22} />
    : isMine
    ? <HexIcon url={account?.profile?.icon ?? account?.icon} type="circle" size={22} />
    : activeCircle
      ? <HexIcon url={activeCircle.icon} type="circle" size={22} />
      : activeGroup
        ? <HexIcon url={activeGroup.icon} type="group" size={22} />
        : subjectForValue
          ? <HexIcon url={subjectForValue.icon} type={isGroup ? 'group' : 'circle'} size={22} />
          : <ServerFeedIcon iconUrl={server?.icon} size={22} />

  const pinnedCircles = account?.prefs?.pinnedCircles || []
  const pinnedGroups = account?.prefs?.pinnedGroups || []
  const q = query.trim().toLowerCase()
  const filteredCircles = sortByPins(
    q ? circles.filter((c) => c.name?.toLowerCase().includes(q)) : circles,
    pinnedCircles
  )
  const filteredGroups = sortByPins(
    q ? effectiveGroups.filter((g) => g.name?.toLowerCase().includes(q)) : effectiveGroups,
    pinnedGroups
  )

  // Pin/unpin a circle or group to the top of its section. Optimistic (patch the
  // auth user's prefs so it re-sorts instantly), then persist; revert on failure.
  function handleTogglePin(kind, id) {
    const key = kind === 'circle' ? 'pinnedCircles' : 'pinnedGroups'
    const current = account?.prefs?.[key] || []
    const next = togglePin(current, id)
    dispatch(patchUser({ prefs: { [key]: next } }))
    client?.activities?.setPins?.({ [kind === 'circle' ? 'circles' : 'groups']: next })
      .catch(() => dispatch(patchUser({ prefs: { [key]: current } })))
  }
  // Show the search box whenever there's anything to search (was > 5, which hid
  // it for anyone with a handful of circles/groups).
  const showSearch = circles.length + effectiveGroups.length > 0

  const select = (v) => {
    onChange?.(v)
    setOpen(false)
    setQuery('')
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-2 min-w-0 max-w-full transition-colors text-base-content hover:text-primary"
      >
        {currentIcon}
        <span className="font-ui text-xs font-bold tracking-tight truncate min-w-0">{currentLabel}</span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute start-0 top-full mt-1 z-30 w-64 bg-base-100 border-2 border-base-300 shadow-lg flex flex-col max-h-[70vh]">
          {showSearch && (
            <div className="flex items-center gap-2 px-3 py-2 border-b border-base-200 shrink-0">
              <Search size={12} className="text-base-content/40 shrink-0" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('feed.searchCirclesGroups')}
                aria-label={t('feed.searchCirclesGroups')}
                className="flex-1 bg-transparent font-ui text-xs text-base-content placeholder:text-base-content/30 outline-none"
              />
            </div>
          )}

          <div className="overflow-y-auto">
            {/* Discover, Community + My Posts — fixed */}
            <Row
              icon={<DiscoverIcon size={22} />}
              label={t('discoverFeed.title')}
              summary={t('discoverFeed.summary')}
              selected={isDiscover}
              onClick={() => select('discover')}
            />
            <Row
              icon={<ServerFeedIcon iconUrl={server?.icon} size={22} />}
              label={t('feed.communityPosts')}
              summary={t('feed.communityPostsSummary')}
              selected={!isMine && !isCircle && !isGroup && !isDiscover}
              onClick={() => select('all')}
            />
            <Row
              icon={<HexIcon url={account?.profile?.icon ?? account?.icon} size={22} />}
              label={t('feed.myPosts')}
              summary={t('feed.myPostsSummary')}
              selected={isMine}
              onClick={() => select('mine')}
            />

            {/* Circles */}
            {filteredCircles.length > 0 && (
              <div className="border-t border-base-200 px-4 pt-2 pb-1 font-ui text-[10px] uppercase tracking-widest text-base-content/40">
                {t('feed.yourCircles')}
              </div>
            )}
            {filteredCircles.map((c) => (
              <Row
                key={c.id}
                icon={<HexIcon url={c.icon} type="circle" size={22} />}
                label={c.name}
                summary={c.summary}
                selected={value === c.id}
                onClick={() => select(c.id)}
                pinned={pinnedCircles.includes(c.id)}
                onTogglePin={() => handleTogglePin('circle', c.id)}
              />
            ))}

            {/* Groups */}
            {filteredGroups.length > 0 && (
              <div className="border-t border-base-200 px-4 pt-2 pb-1 font-ui text-[10px] uppercase tracking-widest text-base-content/40">
                {t('feed.yourGroups')}
              </div>
            )}
            {filteredGroups.map((g) => (
              <Row
                key={g.id}
                icon={<HexIcon url={g.icon} type="group" size={22} />}
                label={g.name}
                selected={value === g.id}
                onClick={() => select(g.id)}
                pinned={pinnedGroups.includes(g.id)}
                onTogglePin={() => handleTogglePin('group', g.id)}
              />
            ))}

            {q && filteredCircles.length === 0 && filteredGroups.length === 0 && (
              <p className="font-ui text-xs text-base-content/40 px-4 py-3">
                {t('feed.noMatches')}
              </p>
            )}
          </div>

          {/* Footer — create circle */}
          <div className="border-t border-base-200 shrink-0">
            {allowCreate && (
              <button
                type="button"
                onClick={() => { setOpen(false); onCreateCircle ? onCreateCircle() : navigate('/circles/new') }}
                className="w-full text-start px-4 py-2.5 font-ui text-xs uppercase tracking-widest text-primary hover:bg-base-200 transition-colors"
              >
                {t('circle.new', { defaultValue: 'New circle…' })}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ icon, label, summary, selected, onClick, pinned, onTogglePin }) {
  const { t } = useTranslation()
  return (
    <div className={`w-full flex items-center transition-colors ${selected ? 'bg-secondary' : 'hover:bg-base-200'}`}>
      <button
        type="button"
        onClick={onClick}
        aria-current={selected ? 'true' : undefined}
        className="flex items-center gap-3 min-w-0 flex-1 px-4 py-2.5 text-start"
      >
        {icon}
        <span className="flex flex-col min-w-0 flex-1">
          <span className={`font-ui text-xs uppercase tracking-widest truncate ${selected ? 'text-secondary-content' : 'text-base-content'}`}>
            {label}
          </span>
          {summary && (
            <span className={`font-reading text-xs truncate ${selected ? 'text-secondary-content/70' : 'text-base-content/40'}`}>
              {summary}
            </span>
          )}
        </span>
      </button>
      {onTogglePin && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onTogglePin() }}
          aria-label={pinned ? t('feed.unpin') : t('feed.pinToTop')}
          title={pinned ? t('feed.unpin') : t('feed.pinToTop')}
          className={`shrink-0 p-2 me-1 transition-colors ${
            pinned
              ? (selected ? 'text-secondary-content' : 'text-primary')
              : (selected ? 'text-secondary-content/40 hover:text-secondary-content' : 'text-base-content/25 hover:text-base-content/60')
          }`}
        >
          <Pin size={13} className={pinned ? 'fill-current' : ''} />
        </button>
      )}
    </div>
  )
}
