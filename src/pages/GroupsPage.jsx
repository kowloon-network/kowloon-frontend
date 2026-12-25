// GroupsPage -- Posts (every joined group's posts, newest first), My Groups,
// and Browse (groups on this server visible to the viewer).

import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { MapPin, Users, Plus } from 'lucide-react'
import { useClient } from '../hooks/useClient'
import CircleIcon from '../components/ui/CircleIcon'
import Spinner from '../components/ui/Spinner'
import ErrorState from '../components/ui/ErrorState'
import EmptyState from '../components/ui/EmptyState'
import PostList from '../components/posts/PostList'
import { useFeed } from '../hooks/useFeed'
import sizedUrl from '../lib/sizedUrl'

const hexMask = {
  WebkitMaskImage: 'url(/hex-mask.svg)',
  maskImage: 'url(/hex-mask.svg)',
  maskSize: 'contain',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
}

// Short policy labels: group.policyShort.<value> in the phrasebook.
const POLICY_VALUES = ['open', 'serverOpen', 'serverApproval', 'approvalOnly', 'inviteOnly']

const MOCK_GROUPS = [
  {
    id: 'group:jazz@kwln.org',
    name: 'London Jazz Society',
    icon: 'https://picsum.photos/seed/jazzgroup/200/200',
    summary: 'A community for jazz lovers in London and beyond. Live music listings, recordings, discussion, and the occasional argument about whether fusion counts.',
    memberCount: 214,
    location: { name: 'London, UK' },
    rsvpPolicy: 'open',
    actor: { displayName: 'Record Head' },
    actorId: '@recordhead@kwln.org',
  },
  {
    id: 'group:design@kwln.org',
    name: 'Midcentury Design Guild',
    icon: 'https://picsum.photos/seed/designguild/200/200',
    summary: 'Eames, Noguchi, Saarinen, and everything in between. Post your finds, ask questions, share projects.',
    memberCount: 89,
    location: null,
    rsvpPolicy: 'open',
    actor: { displayName: 'Ray Eames' },
    actorId: '@rayeames@kwln.org',
  },
  {
    id: 'group:film@kwln.org',
    name: 'Film Noir Society',
    icon: 'https://picsum.photos/seed/filmnoir/200/200',
    summary: 'Hard-boiled cinema, femmes fatales, and perpetual rain. Monthly screenings and discussion.',
    memberCount: 57,
    location: { name: 'London, UK' },
    rsvpPolicy: 'serverOpen',
    actor: { displayName: 'Billy Wilder' },
    actorId: '@billywilder@kwln.org',
  },
  {
    id: 'group:print@kwln.org',
    name: 'Letterpress & Print Collective',
    icon: 'https://picsum.photos/seed/printcollective/200/200',
    summary: 'Type nerds, ink lovers, and anyone who thinks movable type was a good idea. Open studio every third Saturday.',
    memberCount: 34,
    location: { name: 'Hackney, London' },
    rsvpPolicy: 'serverApproval',
    actor: { displayName: 'Ben Franklin' },
    actorId: '@benfranklin@kwln.org',
  },
  {
    id: 'group:corner@kwln.org',
    name: 'Corner Diner',
    icon: 'https://picsum.photos/seed/cornerdiner/200/200',
    summary: 'Recipes, dives, and the pursuit of the perfect pie. No fusion. No foam. No exceptions.',
    memberCount: 201,
    location: null,
    rsvpPolicy: 'open',
    actor: { displayName: 'Julia Child' },
    actorId: '@juliachild@kwln.org',
  },
  {
    id: 'group:synth@kwln.org',
    name: 'Analogue Synthesis Lab',
    icon: 'https://picsum.photos/seed/synthlab/200/200',
    summary: 'Modular, vintage, and DIY synthesis. Patch sharing, gear talk, and long discussions about filter topology.',
    memberCount: 128,
    location: null,
    rsvpPolicy: 'open',
    actor: { displayName: 'Wendy Carlos' },
    actorId: '@wendycarlos@kwln.org',
  },
]

// ── Sub-components ────────────────────────────────────────────────────────────

function GroupAvatar({ group }) {
  if (group.icon) {
    return (
      <img loading="lazy" src={sizedUrl(group.icon, 200)} alt="" className="w-14 h-14 object-cover shrink-0" style={hexMask} />
    )
  }
  return (
    <div className="w-14 h-14 bg-secondary flex items-center justify-center shrink-0" style={hexMask}>
      <CircleIcon type="group" size="lg" className="opacity-70 text-secondary-content" />
    </div>
  )
}

