// AdminReportPage -- one moderation report: what was reported, by whom, why,
// and the four things an admin can do about it.

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Trash2, EyeOff, UserX, Flame, AlertTriangle } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'
import ContentWarningDialog from '../../components/ui/ContentWarningDialog'
import sizedUrl from '../../lib/sizedUrl'
import { StatusChip } from '../../components/admin/reports'
import { localDomains, isLocalPersonId } from '../../components/admin/blocklistUtils'
import { useStaffRole } from '../../lib/staff'
import { fmtDate, reasonLabel, targetPath, personName, typeLabel as typeLabelOf, typeLower as typeLowerOf } from '../../components/admin/reportUtils'

function Field({ label, children }) {
  return (
    <div className="py-3 border-b border-base-300">
      <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/50 mb-1">{label}</p>
      <div className="font-ui text-sm">{children}</div>
    </div>
  )
}

function PersonLink({ person, id }) {
  const pid = person?.id || id
  if (!pid) return <span className="text-base-content/40">--</span>
  return (
    <Link to={`/users/${encodeURIComponent(pid)}`} className="hover:text-primary transition-colors">
      <span dir="auto" className="font-medium">{personName(person, id)}</span>
      {person?.name && <span className="block text-xs text-base-content/50 truncate">{pid}</span>}
    </Link>
  )
}

