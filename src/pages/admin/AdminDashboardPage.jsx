// AdminDashboardPage -- the admin panel's front page, built phone-first
// (most admins run their server from a phone). Order, top to bottom:
//   1. Your community: the four numbers an admin actually watches
//   2. Moderation: open reports, each opening its report page
//   3. Create new: quick actions
//   4. Sections: every admin area with a one-line description (phone/tablet
//      only -- the desktop sidebar already lists them)
//   5. Server health, collapsed: for whoever looks after the machine
//   6. A one-line pointer to the admin guide
// The app's admin home (mobile/app/admin/index.js) follows the same order.

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen, Bookmark, Mail, Compass, ExternalLink, ChevronRight, AlertTriangle, ArrowRight,
  Flag, Users, FileText, Circle, Users2, Palette, Settings, ScrollText,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'
import { ReportsTable } from '../../components/admin/reports'
import { useStaffRole, MOD_SECTIONS } from '../../lib/staff'

const REPORTS_SHOWN = 5

// label / desc are phrasebook keys (admin.quick.*, admin.nav.*, admin.sections.*).
const QUICK_ACTIONS = [
  { to: '/admin/invites/new',   label: 'admin.quick.invite',   icon: Mail },
  { to: '/admin/pages/new',     label: 'admin.quick.page',     icon: BookOpen },
  { to: '/admin/bookmarks/new', label: 'admin.quick.bookmark', icon: Bookmark },
  { to: '/admin/circles/new',   label: 'admin.quick.circle',   icon: Circle },
]

const SECTIONS = [
  { label: 'admin.nav.manage', items: [
    { to: '/admin/moderation', label: 'admin.nav.moderation', desc: 'admin.sections.moderation', icon: Flag },
    { to: '/admin/users',      label: 'admin.nav.users',      desc: 'admin.sections.users', icon: Users },
    { to: '/admin/posts',      label: 'admin.nav.posts',      desc: 'admin.sections.posts', icon: FileText },
    { to: '/admin/circles',    label: 'admin.nav.circles',    desc: 'admin.sections.circles', icon: Circle },
    { to: '/admin/groups',     label: 'admin.nav.groups',     desc: 'admin.sections.groups', icon: Users2 },
  ] },
  { label: 'admin.nav.community', items: [
    { to: '/admin/discovery', label: 'admin.nav.discover',  desc: 'admin.sections.discover', icon: Compass },
    { to: '/admin/pages',     label: 'admin.nav.pages',     desc: 'admin.sections.pages', icon: BookOpen },
    { to: '/admin/bookmarks', label: 'admin.nav.bookmarks', desc: 'admin.sections.bookmarks', icon: Bookmark },
  ] },
  { label: 'admin.nav.system', items: [
    { to: '/admin/invites',  label: 'admin.nav.invites',  desc: 'admin.sections.invites', icon: Mail },
    { to: '/admin/themes',   label: 'admin.nav.themes',   desc: 'admin.sections.themes', icon: Palette },
    { to: '/admin/settings', label: 'admin.nav.settings', desc: 'admin.sections.settingsWeb', icon: Settings },
    { to: '/admin/logs',     label: 'admin.nav.logs',     desc: 'admin.sections.logs', icon: ScrollText },
  ] },
]

