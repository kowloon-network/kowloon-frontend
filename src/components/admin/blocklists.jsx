// Admin block lists: the server's Blocked and Defederated circles, and the
// banned email address / domain lists. Used by AdminModerationPage.
//
// Phone-first: every list is stacked rows, never a wide table.

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useSelector } from 'react-redux'
import { Pencil, X, Lock, Globe } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import Spinner from '../ui/Spinner'
import {
  localDomains, parseTarget, isLocalPersonId, errStatus, fmtDay, BAN_WARNING,
} from './blocklistUtils'
import { useStaffRole } from '../../lib/staff'

const LABEL = 'font-ui text-xs uppercase tracking-widest text-base-content/50 mb-1 block'
const INPUT = 'w-full px-3 py-2 border-2 border-base-300 focus:border-primary bg-base-100 font-ui text-sm outline-none transition-colors'
const BTN_PRIMARY = 'px-5 py-2 border-2 border-primary text-primary font-ui text-xs uppercase tracking-widest hover:bg-primary hover:text-primary-content disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
const BTN_DANGER = 'px-5 py-2 bg-error text-error-content font-ui text-xs uppercase tracking-widest hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity'
const BTN_QUIET = 'px-4 py-1.5 border border-base-300 font-ui text-xs uppercase tracking-widest hover:bg-base-200 disabled:opacity-40 transition-colors'

function useLocals() {
  const viewerId = useSelector((state) => state.auth?.user?.id)
  return useMemo(() => localDomains(viewerId), [viewerId])
}

function Chip({ children, tone = 'muted' }) {
  const cls = tone === 'error'
    ? 'bg-error text-error-content'
    : 'bg-base-300 text-base-content/70'
  return <span className={`font-ui text-[10px] uppercase tracking-widest px-1.5 py-0.5 ${cls}`}>{children}</span>
}

function Avatar({ member }) {
  const initial = (member.name || member.id || '?').replace(/^@/, '').charAt(0).toUpperCase()
  if (member.icon) {
    return <img src={member.icon} alt="" loading="lazy" className="w-10 h-10 object-cover bg-base-300 shrink-0" />
  }
  return (
    <span className="w-10 h-10 shrink-0 bg-base-300 text-base-content/60 font-display text-lg flex items-center justify-center">
      {initial}
    </span>
  )
}

// The strong, inline "this is a ban" confirmation.
function BanConfirm({ name, message, busy, onConfirm, onCancel }) {
  const { t } = useTranslation()
  return (
    <div className="border-2 border-error bg-error/5 p-4 mt-4" role="alert">
      <p className="font-ui text-xs uppercase tracking-widest text-error mb-2">{t('admin.blocklist.thisIsBan')}</p>
      <p className="font-reading text-base text-base-content">{BAN_WARNING(name)}</p>
      {message && <p className="font-ui text-xs text-base-content/50 mt-2">{message}</p>}
      <p className="font-reading text-sm text-base-content/60 mt-2">
        {t('admin.blocklist.banExtra')}
      </p>
      <div className="flex flex-wrap gap-3 mt-4">
        <button type="button" onClick={onConfirm} disabled={busy} className={BTN_DANGER}>
          {busy ? t('admin.ban.banning') : t('admin.ban.permanently', { name })}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className={BTN_QUIET}>{t('common.cancel')}</button>
      </div>
    </div>
  )
}