function ActionButton({ icon: Icon, label, hint, onClick, busy, danger, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={`flex items-start gap-3 w-full text-start px-4 py-3 border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        danger ? 'border-error/40 hover:border-error hover:bg-error/5' : 'border-base-300 hover:border-primary hover:bg-primary/5'
      }`}
    >
      <Icon size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${danger ? 'text-error' : 'text-base-content/60'}`} />
      <span className="min-w-0">
        <span className={`block font-ui text-xs uppercase tracking-widest ${danger ? 'text-error' : ''}`}>{label}</span>
        <span className="block font-ui text-xs text-base-content/50 mt-0.5">{hint}</span>
      </span>
    </button>
  )
}

export default function AdminReportPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const client = useClient()
  const isMod = useStaffRole() === 'mod'
  const [flag, setFlag] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)
  const [cwOpen, setCwOpen] = useState(false)
  const viewerId = useSelector((state) => state.auth?.user?.id)
  const locals = useMemo(() => localDomains(viewerId), [viewerId])

  const load = useCallback(async () => {
    if (!client) return
    try {
      const res = await client.admin.getFlag({ flagId: id })
      setFlag(res?.flag ?? null)
      if (!res?.flag) setNotFound(true)
    } catch (err) {
      if (err?.status === 404 || err?.statusCode === 404) setNotFound(true)
      else setError(err?.message || t('admin.report.couldntLoad'))
    } finally {
      setLoading(false)
    }
  }, [client, id, t])

  useEffect(() => { load() }, [load])

  const run = async (confirmText, action, doneText) => {
    if (confirmText && !confirm(confirmText)) return
    setBusy(true)
    setError(null)
    try {
      await action()
      setDone(doneText)
      await load()
    } catch (err) {
      setError(err?.message || t('admin.report.tryAgainWeb'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner centered />

  const back = (
    <Link to="/admin/moderation" className="inline-flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-base-content/50 hover:text-primary transition-colors mb-4">
      <ArrowLeft size={13} aria-hidden="true" className="rtl:-scale-x-100" /> {t('admin.moderation.title')}
    </Link>
  )

  if (notFound || !flag) return (
    <div>
      {back}
      <p className="font-display text-3xl tracking-wide">{t('admin.report.notFoundWeb')}</p>
      {error && <p role="alert" className="font-ui text-sm text-error mt-2">{error}</p>}
    </div>
  )

  const ts = flag.targetSummary || {}
  const typeLabel = typeLabelOf(flag.targetType)
  const typeLower = typeLowerOf(flag.targetType)
  const path = targetPath(flag)
  const isOpen = flag.status === 'open'
  const authorName = personName(flag.targetActor, flag.targetActorId)
  // A local author can't just be blocked: putting them on Blocked is a ban,
  // which permanently deletes their account (the server insists on confirmBan).
  const authorIsLocal = isLocalPersonId(flag.targetActor?.id || flag.targetActorId, locals)
  const images = [
    ...(ts.image ? [{ url: ts.image, mediaType: 'image/' }] : []),
    ...(ts.attachments || []).filter((a) => a?.mediaType?.startsWith('image/')),
  ].slice(0, 4)

  return (
    <div className="max-w-2xl">
      {back}

      <div className="flex items-center gap-3 mb-2">
        <StatusChip status={flag.status} />
        <span className="font-ui text-xs uppercase tracking-widest text-base-content/50">{t('admin.report.typeReported', { type: typeLabel, date: fmtDate(flag.createdAt) })}</span>
      </div>
      <h1 className="font-display text-3xl sm:text-4xl tracking-wide mb-6 break-words">
        {reasonLabel(flag.reason, t('admin.reports.fallback'))}
      </h1>

      {done && <p role="status" className="font-ui text-sm text-success border-s-4 border-success ps-3 mb-4">{done}</p>}
      {error && <p role="alert" className="font-ui text-sm text-error border-s-4 border-error ps-3 mb-4">{error}</p>}

      {/* The reported thing itself */}
      <section className="border-2 border-base-300 p-4 mb-6">
        <p className="font-ui text-[11px] uppercase tracking-widest text-base-content/50 mb-2">
          {ts.removed ? t('admin.report.whatReportedRemoved') : t('admin.report.whatReported')}
        </p>
        {ts.exists === false ? (
          <p className="font-ui text-sm text-base-content/50">{t('admin.report.noLongerExists', { type: typeLower })}</p>
        ) : (
          <>
            {ts.title && <p className={`font-display text-xl tracking-wide mb-1 ${ts.removed ? 'line-through text-base-content/50' : ''}`}>{ts.title}</p>}
            {ts.excerpt && ts.excerpt !== ts.title && (
              <p className="font-reading text-base text-base-content/80 whitespace-pre-line">{ts.excerpt}</p>
            )}
            {images.length > 0 && (
              <div className={`grid gap-1 mt-3 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {images.map((img) => (
                  <img key={img.url} src={sizedUrl(img.url, 400)} alt="" loading="lazy" className="w-full aspect-square object-cover bg-base-300" />
                ))}
              </div>
            )}
          </>
        )}
        {path && ts.exists !== false && (
          <Link to={path} className="inline-flex items-center gap-1.5 mt-3 font-ui text-xs uppercase tracking-widest text-primary hover:underline">
            {t('admin.report.seeInContext')} <ExternalLink size={12} aria-hidden="true" />
          </Link>
        )}
      </section>

      <div className="mb-8">
        <Field label={t('admin.report.postedBy')}><PersonLink person={flag.targetActor} id={flag.targetActorId} /></Field>
        <Field label={t('admin.report.reportedBy')}><PersonLink person={flag.reporter} id={flag.actorId} /></Field>
        {flag.notes && <Field label={t('admin.report.reportersNote')}><p className="font-reading text-base whitespace-pre-line">{flag.notes}</p></Field>}
        {!isOpen && (
          <Field label={flag.status === 'dismissed' ? t('admin.report.dismissed') : t('admin.report.resolved')}>
            {flag.resolver
              ? <Trans i18nKey="admin.report.resolvedByWeb" values={{ date: fmtDate(flag.resolvedAt) }}
                  components={{ person: <PersonLink person={flag.resolver} id={flag.resolvedBy} /> }} />
              : fmtDate(flag.resolvedAt)}
          </Field>
        )}
      </div>

      {isOpen && (
        <section>
          <h2 className="font-display text-2xl tracking-wide border-b-2 border-base-300 pb-2 mb-4">{t('admin.report.whatToDo')}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <ActionButton
              icon={EyeOff}
              label={t('admin.report.ignore')}
              hint={t('admin.report.ignoreHint')}
              busy={busy}
              onClick={() => run(null, () => client.admin.ignoreFlag({ flagId: flag.id }), t('admin.report.dismissedDone'))}
            />
            <ActionButton
              icon={Trash2}
              label={t('admin.report.remove')}
              hint={t('admin.report.removeHint')}
              busy={busy}
              disabled={ts.exists === false}
              onClick={() => run(
                t('admin.report.removeConfirmWeb', { type: typeLower, name: authorName }),
                () => client.admin.removeFlaggedItem({ flagId: flag.id }),
                t('admin.report.removedDone'),
              )}
            />
            {(flag.targetType === 'Post' || flag.targetType === 'Reply') && (
              <ActionButton
                icon={AlertTriangle}
                label={t('admin.report.addCw')}
                hint={t('admin.report.addCwHintWeb')}
                busy={busy}
                disabled={ts.exists === false}
                onClick={() => setCwOpen(true)}
              />
            )}
            {authorIsLocal && isMod ? (
              <p className="font-ui text-xs text-base-content/50 py-2">
                {t('admin.report.modBanNote', { type: typeLower })}
              </p>
            ) : authorIsLocal ? (
              <ActionButton
                icon={UserX}
                label={t('admin.report.banAuthor')}
                hint={t('admin.report.banAuthorHint')}
                danger
                busy={busy}
                disabled={!flag.targetActorId}
                onClick={() => run(
                  t('admin.report.banConfirmWeb', { name: authorName }),
                  () => client.admin.blockFlaggedAuthor({ flagId: flag.id, confirmBan: true }),
                  t('admin.report.bannedDoneWeb', { name: authorName }),
                )}
              />
            ) : (
              <ActionButton
                icon={UserX}
                label={t('admin.report.blockCreator')}
                hint={t('admin.report.blockCreatorHint')}
                danger
                busy={busy}
                disabled={!flag.targetActorId}
                onClick={() => run(
                  t('admin.report.blockConfirmWeb', { name: authorName }),
                  () => client.admin.blockFlaggedAuthor({ flagId: flag.id }),
                  t('admin.report.blockedDone', { name: authorName }),
                )}
              />
            )}
            <ActionButton
              icon={Flame}
              label={t('admin.report.deletePermanently')}
              hint={t('admin.report.deleteHint')}
              danger
              busy={busy}
              disabled={ts.exists === false}
              onClick={() => run(
                t('admin.report.deleteConfirmWeb', { type: typeLower }),
                () => client.admin.hardDeleteFlaggedItem({ flagId: flag.id }),
                t('admin.report.deletedDone'),
              )}
            />
          </div>
        </section>
      )}

      <ContentWarningDialog
        open={cwOpen}
        onClose={() => setCwOpen(false)}
        intro={t('admin.report.cwIntro', { type: typeLower, name: authorName })}
        saveLabel={t('admin.report.addWarning')}
        onSave={async ({ contentWarning, sensitive }) => {
          setError(null)
          await client.admin.warnFlaggedItem({ flagId: flag.id, contentWarning, sensitive })
          setDone(t('admin.report.cwDone'))
          await load()
        }}
      />
    </div>
  )
}