function SectionTitle({ children, aside, first = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 border-b-2 border-base-300 pb-2 mb-3 ${first ? '' : 'mt-10'}`}>
      <h2 className="font-display text-2xl tracking-wide">{children}</h2>
      {aside}
    </div>
  )
}

function fmtKb(n) {
  if (n == null) return '--'
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} GB`
  if (n >= 1024) return `${(n / 1024).toFixed(1)} MB`
  return `${n} KB`
}

function fmtUptime(s) {
  if (s == null) return '--'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}

function CommunityTile({ label, value, sub, to }) {
  const inner = (
    <>
      <p className="font-display text-3xl sm:text-4xl tracking-wide leading-none tabular-nums">{value ?? '--'}</p>
      <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/50 mt-2">{label}</p>
      {sub && <p className="font-ui text-xs text-base-content/50 mt-0.5">{sub}</p>}
    </>
  )
  const cls = 'bg-base-200 p-4 min-w-0'
  return to
    ? <Link to={to} className={`${cls} block hover:bg-base-300 transition-colors`}>{inner}</Link>
    : <div className={cls}>{inner}</div>
}

function HealthRow({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 border-b border-base-300 min-w-0">
      <dt className="font-ui text-xs uppercase tracking-widest text-base-content/50 shrink-0">{label}</dt>
      <dd className="font-ui text-sm tabular-nums text-right truncate">{value ?? '--'}</dd>
    </div>
  )
}

export default function AdminDashboardPage() {
  const { t } = useTranslation()
  const client = useClient()
  const role = useStaffRole()
  // Moderators only see what they can open (lib/staff.js).
  const allowed = (to) => role === 'admin' || MOD_SECTIONS.has(to.replace(/\/new$/, ''))
  const [stats, setStats] = useState(null)
  const [reports, setReports] = useState(null)
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    if (!client) return
    const isDenied = (err) => err?.status === 403 || err?.statusCode === 403
    Promise.all([
      client.admin.serverStats().then(setStats).catch((err) => { if (isDenied(err)) setDenied(true) }),
      client.admin.getFlagged({ status: 'open', limit: REPORTS_SHOWN })
        .then((res) => setReports({ items: res?.orderedItems ?? [], total: res?.totalItems ?? 0 }))
        .catch(() => setReports({ items: [], total: 0, failed: true })),
    ]).finally(() => setLoading(false))
  }, [client])

  if (loading) return <Spinner centered />

  if (denied) return (
    <div className="py-16 text-center">
      <p className="font-display text-3xl tracking-wide">{t('admin.accessDenied')}</p>
      <p className="font-ui text-sm uppercase tracking-widest text-base-content/50 mt-2">
        {t('admin.notServerAdmin')}
      </p>
    </div>
  )

  const c = stats?.counts ?? {}
  const a = stats?.activity ?? {}
  const m = stats?.media ?? {}
  const srv = stats?.server ?? {}
  const db = stats?.database ?? {}
  const disk = stats?.disk ?? null
  const diskTight = disk?.usedPct != null && disk.usedPct >= 85
  const openTotal = reports?.total ?? c.openFlags ?? 0

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-4xl sm:text-5xl tracking-wide mb-6">{t('admin.dash.title')}</h1>

      {diskTight && (
        <Link to="/admin/settings" className="flex items-start gap-3 border-2 border-warning bg-warning/10 px-4 py-3 mb-6">
          <AlertTriangle size={18} aria-hidden="true" className="text-warning shrink-0 mt-0.5" />
          <span className="font-ui text-sm">
            {t('admin.dash.diskFull', { pct: disk.usedPct })}
          </span>
        </Link>
      )}

      {/* 1. Your community */}
      <SectionTitle first>{t('admin.dash.community')}</SectionTitle>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <CommunityTile label={t('admin.dash.members')} value={c.users} sub={a.newUsersWeek != null ? t('admin.dash.newThisWeek', { count: a.newUsersWeek }) : null} to={allowed('/admin/users') ? '/admin/users' : undefined} />
        <CommunityTile label={t('admin.dash.postsToday')} value={a.postsToday} sub={c.posts != null ? t('admin.dash.inAll', { count: c.posts }) : null} to={allowed('/admin/posts') ? '/admin/posts' : undefined} />
        <CommunityTile label={t('admin.dash.groups')} value={c.groups} to={allowed('/admin/groups') ? '/admin/groups' : undefined} />
        <CommunityTile label={t('admin.dash.invites')} value={c.activeInvites} sub={a.invitesUsed != null ? t('admin.dash.invitesActiveUsed', { count: a.invitesUsed }) : t('admin.dash.invitesActive')} to={allowed('/admin/invites') ? '/admin/invites' : undefined} />
      </div>

      {/* 2. Moderation */}
      <SectionTitle
        aside={
          <Link
            to="/admin/moderation"
            aria-label={openTotal > REPORTS_SHOWN ? t('admin.dash.allOpenReports', { count: openTotal }) : t('admin.dash.openModeration')}
            title={t('admin.dash.moderation')}
            className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-primary hover:translate-x-0.5 transition-transform"
          >
            {openTotal > REPORTS_SHOWN && <span>{t('admin.dash.openCount', { count: openTotal })}</span>}
            <ArrowRight size={20} aria-hidden="true" />
          </Link>
        }
      >
        {t('admin.dash.moderation')}
      </SectionTitle>
      {reports?.failed
        ? <p className="font-ui text-sm text-error py-3">{t('admin.dash.couldntLoadReports')} <Link to="/admin/moderation" className="underline">{t('admin.dash.openModeration')}</Link></p>
        : <ReportsTable flags={reports?.items ?? []} empty={t('admin.dash.noOpenReports')} />}

      {/* 3. Quick actions */}
      <SectionTitle>{t('admin.dash.createNew')}</SectionTitle>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {QUICK_ACTIONS.filter((q) => allowed(q.to)).map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-2 py-3 border-2 border-base-300 hover:border-primary hover:text-primary transition-colors font-ui text-[11px] sm:text-xs uppercase tracking-widest text-base-content/70 text-center"
          >
            <Icon size={18} aria-hidden="true" />
            {t(label)}
          </Link>
        ))}
      </div>

      {/* 4. Sections -- the desktop sidebar already lists these */}
      <div className="lg:hidden">
        {SECTIONS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.to)) })).filter((g) => g.items.length).map((group) => (
          <div key={group.label}>
            <SectionTitle>{t(group.label)}</SectionTitle>
            <div className="border-t border-base-300">
              {group.items.map(({ to, label, desc, icon: Icon }) => (
                <Link key={to} to={to} className="group flex items-center gap-3 py-3 border-b border-base-300 hover:bg-base-200 transition-colors">
                  <Icon size={18} aria-hidden="true" className="text-base-content/50 group-hover:text-primary shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block font-ui text-sm font-medium">{t(label)}</span>
                    <span className="block font-ui text-xs text-base-content/50 truncate">{t(desc)}</span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="text-base-content/30 group-hover:text-primary" />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 5. Server health, collapsed */}
      <details className="group mt-10 border-2 border-base-300">
        <summary className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none select-none hover:bg-base-200">
          <span>
            <span className="block font-display text-xl tracking-wide">{t('admin.dash.serverHealth')}</span>
            <span className="block font-ui text-xs text-base-content/50">
              {t('admin.dash.healthSummary', {
                first: disk ? t('admin.dash.diskUsed', { pct: disk.usedPct }) : t('admin.dash.storage'),
                uptime: fmtUptime(srv.uptimeSeconds),
              })}
            </span>
          </span>
          <ChevronRight size={18} aria-hidden="true" className="text-base-content/40 transition-transform group-open:rotate-90" />
        </summary>
        <div className="px-4 pb-4 grid sm:grid-cols-2 gap-x-8">
          <dl>
            <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/40 mt-3 mb-1">{t('admin.dash.storage')}</p>
            {disk && <HealthRow label={t('admin.dash.disk')} value={t('admin.dash.diskValue', { used: fmtKb(disk.usedKb), total: fmtKb(disk.totalKb), pct: disk.usedPct })} />}
            <HealthRow label={t('admin.dash.media')} value={t('admin.dash.mediaValue', { files: m.totalFiles ?? '--', size: fmtKb(m.totalSizeKb) })} />
            <HealthRow label={t('admin.dash.photosVideos')} value={`${m.photos ?? '--'} / ${m.videos ?? '--'}`} />
            <HealthRow label={t('admin.dash.audioDocs')} value={`${m.audio ?? '--'} / ${m.documents ?? '--'}`} />
            <HealthRow label={t('admin.dash.database')} value={fmtKb(db.storageKb)} />
          </dl>
          <dl>
            <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/40 mt-3 mb-1">{t('admin.dash.machine')}</p>
            <HealthRow label={t('admin.dash.uptime')} value={fmtUptime(srv.uptimeSeconds)} />
            <HealthRow label={t('admin.dash.memoryFree')} value={srv.memoryMb ? t('admin.dash.memoryValue', { free: srv.memoryMb.free, total: srv.memoryMb.total }) : null} />
            <HealthRow label={t('admin.dash.serverProcess')} value={srv.memoryMb?.processHeap != null ? t('admin.dash.mbValue', { n: srv.memoryMb.processHeap }) : null} />
            <HealthRow label={t('admin.dash.node')} value={srv.nodeVersion} />
            <HealthRow label={t('admin.dash.platform')} value={srv.platform ? `${srv.platform}/${srv.arch}` : null} />
          </dl>
          <dl className="sm:col-span-2">
            <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/40 mt-3 mb-1">{t('admin.dash.totals')}</p>
            <div className="grid sm:grid-cols-2 gap-x-8">
              <HealthRow label={t('admin.dash.replies')} value={c.replies} />
              <HealthRow label={t('admin.dash.reactions')} value={c.reacts} />
              <HealthRow label={t('admin.dash.pages')} value={c.pages} />
              <HealthRow label={t('admin.dash.newMembers')} value={`${a.newUsersMonth ?? '--'} / ${a.newUsersYear ?? '--'}`} />
            </div>
          </dl>
        </div>
      </details>

      {/* 6. Guide */}
      <a
        href="https://kowloon.network/docs/admin/quick-start/"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 mt-8 mb-4 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:text-primary transition-colors"
      >
        <Compass size={14} aria-hidden="true" className="shrink-0" />
        {t('admin.dash.guide')}
        <ExternalLink size={12} aria-hidden="true" className="shrink-0" />
      </a>
    </div>
  )
}
