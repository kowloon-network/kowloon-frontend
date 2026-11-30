// CircleForm — shared form for creating and editing circles.
// Props:
//   initialValues: { name, description, to, iconUrl, members: MemberObject[] }
//   onSubmit(data): called with { name, description, to, iconFile, iconUrl, members }
//   mode: 'create' | 'edit'
//   submitting: bool
//   error: string | null
//   cancelHref: string                — used when rendered as a page (Link target)
//   onCancel: () => void              — used when embedded (e.g. inside a modal); takes precedence over cancelHref
//   embedded: bool                    — suppresses the form's own sticky title (host shell provides one)

import { useState, useRef, useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Loader, UserPlus, X } from 'lucide-react'
import { useClient } from '../../hooks/useClient'
import CircleIcon from '../ui/CircleIcon'

const hexMask = {
  WebkitMaskImage: 'url(/hex-mask.svg)',
  maskImage: 'url(/hex-mask.svg)',
  maskSize: 'contain',
  maskRepeat: 'no-repeat',
  maskPosition: 'center',
}

// "Private (only you)" is self-addressing: its value must be the owner's own
// actor ID, not '' — an empty `to` is dropped by the client and rejected by the
// server's Create handler (which requires `to`). Built per-render in the
// component so it can use the current user's ID (see visibilityOptions below).

// ── MemberChip ────────────────────────────────────────────────────────────────

function MemberChip({ member, onRemove }) {
  const { t } = useTranslation()
  const display = member.name ?? member.id
  const sub = member.name ? member.id : null
  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-base-200 border border-base-300">
      {member.icon
        ? <img src={member.icon} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
        : <div className="w-7 h-7 rounded-full bg-base-300 shrink-0" />
      }
      <div className="flex flex-col gap-0 flex-1 min-w-0">
        <span className="font-ui text-sm font-bold leading-none truncate">{display}</span>
        {sub && <span className="font-ui text-xs uppercase tracking-widest text-base-content/50 truncate">{sub}</span>}
      </div>
      <button
        type="button"
        onClick={() => onRemove(member.id)}
        aria-label={t('circle.a11y.removeMember', { name: display })}
        className="shrink-0 text-base-content/40 hover:text-error transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  )
}

// ── AddMemberRow ──────────────────────────────────────────────────────────────

