// AdminSettingsPage — tabbed, purpose-built settings editor

import { useState, useEffect, useRef, useId, createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { useDispatch } from 'react-redux'
import { ArrowUp, ArrowDown, Trash2, Plus, Upload, X, Check, Eye, EyeOff, Loader, Download, AlertTriangle } from 'lucide-react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'
import { fetchServerInfoAsync } from '../../app/serverSlice'
import sizedUrl from '../../lib/sizedUrl'
import BackupSection from '../../components/admin/BackupSection'

// ── Tab config ─────────────────────────────────────────────────────────────

const VALID_TAB_IDS = new Set(['general','appearance','users','email','moderation','content','media','integrations','maintenance'])

function useHashTab(defaultTab) {
  const read = () => {
    const h = window.location.hash.slice(1)
    return VALID_TAB_IDS.has(h) ? h : defaultTab
  }
  const [tab, setTab] = useState(read)
  useEffect(() => {
    const handler = () => setTab(read())
    window.addEventListener('hashchange', handler)
    return () => window.removeEventListener('hashchange', handler)
  }, [])
  return tab
}

// Labels: admin.settings.tabs.<id>
const TABS = ['general', 'appearance', 'users', 'email', 'moderation', 'content', 'media', 'integrations', 'maintenance']

// ── Shared UI primitives ───────────────────────────────────────────────────

// FieldRow hands its id to the input inside it, so the label names the input.
const FieldIdContext = createContext(undefined)

function FieldRow({ label, description, children, className = '' }) {
  const id = useId()
  return (
    <div className={`flex flex-col gap-1.5 py-4 border-b border-base-300 last:border-0 ${className}`}>
      <label htmlFor={id} id={`${id}-label`} className="font-ui text-xs uppercase tracking-widest text-base-content/60">{label}</label>
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {description && (
        <p className="font-ui text-xs text-base-content/40 mt-0.5">{description}</p>
      )}
    </div>
  )
}

function TextInput({ value, onChange, type = 'text', placeholder, disabled, className = '' }) {
  const id = useContext(FieldIdContext)
  return (
    <input
      id={id}
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      className={`border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none w-full max-w-md disabled:opacity-50 ${className}`}
    />
  )
}

function NumberInput({ value, onChange, min, max, disabled, className = '' }) {
  const id = useContext(FieldIdContext)
  return (
    <input
      id={id}
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={(e) => onChange(Number(e.target.value))}
      disabled={disabled}
      className={`border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none w-32 disabled:opacity-50 ${className}`}
    />
  )
}

function PasswordInput({ value, onChange, disabled, placeholder }) {
  const { t } = useTranslation()
  const id = useContext(FieldIdContext)
  const [show, setShow] = useState(false)
  return (
    <div className="relative max-w-md">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 pe-10 font-ui text-sm outline-none w-full disabled:opacity-50"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        tabIndex={-1}
        aria-label={show ? t('admin.settings.hidePassword') : t('admin.settings.showPassword')}
        aria-pressed={show}
        className="absolute end-2 top-1/2 -translate-y-1/2 text-base-content/40 hover:text-base-content transition-colors"
      >
        {show ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
      </button>
    </div>
  )
}

function Toggle({ checked, onChange, disabled, label }) {
  const { t } = useTranslation()
  const fieldId = useContext(FieldIdContext)
  return (
    <label className="flex items-center gap-3 cursor-pointer w-fit select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={fieldId ? `${fieldId}-label` : undefined}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative w-10 h-5 transition-colors shrink-0 ${checked ? 'bg-primary' : 'bg-base-300'} ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <div className={`absolute top-0.5 start-0.5 w-4 h-4 bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
      <span className={`font-ui text-sm ${checked ? 'text-base-content' : 'text-base-content/50'}`}>
        {label ?? (checked ? t('admin.settings.enabled') : t('admin.settings.disabled'))}
      </span>
    </label>
  )
}

function JsonTextarea({ value, onChange, disabled, rows = 6 }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      rows={rows}
      className="border-2 border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-mono text-xs outline-none w-full max-w-2xl resize-y disabled:opacity-50"
    />
  )
}

function SaveBar({ saving, saved, error, onSave, dirty }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3 pt-5">
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !dirty}
        className="px-5 py-2 font-ui text-xs uppercase tracking-widest bg-primary text-primary-content hover:opacity-90 disabled:opacity-40 transition-opacity"
      >
        {saving ? t('admin.saving') : t('admin.settings.saveChanges')}
      </button>
      {saved && !error && (
        <span role="status" className="flex items-center gap-1.5 font-ui text-xs text-success uppercase tracking-widest">
          <Check size={12} aria-hidden="true" /> {t('common.saved')}
        </span>
      )}
      {error && <span role="alert" className="font-ui text-xs text-error">{error}</span>}
    </div>
  )
}

// ── HTML rich-text editor ──────────────────────────────────────────────────
// TipTap editor that reads/writes HTML (not Markdown). Used for the server
// profile description, which is stored and rendered as HTML.

function EditorToolbarButton({ onClick, active, title, label, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={label ?? title}
      aria-pressed={active}
      onMouseDown={(e) => { e.preventDefault(); onClick() }}
      className={`px-4 py-2.5 font-ui text-sm uppercase tracking-widest transition-colors ${
        active
          ? 'bg-primary text-primary-content'
          : 'bg-base-200 text-base-content/70 hover:bg-base-300'
      }`}
    >
      {children}
    </button>
  )
}