function MemberRow({ member, list, banned, busy, onSaveSummary, onRemove, canRemove = true }) {
  const { t } = useTranslation()
  const listTitle = t(`admin.blocklist.${list}.title`)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(member.summary || '')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    const ok = await onSaveSummary(member, draft.trim())
    setSaving(false)
    if (ok) setEditing(false)
  }

  return (
    <li className="py-4 border-b border-base-300">
      <div className="flex items-start gap-3">
        <Avatar member={member} />
        <div className="min-w-0 flex-1">
          <p dir="auto" className="font-ui text-sm font-medium break-words">{member.name || member.id}</p>
          <p dir="auto" className="font-ui text-xs text-base-content/50 break-all">{member.id}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <Chip>{member.type === 'Server' ? t('admin.server') : t('admin.person')}</Chip>
            {banned && <Chip tone="error">{t('admin.banned')}</Chip>}
            <span className="font-ui text-xs text-base-content/40">{t('admin.blocklist.addedOn', { date: fmtDay(member.createdAt) })}</span>
          </div>
        </div>
        {canRemove && (
        <button
          type="button"
          onClick={() => onRemove(member)}
          disabled={busy}
          className="shrink-0 p-1.5 text-base-content/40 hover:text-error disabled:opacity-30 transition-colors"
          title={t('admin.blocklist.removeFrom', { list: listTitle })}
          aria-label={t('admin.removeName', { name: member.name || member.id })}
        >
          <X size={16} aria-hidden="true" />
        </button>
        )}
      </div>

      <div className="mt-3 sm:ms-13">
        {editing ? (
          <div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              className={`${INPUT} font-reading`}
              placeholder={t('admin.blocklist.reasonPlaceholderEdit')}
              aria-label={t('admin.reason')}
              autoFocus
            />
            <div className="flex gap-3 mt-2">
              <button type="button" onClick={save} disabled={saving} className={BTN_PRIMARY}>
                {saving ? t('admin.saving') : t('common.save')}
              </button>
              <button type="button" disabled={saving} className={BTN_QUIET}
                onClick={() => { setDraft(member.summary || ''); setEditing(false) }}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <p className={`font-reading text-sm flex-1 min-w-0 break-words whitespace-pre-line ${member.summary ? 'text-base-content/80' : 'text-base-content/40 italic'}`}>
              {member.summary || t('admin.blocklist.noReason')}
            </p>
            <button type="button" onClick={() => setEditing(true)} disabled={busy}
              className="shrink-0 p-1 text-base-content/40 hover:text-primary disabled:opacity-30 transition-colors"
              title={t('admin.blocklist.editReason')} aria-label={t('admin.blocklist.editReason')}>
              <Pencil size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

function VisibilityToggle({ isPublic, busy, onChange }) {
  const { t } = useTranslation()
  const opts = [
    [false, Lock, t('admin.private'), t('admin.blocklist.privateHint')],
    [true, Globe, t('admin.public'), t('admin.blocklist.publicHint')],
  ]
  return (
    <div className="mb-6">
      <span className={LABEL} id="bl-visibility-label">{t('admin.blocklist.whoCanSee')}</span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-0 border-2 border-base-300" role="radiogroup" aria-labelledby="bl-visibility-label">
        {opts.map(([val, Icon, label, hint]) => (
          <button
            key={label}
            type="button"
            disabled={busy || isPublic === val}
            role="radio"
            aria-checked={isPublic === val}
            onClick={() => onChange(val)}
            className={`flex items-start gap-2 text-start px-3 py-2 transition-colors disabled:cursor-default ${
              isPublic === val ? 'bg-secondary text-secondary-content' : 'bg-base-200 text-base-content/60 hover:bg-base-300'
            }`}
          >
            <Icon size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="block font-ui text-xs uppercase tracking-widest">{label}</span>
              <span className="block font-ui text-xs opacity-75">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// Wording per list, from the phrasebook (admin.blocklist.blocked.* /
// admin.blocklist.defederated.*).
function useCopy(list) {
  const { t } = useTranslation()
  const k = `admin.blocklist.${list}`
  return {
    title: t(`${k}.title`),
    intro: [t(`${k}.intro1`), t(`${k}.intro2`)],
    placeholder: list === 'blocked' ? t('admin.blocklist.blocked.placeholder') : 'example.org',
    reasonHint: t(`${k}.reasonHint`),
    add: t(`${k}.add`),
    empty: t(`${k}.empty`),
  }
}

export function BlocklistTab({ client, list }) {
  const { t } = useTranslation()
  const copy = useCopy(list)
  const locals = useLocals()
  const [data, setData] = useState(null) // null = loading
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [target, setTarget] = useState('')
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingBan, setPendingBan] = useState(null) // { name, message }
  // Moderators can't ban or unban members, or change who sees the list.
  const isMod = useStaffRole() === 'mod'

  const load = useCallback(async () => {
    if (!client) return
    try {
      const res = await client.admin.getBlocklists()
      setData(res?.[list] || { members: [] })
    } catch (err) {
      setError(err?.message || t('admin.blocklist.couldNotLoad'))
      setData({ members: [] })
    }
  }, [client, list, t])

  useEffect(() => { load() }, [load])

  const submit = async (confirmBan = false) => {
    const raw = target.trim()
    if (!raw) return
    const parsed = parseTarget(raw)
    setError(null)
    setNotice(null)
    if (!parsed) {
      setError(t(list === 'defederated' ? 'admin.blocklist.enterServer' : 'admin.blocklist.notPersonOrServer'))
      return
    }
    if (list === 'defederated' && parsed.kind === 'person') {
      setError(t('admin.blocklist.defedServersOnly'))
      return
    }
    if (isMod && parsed.kind === 'person' && locals.has(parsed.domain)) {
      setError(t('admin.ban.modCantBan'))
      return
    }
    if (!confirmBan && parsed.kind === 'person' && locals.has(parsed.domain)) {
      setPendingBan({ name: `@${parsed.name}`, message: null })
      return
    }
    setBusy(true)
    try {
      const res = await client.admin.addToBlocklist({
        list,
        target: raw,
        summary: summary.trim() || undefined,
        ...(confirmBan ? { confirmBan: true } : {}),
      })
      const who = res?.member?.name || res?.member?.id || raw
      setNotice(res?.banned
        ? t('admin.ban.notice', { name: who })
        : t('admin.blocklist.addedTo', { name: who, list: copy.title }))
      setTarget('')
      setSummary('')
      setPendingBan(null)
      await load()
    } catch (err) {
      if (errStatus(err) === 409 && !confirmBan) {
        setPendingBan({ name: parsed.name ? `@${parsed.name}` : raw, message: err?.message })
      } else {
        setError(err?.message || t('admin.blocklist.couldNotAdd'))
        setPendingBan(null)
      }
    } finally {
      setBusy(false)
    }
  }

  const saveSummary = async (member, value) => {
    setError(null)
    try {
      await client.admin.updateBlocklistEntry({ list, id: member.id, summary: value })
      setData((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === member.id ? { ...m, summary: value } : m)),
      }))
      return true
    } catch (err) {
      setError(err?.message || t('admin.blocklist.couldNotSaveReason'))
      return false
    }
  }

  const remove = async (member) => {
    const name = member.name || member.id
    const banned = member.type !== 'Server' && isLocalPersonId(member.id, locals)
    const msg = banned
      ? t('admin.blocklist.removeBannedConfirm', { name, id: member.id })
      : member.type === 'Server'
        ? t('admin.blocklist.removeConfirmServer', { name, list: copy.title })
        : t('admin.blocklist.removeConfirmPerson', { name, list: copy.title })
    if (!confirm(msg)) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await client.admin.removeFromBlocklist({ list, id: member.id })
      setData((prev) => ({ ...prev, members: prev.members.filter((m) => m.id !== member.id) }))
      setNotice(t('admin.blocklist.removedFrom', { name, list: copy.title }))
    } catch (err) {
      setError(err?.message || t('admin.blocklist.couldNotRemove'))
    } finally {
      setBusy(false)
    }
  }

  const setVisibility = async (isPublic) => {
    if (isPublic && !confirm(t('admin.blocklist.makePublicConfirm'))) return
    setBusy(true)
    setError(null)
    try {
      await client.admin.setBlocklistVisibility({ list, isPublic })
      setData((prev) => ({ ...prev, isPublic }))
    } catch (err) {
      setError(err?.message || t('admin.blocklist.couldNotChangeVis'))
    } finally {
      setBusy(false)
    }
  }

  const members = data?.members || []

  return (
    <div className="min-w-0">
      {copy.intro.map((p) => (
        <p key={p} className="font-reading text-sm text-base-content/70 mb-2">{p}</p>
      ))}

      <div className="mt-4">
        {list === 'blocked' && data && !isMod ? (
          <VisibilityToggle isPublic={!!data.isPublic} busy={busy} onChange={setVisibility} />
        ) : (
          <p className="flex items-center gap-1.5 font-ui text-xs uppercase tracking-widest text-base-content/50 mb-6">
            {list === 'blocked' && isMod
              ? <>{data?.isPublic ? t('admin.blocklist.modPublic') : t('admin.blocklist.modPrivate')}</>
              : <><Lock size={12} aria-hidden="true" /> {t('admin.blocklist.privateStaff')}</>}
          </p>
        )}
      </div>

      <form
        className="border-2 border-base-300 p-4 sm:p-5 mb-6"
        onSubmit={(e) => { e.preventDefault(); submit(false) }}
      >
        <label className={LABEL} htmlFor={`bl-target-${list}`}>{list === 'blocked' ? t('admin.blocklist.personOrServer') : t('admin.server')}</label>
        <input
          id={`bl-target-${list}`}
          type="text"
          value={target}
          onChange={(e) => { setTarget(e.target.value); setPendingBan(null) }}
          placeholder={copy.placeholder}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={INPUT}
        />

        <label className={`${LABEL} mt-4`} htmlFor={`bl-reason-${list}`}>{t('admin.reason')}</label>
        <textarea
          id={`bl-reason-${list}`}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={2}
          placeholder={t('admin.blocklist.reasonPlaceholderAdd')}
          className={`${INPUT} font-reading`}
        />
        <p className="font-reading text-xs text-base-content/40 italic mt-1">{copy.reasonHint}</p>
        {isMod && list === 'defederated' && (
          <p className="font-reading text-xs text-base-content/40 italic mt-1">{t('admin.blocklist.modDefedNote')}</p>
        )}

        {pendingBan ? (
          <BanConfirm
            name={pendingBan.name}
            message={pendingBan.message}
            busy={busy}
            onConfirm={() => submit(true)}
            onCancel={() => setPendingBan(null)}
          />
        ) : (
          <button type="submit" disabled={!target.trim() || busy} className={`${list === 'defederated' ? BTN_DANGER : BTN_PRIMARY} mt-4`}>
            {busy ? t('admin.adding') : copy.add}
          </button>
        )}
      </form>

      {notice && <p role="status" className="font-ui text-sm text-success border-s-4 border-success ps-3 mb-4 break-words">{notice}</p>}
      {error && <p role="alert" className="font-ui text-sm text-error border-s-4 border-error ps-3 mb-4 break-words">{error}</p>}

      <div className="flex items-baseline justify-between border-b-2 border-base-300 pb-2">
        <h2 className="font-display text-2xl tracking-wide">{t('admin.blocklist.onTheList')}</h2>
        {data && <span className="font-ui text-xs uppercase tracking-widest text-base-content/40">{members.length}</span>}
      </div>

      {data === null ? <Spinner centered /> : members.length === 0 ? (
        <p className="font-reading text-sm text-base-content/50 italic py-4">{copy.empty}</p>
      ) : (
        <ul>
          {members.map((m) => (
            <MemberRow
              key={m.id}
              member={m}
              list={list}
              banned={m.type !== 'Server' && isLocalPersonId(m.id, locals)}
              canRemove={!(isMod && m.type !== 'Server' && isLocalPersonId(m.id, locals))}
              busy={busy}
              onSaveSummary={saveSummary}
              onRemove={remove}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function EmailSection({ client, kind, title, intro, placeholder, entries, onChanged }) {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const add = async (e) => {
    e.preventDefault()
    const v = value.trim()
    if (!v) return
    setBusy(true)
    setError(null)
    try {
      await client.admin.addBannedEmail({ kind, value: v, note: note.trim() || undefined })
      setValue('')
      setNote('')
      await onChanged()
    } catch (err) {
      setError(err?.message || t('admin.emails.couldNotAdd'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (entry) => {
    if (!confirm(t('admin.emails.removeConfirm', { value: entry.value }))) return
    setBusy(true)
    setError(null)
    try {
      await client.admin.removeBannedEmail({ kind, value: entry.value })
      await onChanged()
    } catch (err) {
      setError(err?.message || t('admin.emails.couldNotRemove'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-10 min-w-0">
      <div className="flex items-baseline justify-between border-b-2 border-base-300 pb-2 mb-3">
        <h2 className="font-display text-2xl tracking-wide">{title}</h2>
        <span className="font-ui text-xs uppercase tracking-widest text-base-content/40">{entries.length}</span>
      </div>
      <p className="font-reading text-sm text-base-content/60 mb-4">{intro}</p>

      <form onSubmit={add} className="border-2 border-base-300 p-4 mb-4">
        <label className={LABEL} htmlFor={`be-${kind}`}>{kind === 'email' ? t('admin.address') : t('admin.domain')}</label>
        <input
          id={`be-${kind}`}
          type={kind === 'email' ? 'email' : 'text'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={INPUT}
        />
        <label className={`${LABEL} mt-3`} htmlFor={`be-note-${kind}`}>
          <Trans i18nKey="admin.emails.noteLabel" components={{ muted: <span className="normal-case tracking-normal text-base-content/30" /> }} />
        </label>
        <input
          id={`be-note-${kind}`}
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('admin.emails.why')}
          className={INPUT}
        />
        <button type="submit" disabled={!value.trim() || busy} className={`${BTN_PRIMARY} mt-4`}>
          {busy ? t('admin.adding') : kind === 'email' ? t('admin.emails.banAddress') : t('admin.emails.banDomain')}
        </button>
      </form>

      {error && <p role="alert" className="font-ui text-sm text-error border-s-4 border-error ps-3 mb-3 break-words">{error}</p>}

      {entries.length === 0 ? (
        <p className="font-reading text-sm text-base-content/50 italic">{t('admin.emails.nothingYet')}</p>
      ) : (
        <ul>
          {entries.map((en) => (
            <li key={en.value} className="flex items-start gap-3 py-3 border-b border-base-300">
              <div className="min-w-0 flex-1">
                <p className="font-ui text-sm break-all">{en.value}</p>
                {en.note && <p className="font-reading text-sm text-base-content/60 break-words mt-0.5">{en.note}</p>}
                <p className="font-ui text-xs text-base-content/40 mt-0.5">{t('admin.blocklist.addedOn', { date: fmtDay(en.addedAt) })}</p>
              </div>
              <button type="button" onClick={() => remove(en)} disabled={busy}
                className="shrink-0 p-1.5 text-base-content/40 hover:text-error disabled:opacity-30 transition-colors"
                title={t('common.remove')} aria-label={t('admin.removeName', { name: en.value })}>
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function BannedEmailsTab({ client }) {
  const { t } = useTranslation()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!client) return
    try {
      const res = await client.admin.getBannedEmails()
      setData({ emails: res?.emails || [], domains: res?.domains || [] })
    } catch (err) {
      setError(err?.message || t('admin.emails.couldNotLoad'))
      setData({ emails: [], domains: [] })
    }
  }, [client, t])

  useEffect(() => { load() }, [load])

  return (
    <div className="min-w-0">
      <p className="font-reading text-sm text-base-content/70 mb-2">
        {t('admin.emails.intro1')}
      </p>
      <p className="font-reading text-sm text-base-content/70 mb-6">
        {t('admin.emails.intro2')}
      </p>
      {error && <p role="alert" className="font-ui text-sm text-error border-s-4 border-error ps-3 mb-4 break-words">{error}</p>}
      {data === null ? <Spinner centered /> : (
        <>
          <EmailSection
            client={client}
            kind="email"
            title={t('admin.addresses')}
            intro={t('admin.emails.addressesIntro')}
            placeholder="name@example.com"
            entries={data.emails}
            onChanged={load}
          />
          <EmailSection
            client={client}
            kind="domain"
            title={t('admin.domains')}
            intro={t('admin.emails.domainsIntro')}
            placeholder="example.com"
            entries={data.domains}
            onChanged={load}
          />
        </>
      )}
    </div>
  )
}