function GroupBrowseCard({ group, isLoggedIn }) {
  const { t } = useTranslation()
  const policy = POLICY_VALUES.includes(group.rsvpPolicy)
    ? t(`group.policyShort.${group.rsvpPolicy}`)
    : group.rsvpPolicy

  return (
    <div className="flex items-start gap-4 py-5 border-b border-base-300 group">
      <Link
        to={`/groups/${encodeURIComponent(group.id)}`}
        className="shrink-0 mt-1"
        aria-hidden="true"
        tabIndex={-1}
      >
        <GroupAvatar group={group} />
      </Link>

      <div className="flex flex-col gap-1.5 min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <Link
              to={`/groups/${encodeURIComponent(group.id)}`}
              className="font-display text-2xl tracking-wide leading-none hover:text-primary transition-colors"
            >
              {group.name}
            </Link>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-ui text-xs uppercase tracking-widest text-base-content/60">
              {group.actor?.displayName && (
                <>
                  <Link
                    to={`/users/${encodeURIComponent(group.actorId)}`}
                    className="font-bold hover:text-primary transition-colors"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {group.actor.displayName}
                  </Link>
                  <span>·</span>
                </>
              )}
              <span className="flex items-center gap-1">
                <Users size={10} />
                {t('common.members', { count: group.memberCount ?? 0 })}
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
              <span>{policy}</span>
            </div>
          </div>

          {isLoggedIn && (
            <Link
              to={`/groups/${encodeURIComponent(group.id)}`}
              className="shrink-0 px-3 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors opacity-0 group-hover:opacity-100"
            >
              {t('group.view')}
            </Link>
          )}
        </div>

        {group.summary && (
          <p className="font-reading text-base text-base-content/75 leading-relaxed line-clamp-2">
            {group.summary}
          </p>
        )}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function GroupsPage() {
  const { t } = useTranslation()
  const client = useClient()
  const user = useSelector((state) => state.auth.user)

  // "Posts" = all your groups' posts; "My Groups" = groups the viewer
  // belongs to; "Browse" = server discovery.
  const [tab, setTab] = useState(user ? 'feed' : 'browse')

  const [sort, setSort] = useState('date')
  const [groups, setGroups] = useState([])
  const [page, setPage] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // My groups (memberships)
  const [mine, setMine] = useState([])
  const [mineLoading, setMineLoading] = useState(false)
  const [mineError, setMineError] = useState(null)

  const loadMine = useCallback(async () => {
    if (!client || !user?.id) { setMine([]); return }
    setMineLoading(true)
    setMineError(null)
    try {
      const res = await client.feeds.getUserGroups({ userId: user.id })
      setMine(res?.orderedItems ?? res?.items ?? [])
    } catch (err) {
      setMineError(err.message || t('groups.loadMineFailed'))
    } finally {
      setMineLoading(false)
    }
  }, [client, user?.id, t])

  const load = useCallback(async (sortOrder, pageNum) => {
    if (!client) {
      const sorted = [...MOCK_GROUPS].sort((a, b) =>
        sortOrder === 'popular' ? b.memberCount - a.memberCount : b.id.localeCompare(a.id)
      )
      setGroups(sorted)
      setTotalItems(sorted.length)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await client.feeds.getGroups({ sort: sortOrder, page: pageNum })
      setGroups(res.orderedItems ?? [])
      setTotalItems(res.totalItems ?? 0)
      setItemsPerPage(res.itemsPerPage ?? 20)
    } catch (err) {
      setError(err.message || t('groups.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [client, t])

  useEffect(() => { if (tab === 'browse') load(sort, page) }, [tab, sort, page, load])
  useEffect(() => { if (tab === 'mine') loadMine() }, [tab, loadMine])

  const handleSort = (newSort) => {
    if (newSort === sort) return
    setSort(newSort)
    setPage(1)
  }

  const totalPages = Math.ceil(totalItems / itemsPerPage)

  const fetchGroupsFeed = useCallback(async (cursor) => {
    const pageNum = cursor ?? 1
    const res = await client.feeds.getMyGroupsFeed({ page: pageNum })
    const items = res?.orderedItems ?? []
    const { totalItems: total = 0, itemsPerPage: per = 20 } = res ?? {}
    const fetched = res?.page ?? pageNum
    const more = fetched * per < total
    return { items, nextCursor: more ? fetched + 1 : null, hasMore: more }
  }, [client])
  const feed = useFeed(client && user && tab === 'feed' ? fetchGroupsFeed : null)

  return (
    <div className="flex flex-col gap-6">

      {/* Header */}
      <div className="flex items-end justify-between border-b-2 border-base-300 pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl tracking-wide leading-none">
            {t('groups.browse')}
          </h1>
          {tab === 'browse' && totalItems > 0 && !loading && (
            <p className="font-ui text-sm uppercase tracking-widest text-base-content/50">
              {t('groups.totalCount', { count: totalItems })}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'browse' && (
          <div className="flex items-center gap-0 border border-base-300">
            <button
              onClick={() => handleSort('date')}
              aria-pressed={sort === 'date'}
              className={`px-4 py-2 font-ui text-xs uppercase tracking-widest transition-colors ${
                sort === 'date'
                  ? 'bg-secondary text-secondary-content'
                  : 'text-base-content/60 hover:text-base-content hover:bg-base-200'
              }`}
            >
              {t('sort.newest')}
            </button>
            <button
              onClick={() => handleSort('popular')}
              aria-pressed={sort === 'popular'}
              className={`px-4 py-2 font-ui text-xs uppercase tracking-widest transition-colors border-s border-base-300 ${
                sort === 'popular'
                  ? 'bg-secondary text-secondary-content'
                  : 'text-base-content/60 hover:text-base-content hover:bg-base-200'
              }`}
            >
              {t('sort.popular')}
            </button>
          </div>
          )}
        </div>
      </div>

      {user && (
        <Link
          to="/groups/new"
          className="flex items-center justify-center gap-2 py-3.5 bg-primary text-primary-content font-ui text-sm uppercase tracking-widest hover:bg-primary/80 transition-colors"
        >
          <Plus size={16} strokeWidth={2.25} />
          {t('group.new')}
        </Link>
      )}

      {/* My / Browse tabs — logged-in users only */}
      {user && (
        <div role="tablist" className="flex items-center gap-0 border-b border-base-300 -mt-2">
          <button
            role="tab"
            aria-selected={tab === 'feed'}
            onClick={() => setTab('feed')}
            className={`px-5 py-3 font-ui text-xs uppercase tracking-widest transition-colors border-b-2 -mb-px ${
              tab === 'feed'
                ? 'border-primary text-base-content font-bold'
                : 'border-transparent text-base-content/50 hover:text-base-content'
            }`}
          >
            {t('groups.feedTab')}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'mine'}
            onClick={() => setTab('mine')}
            className={`px-5 py-3 font-ui text-xs uppercase tracking-widest transition-colors border-b-2 -mb-px ${
              tab === 'mine'
                ? 'border-primary text-base-content font-bold'
                : 'border-transparent text-base-content/50 hover:text-base-content'
            }`}
          >
            {t('groups.mine')}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'browse'}
            onClick={() => setTab('browse')}
            className={`px-5 py-3 font-ui text-xs uppercase tracking-widest transition-colors border-b-2 -mb-px ${
              tab === 'browse'
                ? 'border-primary text-base-content font-bold'
                : 'border-transparent text-base-content/50 hover:text-base-content'
            }`}
          >
            {t('groups.browseTab')}
          </button>
        </div>
      )}

      {/* Posts from all your groups */}
      {tab === 'feed' && (
        <PostList
          posts={feed.items}
          loading={feed.loading}
          error={feed.error ? t('groups.feedLoadFailed') : null}
          hasMore={feed.hasMore}
          loadingMore={feed.loadingMore}
          onLoadMore={feed.loadMore}
          onDeleted={feed.removeItem}
          ignoreTypeFilter
          emptyMessage={t('groups.feedEmpty')}
        />
      )}

      {/* My Groups */}
      {tab === 'mine' && (
        <>
          {mineLoading && <Spinner centered />}
          {!mineLoading && mineError && <ErrorState message={mineError} onRetry={loadMine} />}
          {!mineLoading && !mineError && mine.length === 0 && (
            <EmptyState message={t('groups.mineEmpty')} />
          )}
          {!mineLoading && !mineError && mine.length > 0 && (
            <div className="flex flex-col">
              {mine.map((group) => (
                <GroupBrowseCard key={group.id} group={group} isLoggedIn={!!user} />
              ))}
            </div>
          )}
        </>
      )}

      {/* Browse */}
      {tab === 'browse' && (<>
      {loading && <Spinner centered />}
      {!loading && error && <ErrorState message={error} onRetry={() => load(sort, page)} />}
      {!loading && !error && groups.length === 0 && (
        <EmptyState message={t('groups.empty')} />
      )}
      {!loading && !error && groups.length > 0 && (
        <div className="flex flex-col">
          {groups.map((group) => (
            <GroupBrowseCard key={group.id} group={group} isLoggedIn={!!user} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-base-300">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-4 py-2 font-ui text-xs uppercase tracking-widest border border-base-300 text-base-content/60 hover:text-base-content hover:border-base-content transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {t('pagination.prev')}
          </button>
          <span className="font-ui text-xs uppercase tracking-widest text-base-content/50">
            {t('pagination.pageOf', { page, total: totalPages })}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="px-4 py-2 font-ui text-xs uppercase tracking-widest border border-base-300 text-base-content/60 hover:text-base-content hover:border-base-content transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {t('pagination.next')}
          </button>
        </div>
      )}
      </>)}

    </div>
  )
}