function HtmlEditor({ value, onChange, disabled }) {
  const { t } = useTranslation()
  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Link.configure({ openOnClick: false }),
    ],
    content: value,
    onUpdate({ editor }) {
      onChange?.(editor.getHTML())
    },
  })

  useEffect(() => {
    if (editor && editor.isEditable === disabled) {
      editor.setEditable(!disabled)
    }
  }, [editor, disabled])

  if (!editor) return null

  return (
    <div className={`border-2 border-base-300 max-w-2xl ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      <div className="flex flex-wrap gap-0 border-b-2 border-base-300 bg-base-200">
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} label={t('admin.settings.editor.bold')}>B</EditorToolbarButton>
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} label={t('admin.settings.editor.italic')}><em>I</em></EditorToolbarButton>
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} label={t('admin.settings.editor.underline')}><span className="underline">U</span></EditorToolbarButton>
        <EditorToolbarButton
          onClick={() => {
            const url = window.prompt(t('admin.settings.editor.enterUrl'))
            if (url) editor.chain().focus().setLink({ href: url }).run()
          }}
          active={editor.isActive('link')}
        >
          {t('admin.settings.editor.link')}
        </EditorToolbarButton>
        {editor.isActive('link') && (
          <EditorToolbarButton onClick={() => editor.chain().focus().unsetLink().run()} active={false}>{t('admin.settings.editor.unlink')}</EditorToolbarButton>
        )}
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} title={t('admin.settings.editor.blockquote')}>
          &ldquo;&rdquo;
        </EditorToolbarButton>
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} title={t('admin.settings.editor.heading')}>
          H2
        </EditorToolbarButton>
        <EditorToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} title={t('admin.settings.editor.bulletList')}>
          &bull;&mdash;
        </EditorToolbarButton>
      </div>
      <EditorContent
        editor={editor}
        className="font-reading text-base-content p-4 prose max-w-none focus:outline-none bg-base-100 min-h-32"
      />
    </div>
  )
}

function SectionHeading({ title, description }) {
  return (
    <div className="mb-6">
      <h2 className="font-display text-2xl tracking-wide">{title}</h2>
      {description && <p className="font-ui text-sm text-base-content/50 mt-1">{description}</p>}
    </div>
  )
}

// ── Image upload ───────────────────────────────────────────────────────────

function ImageUploadField({ label, description, value, onUploaded, client }) {
  const { t } = useTranslation()
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const result = await client.files.upload({
        file, filename: file.name, contentType: file.type,
        to: '@public', generateThumbnail: true, thumbnailSizes: [200, 400],
      })
      onUploaded(result.file.url)
    } catch (err) {
      setError(err?.message || t('admin.settings.uploadFailed'))
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <FieldRow label={label} description={description}>
      {value && (
        <div className="relative w-fit mb-1">
          <img src={sizedUrl(value, 400)} alt="" className="max-h-28 max-w-xs object-contain border border-base-300" />
          <button type="button" onClick={() => onUploaded('')} aria-label={t('admin.settings.removeImage')}
            className="absolute top-1 end-1 bg-base-100 border border-base-300 p-0.5 text-base-content/50 hover:text-error transition-colors">
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()}
        className="flex items-center gap-2 w-fit px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content disabled:opacity-40 transition-colors">
        <Upload size={13} aria-hidden="true" />
        {uploading ? t('admin.settings.uploading') : value ? t('admin.settings.replace') : t('admin.settings.upload')}
      </button>
      {error && <p role="alert" className="font-ui text-xs text-error mt-1">{error}</p>}
    </FieldRow>
  )
}

// ── Circle member picker ───────────────────────────────────────────────────
// Manages membership in a server-role circle (admin or mod).
// Saves immediately on add/remove — no Save button needed.

function CircleMemberPicker({ role, client }) {
  const { t } = useTranslation()
  const [members,     setMembers]     = useState([])
  const [loading,     setLoading]     = useState(true)
  const [fetchError,  setFetchError]  = useState(null)
  const [pending,     setPending]     = useState(new Set())
  const [query,       setQuery]       = useState('')
  const [results,     setResults]     = useState([])
  const [searching,   setSearching]   = useState(false)
  const [searchError, setSearchError] = useState(null)
  const [opError,     setOpError]     = useState(null)

  useEffect(() => {
    if (!client) return
    setLoading(true); setFetchError(null)
    const fn = role === 'admin' ? client.admin.getAdmins() : client.admin.getMods()
    fn.then((res) => setMembers(res?.members ?? []))
      .catch((err) => setFetchError(err?.message || t('admin.settings.failedLoad')))
      .finally(() => setLoading(false))
  }, [role, client, t])

  const handleSearch = async () => {
    const q = query.trim()
    if (!q) return
    setSearching(true); setSearchError(null); setResults([])
    try {
      const res = await client.feeds.http.get('/users/search', { params: { q, limit: 10 } })
      const items = res?.orderedItems ?? []
      if (!items.length) setSearchError(t('admin.settings.noUsersFound'))
      setResults(items)
    } catch (err) {
      setSearchError(err?.message || t('admin.settings.searchFailed'))
    } finally {
      setSearching(false)
    }
  }

  const handleAdd = async (user) => {
    if (members.some((m) => m.id === user.id)) return
    setOpError(null)
    const optimistic = { id: user.id, name: user.name, icon: user.icon }
    setMembers((prev) => [...prev, optimistic])
    setQuery(''); setResults([]); setSearchError(null)
    try {
      if (role === 'admin') await client.admin.addAdmin({ userId: user.id })
      else await client.admin.addMod({ userId: user.id })
    } catch (err) {
      setMembers((prev) => prev.filter((m) => m.id !== user.id))
      setOpError(err?.message || t('admin.settings.failedAdd'))
    }
  }

  const handleRemove = async (id) => {
    setOpError(null)
    const removed = members.find((m) => m.id === id)
    setPending((p) => new Set([...p, id]))
    setMembers((prev) => prev.filter((m) => m.id !== id))
    try {
      if (role === 'admin') await client.admin.removeAdmin({ userId: id })
      else await client.admin.removeMod({ userId: id })
    } catch (err) {
      setMembers((prev) => [...prev, removed])
      setOpError(err?.message || t('admin.settings.failedRemove'))
    } finally {
      setPending((p) => { const n = new Set(p); n.delete(id); return n })
    }
  }

  if (loading) return <Spinner />
  if (fetchError) return <p className="font-ui text-xs text-error">{fetchError}</p>

  return (
    <div className="flex flex-col gap-3">
      {members.length === 0 ? (
        <p className="font-ui text-xs text-base-content/40">{t('admin.settings.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 border border-base-300 bg-base-100 px-3 py-2">
              {m.icon
                ? <img src={m.icon} alt="" className="w-7 h-7 object-cover shrink-0" />
                : <div className="w-7 h-7 bg-base-300 shrink-0" />
              }
              <div className="flex-1 min-w-0">
                {m.name && <p className="font-ui text-sm truncate">{m.name}</p>}
                <p dir="auto" className="font-mono text-xs text-base-content/50 truncate">{m.id}</p>
              </div>
              <button type="button" onClick={() => handleRemove(m.id)} disabled={pending.has(m.id)}
                aria-label={t('admin.removeName', { name: m.name || m.id })}
                className="p-1 text-base-content/30 hover:text-error disabled:opacity-20 transition-colors">
                {pending.has(m.id) ? <Loader size={13} aria-hidden="true" className="animate-spin" /> : <X size={14} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <input type="text" value={query}
          onChange={(e) => { setQuery(e.target.value); setResults([]); setSearchError(null) }}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearch())}
          placeholder={t('admin.settings.searchPlaceholder')}
          aria-label={t('admin.settings.searchPlaceholder')}
          className="flex-1 max-w-sm border border-base-300 focus:border-primary bg-base-100 px-3 py-2 font-ui text-sm outline-none"
        />
        <button type="button" onClick={handleSearch} disabled={!query.trim() || searching}
          className="px-4 py-2 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content disabled:opacity-40 transition-colors">
          {searching ? <Loader size={14} aria-label={t('common.search')} className="animate-spin" /> : t('common.search')}
        </button>
      </div>

      {searchError && <p role="alert" className="font-ui text-xs text-error">{searchError}</p>}
      {opError    && <p role="alert" className="font-ui text-xs text-error">{opError}</p>}

      {results.length > 0 && (
        <ul className="flex flex-col border border-base-300 max-w-sm">
          {results.map((user) => {
            const already = members.some((m) => m.id === user.id)
            return (
              <li key={user.id} className="flex items-center gap-3 border-b border-base-300 last:border-b-0 bg-base-100 hover:bg-base-200 transition-colors">
                <button type="button" onClick={() => handleAdd(user)} disabled={already}
                  className="flex items-center gap-3 px-3 py-2 flex-1 min-w-0 text-start disabled:opacity-40">
                  {user.icon
                    ? <img src={user.icon} alt="" className="w-7 h-7 object-cover shrink-0" />
                    : <div className="w-7 h-7 bg-base-300 shrink-0" />
                  }
                  <div className="flex-1 min-w-0">
                    <p className="font-ui text-sm truncate">{user.name}</p>
                    <p dir="auto" className="font-mono text-xs text-base-content/50 truncate">{user.id}</p>
                  </div>
                  {!already && (
                    <span className="shrink-0 font-ui text-xs uppercase tracking-widest text-primary">{t('common.add')}</span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ── Rules editor ───────────────────────────────────────────────────────────

function RulesEditor({ setting, client, onSaved }) {
  const { t } = useTranslation()
  const initial = Array.isArray(setting?.value)
    ? setting.value.map((r) => ({ id: r.id, text: r.text ?? '' }))
    : []
  const [rules, setRules] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  const dirty = JSON.stringify(rules) !== JSON.stringify(initial)

  const update = (i, text) => setRules((p) => p.map((r, idx) => idx === i ? { ...r, text } : r))
  const move = (i, d) => setRules((p) => {
    const j = i + d
    if (j < 0 || j >= p.length) return p
    const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n
  })
  const remove = (i) => setRules((p) => p.filter((_, idx) => idx !== i))
  const add = () => setRules((p) => [
    ...p,
    { id: globalThis.crypto?.randomUUID?.() ?? `new-${Math.random()}`, text: '' },
  ])

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      const payload = rules
        .map((r) => ({ id: r.id, text: (r.text || '').trim() }))
        .filter((r) => r.text)
      await client.admin.updateSetting({ settingId: setting.name, value: payload })
      onSaved(setting.name, payload)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {rules.length === 0 && (
        <p className="font-ui text-xs text-base-content/40 uppercase tracking-widest">
          {t('admin.settings.noRules')}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {rules.map((rule, i) => (
          <li key={rule.id} className="flex items-start gap-2 border border-base-300 bg-base-100 p-2">
            <span className="font-ui text-xs text-base-content/40 mt-2 w-5 text-end tabular-nums shrink-0">{i + 1}</span>
            <textarea value={rule.text} onChange={(e) => update(i, e.target.value)}
              placeholder={t('admin.settings.markdownSupported')} rows={2} disabled={saving}
              aria-label={t('admin.settings.ruleN', { n: i + 1 })}
              className="flex-1 bg-base-100 border border-base-300 focus:border-primary outline-none px-2 py-1 font-reading text-sm resize-y" />
            <div className="flex flex-col gap-0.5 shrink-0">
              <button type="button" onClick={() => move(i, -1)} disabled={saving || i === 0} aria-label={t('admin.moveUp')}
                className="p-1 text-base-content/40 hover:text-base-content disabled:opacity-20"><ArrowUp size={14} aria-hidden="true" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={saving || i === rules.length - 1} aria-label={t('admin.moveDown')}
                className="p-1 text-base-content/40 hover:text-base-content disabled:opacity-20"><ArrowDown size={14} aria-hidden="true" /></button>
              <button type="button" onClick={() => remove(i)} disabled={saving} aria-label={t('common.delete')}
                className="p-1 text-base-content/40 hover:text-error disabled:opacity-20"><Trash2 size={14} aria-hidden="true" /></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={add} disabled={saving}
          className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content disabled:opacity-40 transition-colors">
          <Plus size={13} aria-hidden="true" /> {t('admin.settings.addRule')}
        </button>
        <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
      </div>
    </div>
  )
}

// ── Emoji editor ───────────────────────────────────────────────────────────

function EmojiEditor({ setting, client, onSaved }) {
  const { t } = useTranslation()
  const initial = Array.isArray(setting?.value) ? setting.value : []
  const [emojis, setEmojis] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const [newEmoji, setNewEmoji] = useState('')
  const [newName, setNewName] = useState('')

  const dirty = JSON.stringify(emojis) !== JSON.stringify(initial)

  const move = (i, d) => setEmojis((p) => {
    const j = i + d
    if (j < 0 || j >= p.length) return p
    const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n
  })
  const remove = (i) => setEmojis((p) => p.filter((_, idx) => idx !== i))
  const addEmoji = () => {
    if (!newEmoji.trim() || !newName.trim()) return
    setEmojis((p) => [...p, { emoji: newEmoji.trim(), name: newName.trim() }])
    setNewEmoji(''); setNewName('')
  }

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await client.admin.updateSetting({ settingId: setting.name, value: emojis })
      onSaved(setting.name, emojis)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1">
        {emojis.map((e, i) => (
          <li key={i} className="flex items-center gap-3 border border-base-300 bg-base-100 px-3 py-2">
            <span className="text-xl w-8 text-center">{e.emoji}</span>
            <span className="font-ui text-sm flex-1">{e.name}</span>
            <div className="flex items-center gap-0.5">
              <button type="button" onClick={() => move(i, -1)} disabled={saving || i === 0} aria-label={t('admin.moveUp')}
                className="p-1 text-base-content/30 hover:text-base-content disabled:opacity-20"><ArrowUp size={12} aria-hidden="true" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={saving || i === emojis.length - 1} aria-label={t('admin.moveDown')}
                className="p-1 text-base-content/30 hover:text-base-content disabled:opacity-20"><ArrowDown size={12} aria-hidden="true" /></button>
              <button type="button" onClick={() => remove(i)} disabled={saving} aria-label={t('common.delete')}
                className="p-1 text-base-content/30 hover:text-error disabled:opacity-20"><Trash2 size={12} aria-hidden="true" /></button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <input type="text" value={newEmoji} onChange={(e) => setNewEmoji(e.target.value)}
          placeholder="😀" maxLength={8} aria-label={t('admin.settings.emoji')}
          className="border border-base-300 focus:border-primary bg-base-100 px-2 py-1.5 text-center text-xl w-14 outline-none" />
        <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)}
          placeholder={t('admin.settings.reactionName')} aria-label={t('admin.settings.reactionName')} onKeyDown={(e) => e.key === 'Enter' && addEmoji()}
          className="border border-base-300 focus:border-primary bg-base-100 px-3 py-1.5 font-ui text-sm outline-none w-48" />
        <button type="button" onClick={addEmoji} disabled={!newEmoji.trim() || !newName.trim()}
          className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content disabled:opacity-40 transition-colors">
          <Plus size={13} aria-hidden="true" /> {t('common.add')}
        </button>
      </div>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
    </div>
  )
}

// ── Tab sections ───────────────────────────────────────────────────────────

function GeneralSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const get = (name) => settings.find((s) => s.name === name)
  const domainSetting = get('domain')
  const emailSetting  = get('adminEmail')

  const [domain,     setDomain]     = useState(domainSetting?.value ?? '')
  const [adminEmail, setAdminEmail] = useState(emailSetting?.value  ?? '')
  const [saving, setSaving] = useState(false)
  const [saved,  setSaved]  = useState(false)
  const [error,  setError]  = useState(null)

  const dirty = domain !== (domainSetting?.value ?? '') || adminEmail !== (emailSetting?.value ?? '')

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await Promise.all([
        client.admin.updateSetting({ settingId: 'domain',     value: domain }),
        client.admin.updateSetting({ settingId: 'adminEmail', value: adminEmail }),
      ])
      onSaved('domain',     domain)
      onSaved('adminEmail', adminEmail)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.general')} description={t('admin.settings.general.desc')} />
      <FieldRow label={t('admin.settings.general.domain')} description={t('admin.settings.general.domainDesc')}>
        <TextInput value={domain} onChange={(v) => { setDomain(v); setSaved(false) }} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.general.adminEmail')} description={t('admin.settings.general.adminEmailDesc')}>
        <TextInput type="email" value={adminEmail} onChange={(v) => { setAdminEmail(v); setSaved(false) }} disabled={saving} />
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />

      <div className="mt-10 pt-8 border-t-2 border-base-300">
        <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.general.administrators')}</h3>
        <p className="font-ui text-sm text-base-content/50 mb-4">
          {t('admin.settings.general.administratorsDesc')}
        </p>
        <CircleMemberPicker role="admin" client={client} />
      </div>

      <div className="mt-8 pt-8 border-t-2 border-base-300">
        <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.general.moderators')}</h3>
        <p className="font-ui text-sm text-base-content/50 mb-4">
          {t('admin.settings.general.moderatorsDesc')}
        </p>
        <CircleMemberPicker role="mod" client={client} />
      </div>
    </div>
  )
}

function AppearanceSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const dispatch = useDispatch()
  const get = (name) => settings.find((s) => s.name === name)
  const profileSetting = get('profile')
  const emojiSetting   = get('reactEmojis')

  const initial = profileSetting?.value ?? {}
  const [form, setForm] = useState({
    name:         initial.name         ?? '',
    subtitle:     initial.subtitle     ?? '',
    description:  initial.description  ?? '',
    locationName: initial.location?.name ?? '',
    icon:         initial.icon         ?? '',
    image:        initial.image        ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  const initialForm = {
    name: initial.name ?? '', subtitle: initial.subtitle ?? '',
    description: initial.description ?? '', locationName: initial.location?.name ?? '',
    icon: initial.icon ?? '', image: initial.image ?? '',
  }
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm)
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  const saveProfile = async (snapshot) => {
    const s = snapshot ?? form
    setSaving(true); setError(null); setSaved(false)
    try {
      const value = {
        ...initial,
        name: s.name, subtitle: s.subtitle, description: s.description,
        icon: s.icon, image: s.image,
        location: { ...(initial.location ?? {}), name: s.locationName },
      }
      await client.admin.updateSetting({ settingId: 'profile', value })
      onSaved('profile', value)
      dispatch(fetchServerInfoAsync())
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleImageUploaded = (field, url) => {
    const next = { ...form, [field]: url }
    setForm(next)
    setSaved(false)
    saveProfile(next)
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.appearance')} description={t('admin.settings.appearance.desc')} />
      <FieldRow label={t('admin.settings.appearance.serverName')} description={t('admin.settings.appearance.serverNameDesc')}>
        <TextInput value={form.name} onChange={(v) => set('name', v)} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.appearance.subtitle')} description={t('admin.settings.appearance.subtitleDesc')}>
        <TextInput value={form.subtitle} onChange={(v) => set('subtitle', v)} disabled={saving} />
      </FieldRow>
      <ImageUploadField
        label={t('admin.settings.appearance.serverIcon')} client={client} value={form.icon}
        description={t('admin.settings.appearance.serverIconDesc')}
        onUploaded={(url) => handleImageUploaded('icon', url)}
      />
      <ImageUploadField
        label={t('admin.settings.appearance.heroImage')} client={client} value={form.image}
        description={t('admin.settings.appearance.heroImageDesc')}
        onUploaded={(url) => handleImageUploaded('image', url)}
      />
      <FieldRow label={t('admin.settings.appearance.description')} description={t('admin.settings.appearance.descriptionDesc')}>
        <HtmlEditor value={form.description} onChange={(v) => set('description', v)} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.appearance.location')} description={t('admin.settings.appearance.locationDesc')}>
        <TextInput value={form.locationName} onChange={(v) => set('locationName', v)} disabled={saving} />
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={() => saveProfile()} dirty={dirty} />

      {emojiSetting && (
        <div className="mt-10 pt-8 border-t-2 border-base-300">
          <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.appearance.reactionEmojis')}</h3>
          <p className="font-ui text-sm text-base-content/50 mb-4">
            {t('admin.settings.appearance.reactionEmojisDesc')}
          </p>
          <EmojiEditor setting={emojiSetting} client={client} onSaved={onSaved} />
        </div>
      )}
    </div>
  )
}

// Registration itself has no setting to control anymore — every server
// requires an invite (individual, or an admin-issued "open" link, which can
// be unlimited-redemption for low-friction signup). Manage that under
// Invites, not here. This tab is left for the one other per-user default
// that lived alongside it for UI-organization reasons, not a shared group.
function UsersSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const get = (name) => settings.find((s) => s.name === name)
  const pronounsSetting = get('defaultPronouns')

  const [pronouns, setPronouns] = useState({
    subject:   pronounsSetting?.value?.subject   ?? 'they',
    object:    pronounsSetting?.value?.object    ?? 'them',
    possAdj:   pronounsSetting?.value?.possAdj   ?? 'their',
    possPro:   pronounsSetting?.value?.possPro   ?? 'theirs',
    reflexive: pronounsSetting?.value?.reflexive ?? 'themselves',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  const initialPronouns = { ...pronounsSetting?.value }
  const dirty = JSON.stringify(pronouns) !== JSON.stringify(initialPronouns)

  const setP = (k, v) => { setPronouns((p) => ({ ...p, [k]: v })); setSaved(false) }

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await client.admin.updateSetting({ settingId: 'defaultPronouns', value: pronouns })
      onSaved('defaultPronouns', pronouns)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const PRONOUN_FIELDS = ['subject', 'object', 'possAdj', 'possPro', 'reflexive'].map((key) => ({
    key,
    label: t(`admin.settings.users.${key}`),
    placeholder: t(`admin.settings.users.${key}Placeholder`),
  }))

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.users')} description={t('admin.settings.users.desc')} />
      <div>
        <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.users.defaultPronouns')}</h3>
        <p className="font-ui text-sm text-base-content/50 mb-4">{t('admin.settings.users.defaultPronounsDesc')}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-0">
          {PRONOUN_FIELDS.map(({ key, label, placeholder }) => (
            <FieldRow key={key} label={label} className="last:border-0">
              <TextInput
                value={pronouns[key] ?? ''}
                onChange={(v) => setP(key, v)}
                placeholder={placeholder}
                disabled={saving}
                className="max-w-xs"
              />
            </FieldRow>
          ))}
        </div>
      </div>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
    </div>
  )
}

function EmailSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const get = (name) => settings.find((s) => s.name === name)
  const smtpSetting     = get('emailServer')
  const verifSetting    = get('requireEmailVerification')

  const initialSmtp = smtpSetting?.value ?? {}
  const [form, setForm] = useState({
    host:     initialSmtp.host     ?? '',
    port:     initialSmtp.port     ?? 587,
    username: initialSmtp.username ?? '',
    password: initialSmtp.password ?? '',
    from:     initialSmtp.from     ?? '',
  })
  const [requireVerif, setRequireVerif] = useState(Boolean(verifSetting?.value))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  const initialForm = {
    host: initialSmtp.host ?? '', port: initialSmtp.port ?? 587,
    username: initialSmtp.username ?? '', password: initialSmtp.password ?? '',
    from: initialSmtp.from ?? '',
  }
  const initialVerif = Boolean(verifSetting?.value)
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm) || requireVerif !== initialVerif

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false) }

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      const emailValue = { ...initialSmtp, host: form.host, port: Number(form.port), username: form.username, password: form.password, from: form.from }
      await client.admin.updateSetting({ settingId: 'emailServer', value: emailValue })
      onSaved('emailServer', emailValue)
      await client.admin.updateSetting({ settingId: 'requireEmailVerification', value: requireVerif })
      onSaved('requireEmailVerification', requireVerif)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.email')} description={t('admin.settings.email.desc')} />
      <FieldRow label={t('admin.settings.email.smtpHost')}>
        <TextInput value={form.host} onChange={(v) => set('host', v)} placeholder="smtp.example.com" disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.email.smtpPort')}>
        <NumberInput value={form.port} onChange={(v) => set('port', v)} min={1} max={65535} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.email.username')}>
        <TextInput value={form.username} onChange={(v) => set('username', v)} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.email.password')}>
        <PasswordInput value={form.password} onChange={(v) => set('password', v)} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.email.fromAddress')}
        description={t('admin.settings.email.fromDesc')}>
        <TextInput value={form.from} onChange={(v) => set('from', v)} placeholder={form.username || 'noreply@example.com'} disabled={saving} />
      </FieldRow>
      <FieldRow label={t('admin.settings.email.requireVerif')}
        description={t('admin.settings.email.requireVerifDesc')}>
        <Toggle checked={requireVerif} onChange={(v) => { setRequireVerif(v); setSaved(false) }} disabled={saving}
          label={requireVerif ? t('admin.settings.email.required') : t('admin.settings.email.notRequired')} />
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
    </div>
  )
}

// ── Flag options editor ────────────────────────────────────────────────────

function FlagOptionsEditor({ setting, client, onSaved }) {
  const { t } = useTranslation()
  const newKey = () => globalThis.crypto?.randomUUID?.() ?? `new-${Math.random()}`

  const toItems = (val) => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return []
    return Object.entries(val).map(([slug, v]) => ({
      _key: newKey(),
      _slugManual: true,
      slug,
      label:       v?.label       ?? '',
      description: v?.description ?? '',
    }))
  }

  const toValue = (items) =>
    Object.fromEntries(
      items
        .filter((i) => i.slug.trim())
        .map(({ slug, label, description }) => [slug.trim(), { label: label.trim(), description: description.trim() }])
    )

  const initial = toItems(setting?.value)
  const [items,  setItems]  = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved,  setSaved]  = useState(false)
  const [error,  setError]  = useState(null)

  const dirty = JSON.stringify(toValue(items)) !== JSON.stringify(setting?.value ?? {})

  const update = (key, field, val) => setItems((p) => p.map((i) => {
    if (i._key !== key) return i
    const next = { ...i, [field]: val }
    if (field === 'label' && !i._slugManual) {
      next.slug = val.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    }
    if (field === 'slug') next._slugManual = true
    return next
  }))

  const move = (key, d) => setItems((p) => {
    const idx = p.findIndex((i) => i._key === key)
    const j = idx + d
    if (j < 0 || j >= p.length) return p
    const n = [...p]; [n[idx], n[j]] = [n[j], n[idx]]; return n
  })

  const remove = (key) => setItems((p) => p.filter((i) => i._key !== key))

  const add = () => setItems((p) => [
    ...p,
    { _key: newKey(), _slugManual: false, slug: '', label: '', description: '' },
  ])

  const save = async () => {
    const slugs = items.map((i) => i.slug.trim())
    const empty = slugs.some((s) => !s)
    if (empty) { setError(t('admin.settings.flags.needSlug')); return }
    const dupes = slugs.filter((s, i) => slugs.indexOf(s) !== i)
    if (dupes.length) { setError(t('admin.settings.flags.dupes', { list: dupes.join(', ') })); return }

    setSaving(true); setError(null); setSaved(false)
    try {
      const value = toValue(items)
      await client.admin.updateSetting({ settingId: setting.name, value })
      onSaved(setting.name, value)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && (
        <p className="font-ui text-xs text-base-content/40 uppercase tracking-widest">{t('admin.settings.flags.noCategories')}</p>
      )}

      <ul className="flex flex-col gap-3">
        {items.map((item, i) => (
          <li key={item._key} className="border border-base-300 bg-base-100 p-3 flex flex-col gap-2">
            {/* Slug + Label row */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-ui text-xs uppercase tracking-widest text-base-content/40 w-10 text-end">{i + 1}</span>
                <input
                  type="text"
                  value={item.slug}
                  onChange={(e) => update(item._key, 'slug', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder={t('admin.settings.flags.slugPlaceholder')}
                  disabled={saving}
                  title={t('admin.settings.flags.slugTitle')}
                  aria-label={t('admin.settings.flags.slugTitle')}
                  className="border border-base-300 focus:border-primary bg-base-200 px-2 py-1 font-mono text-xs outline-none w-32 disabled:opacity-50"
                />
              </div>
              <input
                type="text"
                value={item.label}
                onChange={(e) => update(item._key, 'label', e.target.value)}
                placeholder={t('admin.settings.flags.displayName')}
                aria-label={t('admin.settings.flags.displayName')}
                disabled={saving}
                className="border border-base-300 focus:border-primary bg-base-100 px-2 py-1 font-ui text-sm outline-none flex-1 min-w-32 disabled:opacity-50"
              />
              <div className="flex gap-0.5 shrink-0">
                <button type="button" onClick={() => move(item._key, -1)} disabled={saving || i === 0} aria-label={t('admin.moveUp')}
                  className="p-1 text-base-content/40 hover:text-base-content disabled:opacity-20"><ArrowUp size={14} aria-hidden="true" /></button>
                <button type="button" onClick={() => move(item._key, 1)} disabled={saving || i === items.length - 1} aria-label={t('admin.moveDown')}
                  className="p-1 text-base-content/40 hover:text-base-content disabled:opacity-20"><ArrowDown size={14} aria-hidden="true" /></button>
                <button type="button" onClick={() => remove(item._key)} disabled={saving} aria-label={t('common.delete')}
                  className="p-1 text-base-content/40 hover:text-error disabled:opacity-20"><Trash2 size={14} aria-hidden="true" /></button>
              </div>
            </div>
            {/* Description */}
            <textarea
              value={item.description}
              onChange={(e) => update(item._key, 'description', e.target.value)}
              placeholder={t('admin.settings.flags.descPlaceholder')}
              aria-label={t('admin.settings.flags.descPlaceholder')}
              rows={2}
              disabled={saving}
              className="border border-base-300 focus:border-primary bg-base-100 px-2 py-1.5 font-reading text-sm outline-none w-full resize-y disabled:opacity-50"
            />
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={add} disabled={saving}
          className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest border border-base-300 hover:border-primary text-base-content/60 hover:text-base-content disabled:opacity-40 transition-colors">
          <Plus size={13} aria-hidden="true" /> {t('admin.settings.flags.addCategory')}
        </button>
        <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
      </div>
    </div>
  )
}

function ModerationSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const get = (name) => settings.find((s) => s.name === name)
  const rulesSetting   = get('rules')
  const flagSetting    = get('flagOptions')

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.moderation')} description={t('admin.settings.moderation.desc')} />

      {rulesSetting && (
        <div className="mb-10">
          <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.moderation.communityRules')}</h3>
          <p className="font-ui text-sm text-base-content/50 mb-4">
            {t('admin.settings.moderation.communityRulesDesc')}
          </p>
          <RulesEditor setting={rulesSetting} client={client} onSaved={onSaved} />
        </div>
      )}

      {flagSetting && (
        <div className="py-8 border-t-2 border-base-300">
          <h3 className="font-display text-xl tracking-wide mb-1">{t('admin.settings.moderation.reportCategories')}</h3>
          <p className="font-ui text-sm text-base-content/50 mb-4">
            {t('admin.settings.moderation.reportCategoriesDesc')}
          </p>
          <FlagOptionsEditor setting={flagSetting} client={client} onSaved={onSaved} />
        </div>
      )}
    </div>
  )
}

function ContentSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const setting = settings.find((s) => s.name === 'maxUploadSize')
  const [maxUpload, setMaxUpload] = useState(setting?.value ?? 100)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const dirty = maxUpload !== (setting?.value ?? 100)

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await client.admin.updateSetting({ settingId: 'maxUploadSize', value: maxUpload })
      onSaved('maxUploadSize', maxUpload)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.content')} description={t('admin.settings.content.desc')} />
      <FieldRow label={t('admin.settings.content.maxUpload')} description={t('admin.settings.content.maxUploadDesc')}>
        <div className="flex items-center gap-3">
          <NumberInput value={maxUpload} onChange={(v) => { setMaxUpload(v); setSaved(false) }} min={1} max={2048} disabled={saving} />
          <span className="font-ui text-sm text-base-content/50">{t('admin.settings.content.mb')}</span>
        </div>
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
    </div>
  )
}

function MediaSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const get = (name) => settings.find((s) => s.name === name)
  const processorSetting  = get('mediaProcessor')
  const urlSetting        = get('mediaProcessorUrl')
  const secretSetting     = get('mediaProcessorSecret')

  const [processor, setProcessor] = useState(processorSetting?.value ?? 'local')
  const [url,       setUrl]       = useState(urlSetting?.value ?? '')
  const [secret,    setSecret]    = useState(secretSetting?.value ?? '')
  const [saving,    setSaving]    = useState(false)
  const [saved,     setSaved]     = useState(false)
  const [error,     setError]     = useState(null)

  const dirty =
    processor !== (processorSetting?.value ?? 'local') ||
    url       !== (urlSetting?.value ?? '') ||
    secret    !== (secretSetting?.value ?? '')

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await Promise.all([
        client.admin.updateSetting({ settingId: 'mediaProcessor', value: processor }),
        client.admin.updateSetting({ settingId: 'mediaProcessorUrl', value: url }),
        ...(secret ? [client.admin.updateSetting({ settingId: 'mediaProcessorSecret', value: secret })] : []),
      ])
      onSaved('mediaProcessor', processor)
      onSaved('mediaProcessorUrl', url)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.media')} description={t('admin.settings.media.desc')} />

      <div className="flex flex-col gap-6 max-w-xl">
        <FieldRow label={t('admin.settings.media.processor')} description={t('admin.settings.media.processorHint')}>
          <FieldIdContext.Consumer>{(fieldId) => (
          <select
            id={fieldId}
            value={processor}
            onChange={(e) => { setProcessor(e.target.value); setSaved(false) }}
            disabled={saving}
            className="w-full px-0 py-2 bg-transparent border-b-2 border-base-300 focus:border-primary outline-none font-ui text-sm text-base-content disabled:opacity-50"
          >
            <option value="local">{t('admin.settings.media.local')}</option>
            <option value="remote">{t('admin.settings.media.remote')}</option>
          </select>
          )}</FieldIdContext.Consumer>
        </FieldRow>

        {processor === 'remote' && (
          <>
            <FieldRow label={t('admin.settings.media.processorUrl')} description={t('admin.settings.media.processorUrlHint')}>
              <TextInput value={url} onChange={(v) => { setUrl(v); setSaved(false) }}
                placeholder="https://media.example.com" disabled={saving} type="url" />
            </FieldRow>
            <FieldRow label={t('admin.settings.media.processorSecret')} description={t('admin.settings.media.processorSecretHint')}>
              <PasswordInput value={secret} onChange={(v) => { setSecret(v); setSaved(false) }}
                placeholder={t('admin.settings.media.keepSecret')} disabled={saving} />
            </FieldRow>
          </>
        )}

        <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
      </div>
    </div>
  )
}

function IntegrationsSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const setting = settings.find((s) => s.name === 'geocodingUrl')
  const [url, setUrl] = useState(setting?.value ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const dirty = url !== (setting?.value ?? '')

  const save = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await client.admin.updateSetting({ settingId: 'geocodingUrl', value: url })
      onSaved('geocodingUrl', url)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.integrations')} description={t('admin.settings.integrations.desc')} />
      <FieldRow label={t('admin.settings.integrations.geocoding')}
        description={t('admin.settings.integrations.geocodingDesc')}>
        <TextInput type="url" value={url} onChange={(v) => { setUrl(v); setSaved(false) }} disabled={saving} />
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={save} dirty={dirty} />
    </div>
  )
}

function MaintenanceSection({ settings, client, onSaved }) {
  const { t } = useTranslation()
  const setting = settings.find((s) => s.name === 'gcRetentionDays')
  const [days, setDays] = useState(setting?.value ?? 30)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const dirty = days !== (setting?.value ?? 30)

  const saveGc = async () => {
    setSaving(true); setError(null); setSaved(false)
    try {
      await client.admin.updateSetting({ settingId: 'gcRetentionDays', value: days })
      onSaved('gcRetentionDays', days)
      setSaved(true)
    } catch (err) {
      setError(err?.message || t('admin.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SectionHeading title={t('admin.settings.tabs.maintenance')} description={t('admin.settings.maintenance.desc')} />
      <FieldRow label={t('admin.settings.maintenance.retention')}
        description={t('admin.settings.maintenance.retentionDesc')}>
        <div className="flex items-center gap-3">
          <NumberInput value={days} onChange={(v) => { setDays(v); setSaved(false) }} min={1} max={365} disabled={saving} />
          <span className="font-ui text-sm text-base-content/50">{t('admin.settings.maintenance.days')}</span>
        </div>
      </FieldRow>
      <SaveBar saving={saving} saved={saved} error={error} onSave={saveGc} dirty={dirty} />

      <div className="mt-10 pt-8 border-t-2 border-base-300">
        <BackupSection client={client} />
      </div>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────

const SECTION_MAP = {
  general:      GeneralSection,
  appearance:   AppearanceSection,
  users: UsersSection,
  email:        EmailSection,
  moderation:   ModerationSection,
  content:      ContentSection,
  media:        MediaSection,
  integrations: IntegrationsSection,
  maintenance:  MaintenanceSection,
}

export default function AdminSettingsPage() {
  const { t } = useTranslation()
  const client = useClient()
  const [settings, setSettings] = useState([])
  const [loading, setLoading] = useState(true)
  const [denied, setDenied] = useState(false)
  const tab = useHashTab('general')

  useEffect(() => {
    if (!client) return
    client.admin.getSettings()
      .then((res) => setSettings(res?.settings ?? []))
      .catch((err) => {
        if (err?.status === 403 || err?.statusCode === 403) setDenied(true)
      })
      .finally(() => setLoading(false))
  }, [client])

  const handleSaved = (name, value) => {
    setSettings((prev) => prev.map((s) => s.name === name ? { ...s, value } : s))
  }

  if (denied) return (
    <div className="py-16 text-center">
      <p className="font-display text-3xl tracking-wide">{t('admin.accessDenied')}</p>
    </div>
  )

  const ActiveSection = SECTION_MAP[tab]

  return (
    <div>
      <div className="flex items-baseline justify-between border-b-2 border-base-300 pb-4">
        <h1 className="font-display text-5xl tracking-wide">{t('admin.settings.title')}</h1>
      </div>

      <nav className="flex gap-0 border-b border-base-300 mb-8 overflow-x-auto" aria-label={t('admin.settings.tabsLabel')}>
        {TABS.map((id) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={tab === id ? 'page' : undefined}
            className={`px-4 py-3 font-ui text-xs uppercase tracking-widest whitespace-nowrap transition-colors border-b-2 -mb-px ${
              tab === id
                ? 'border-primary text-base-content'
                : 'border-transparent text-base-content/50 hover:text-base-content'
            }`}
          >
            {t(`admin.settings.tabs.${id}`)}
          </a>
        ))}
      </nav>

      {loading ? (
        <Spinner centered />
      ) : (
        <ActiveSection key={tab} settings={settings} client={client} onSaved={handleSaved} />
      )}
    </div>
  )
}