function AddMemberRow({ onAdd, existingIds }) {
  const client = useClient()
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const debounceRef = useRef(null)

  // Debounced live type-ahead against /users/search. Suppress partial federated
  // handles (@user@partial) until the domain part has a dot, to avoid spamming
  // WebFinger with incomplete domains — mirrors the mobile app.
  useEffect(() => {
    clearTimeout(debounceRef.current)
    const q = input.trim()
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      setError(null)
      return
    }
    const parts = q.replace(/^@/, '').split('@')
    if (parts.length === 2 && !parts[1].includes('.')) return

    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await client.feeds.http.get('/users/search', { params: { q } })
        const items = res?.orderedItems ?? res?.items ?? []
        if (items.length === 0) setError(t('circle.noUsersFound'))
        setResults(items)
      } catch (err) {
        setError(err.message || t('circle.searchFailed'))
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 350)
    return () => clearTimeout(debounceRef.current)
  }, [input, client, t])

  const handleAdd = (user) => {
    if (existingIds.has(user.id)) {
      setError(t('circle.alreadyAdded'))
      return
    }
    onAdd({ id: user.id, name: user.name, icon: user.icon })
    setInput('')
    setResults([])
    setError(null)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('circle.addMemberPlaceholder')}
          aria-label={t('circle.addMemberHeading')}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck="false"
          className="w-full bg-base-200 border border-base-300 px-3 py-2 pe-9 font-ui text-sm focus:outline-none focus:border-primary"
        />
        {loading && (
          <Loader size={14} className="animate-spin absolute end-3 top-1/2 -translate-y-1/2 text-base-content/50" />
        )}
      </div>

      {error && <p className="font-ui text-xs text-error">{error}</p>}

      {results.length > 0 && (
        <div className="flex flex-col border border-base-300">
          {results.map((user) => {
            const alreadyAdded = existingIds.has(user.id)
            return (
              <div key={user.id} className="flex items-center gap-3 bg-base-200 border-b border-base-300 last:border-b-0 hover:bg-base-300/40 transition-colors">
                {/* Whole row clickable — name/icon/id all add the user */}
                <button
                  type="button"
                  onClick={() => handleAdd(user)}
                  disabled={alreadyAdded}
                  className="flex items-center gap-3 px-3 py-2 flex-1 min-w-0 text-start disabled:cursor-default"
                  title={alreadyAdded
                    ? t('circle.alreadyAdded')
                    : t('circle.addMember')
                  }
                >
                  {user.icon
                    ? <img src={user.icon} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                    : <div className="w-8 h-8 rounded-full bg-base-300 shrink-0" />
                  }
                  <div className="flex flex-col gap-0 flex-1 min-w-0">
                    <span dir="auto" className="font-ui text-sm font-bold truncate">{user.name}</span>
                    <span dir="auto" className="font-ui text-xs tracking-widest text-base-content/50 truncate">{user.id}</span>
                  </div>
                </button>
                {/* Explicit Add affordance — same handler as the row */}
                <button
                  type="button"
                  onClick={() => handleAdd(user)}
                  disabled={alreadyAdded}
                  className="flex items-center gap-1.5 me-3 px-3 py-1.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:bg-primary/80 transition-colors disabled:opacity-40"
                >
                  <UserPlus size={11} />
                  {t('circle.addMember')}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── CircleForm ────────────────────────────────────────────────────────────────

function normalizeMember(m) {
  if (typeof m === 'string') return { id: m }
  return { id: m.id, name: m.name ?? null, icon: m.icon ?? null, ...m }
}

export default function CircleForm({
  initialValues = {},
  onSubmit,
  mode = 'create',
  submitting = false,
  error = null,
  cancelHref = '/circles',
  onCancel = null,
  embedded = false,
}) {
  const { t } = useTranslation()
  const selfId = useSelector((s) => s.auth.user?.id) ?? ''
  const visibilityOptions = [
    { value: '@public', label: t('circle.public') },
    { value: '@server', label: t('group.visOption.server') },
    { value: selfId, label: t('circle.privateOnlyYou') },
  ]

  const [name, setName] = useState(initialValues.name ?? '')
  const [description, setDescription] = useState(initialValues.description ?? '')
  // Circles default to PRIVATE ("only you" = self-addressed to the owner's id),
  // not public — a circle is a private contact list; public is an explicit
  // opt-in (#48). Fall back to '@public' only when there's no signed-in user.
  const [to, setTo] = useState(initialValues.to ?? (selfId || '@public'))
  const [iconFile, setIconFile] = useState(null)
  const [iconPreview, setIconPreview] = useState(initialValues.iconUrl ?? null)
  const [members, setMembers] = useState(() =>
    (initialValues.members ?? []).map(normalizeMember)
  )
  const iconInputRef = useRef(null)

  const existingIds = new Set(members.map((m) => m.id))

  const handleIconChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (iconPreview && iconFile) URL.revokeObjectURL(iconPreview)
    setIconFile(file)
    setIconPreview(URL.createObjectURL(file))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    onSubmit({ name: name.trim(), description: description.trim(), to, iconFile, iconUrl: iconPreview, members })
  }

  const isCreate = mode === 'create'
  const isCopy = isCreate && !!initialValues.name

  const submitLabel = mode === 'edit'
    ? t('common.saveChanges')
    : isCopy
      ? t('circle.createCopy')
      : t('circle.create')

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8 pb-6">

      {/* Title (hidden when embedded — host shell provides its own) */}
      {!embedded && (
        <div className="pt-6 pb-5 border-b-2 border-base-300">
          <h1 className="font-display text-4xl leading-none tracking-wide">
            {mode === 'edit'
              ? t('circle.editTitle')
              : isCopy
                ? t('circle.copyTitle')
                : t('circle.newTitle')
            }
          </h1>
        </div>
      )}

      {error && (
        <p className="font-ui text-sm text-error border border-error/30 px-4 py-3">{error}</p>
      )}

      {/* Icon + core fields */}
      <div className="flex items-start gap-6">
        <button
          type="button"
          onClick={() => iconInputRef.current?.click()}
          aria-label={t('circle.changeIcon')}
          className="cursor-pointer opacity-80 hover:opacity-100 transition-opacity shrink-0"
        >
          {iconPreview
            ? <img src={iconPreview} alt="" className="w-24 h-24 object-cover" style={hexMask} />
            : <div className="w-24 h-24 bg-base-300 flex items-center justify-center" style={hexMask}>
                <CircleIcon type="circle" size="lg" className="opacity-40" />
              </div>
          }
          <p className="font-ui text-xs uppercase tracking-widest text-base-content/40 text-center mt-1">
            {t('circle.icon')}
          </p>
        </button>
        <input ref={iconInputRef} type="file" accept="image/*" className="hidden" onChange={handleIconChange} />

        <div className="flex flex-col gap-4 flex-1 min-w-0">
          <div className="flex flex-col gap-1.5">
            <label className="font-ui text-xs uppercase tracking-widest text-base-content/60">
              {t('circle.name')} *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('circle.namePlaceholder', { defaultValue: 'Circle name' })}
              aria-label={t('circle.name')}
              required
              autoFocus={!initialValues.name}
              className="bg-base-200 border border-base-300 px-3 py-2.5 font-display text-2xl tracking-wide focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-ui text-xs uppercase tracking-widest text-base-content/60">
              {t('circle.description')}
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              aria-label={t('circle.description')}
              placeholder={t('circle.descriptionPlaceholder', { defaultValue: 'Optional description' })}
              className="bg-base-200 border border-base-300 px-3 py-2 font-reading text-base focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <label className="font-ui text-xs uppercase tracking-widest text-base-content/60">
              {t('circle.visibility')}
            </label>
            <select
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-label={t('circle.visibility')}
              className="bg-base-200 border border-base-300 px-3 py-1.5 font-ui text-sm focus:outline-none focus:border-primary"
            >
              {visibilityOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Members */}
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-2xl tracking-wide border-b border-base-300 pb-3">
          {t('circle.members')}
          {members.length > 0 && (
            <>
              <span aria-hidden="true" className="font-ui text-sm font-normal tracking-widest text-base-content/50 ms-3">
                {members.length}
              </span>
              <span className="sr-only">{t('common.members', { count: members.length })}</span>
            </>
          )}
        </h2>

        <AddMemberRow onAdd={(m) => setMembers((prev) => [...prev, m])} existingIds={existingIds} />

        {members.length > 0 && (
          <div className="flex flex-col gap-2 mt-1">
            {members.map((member) => (
              <MemberChip
                key={member.id}
                member={member}
                onRemove={(id) => setMembers((prev) => prev.filter((m) => m.id !== id))}
              />
            ))}
          </div>
        )}
      </div>

      {/* Action buttons — at the bottom, conventional submit-form layout */}
      <div className="flex items-center justify-end gap-2 pt-5 border-t-2 border-base-300">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
          >
            {t('common.cancel')}
          </button>
        ) : (
          <Link
            to={cancelHref}
            className="px-4 py-2 border border-base-300 font-ui text-xs uppercase tracking-widest text-base-content/60 hover:border-primary hover:text-primary transition-colors"
          >
            {t('common.cancel')}
          </Link>
        )}
        <button
          type="submit"
          disabled={!name.trim() || submitting}
          className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:bg-primary/80 transition-colors disabled:opacity-40"
        >
          {submitting && <Loader size={12} className="animate-spin" />}
          {submitLabel}
        </button>
      </div>

    </form>
  )
}
