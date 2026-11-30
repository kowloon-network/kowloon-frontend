// Plain helpers for moderation reports (Flags), shared by the dashboard,
// Moderation list and report page. Components live in reports.jsx.

import i18n from 'i18next'

export function fmtDate(d) {
  if (!d) return '--'
  return new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

// Flag.reason is an object ({code, label, description, details?}), never a
// plain string.
export function reasonLabel(reason, fallback = '--') {
  if (!reason) return fallback
  if (typeof reason === 'string') return reason
  return reason.label || reason.description || reason.code || fallback
}

// Where the reported thing lives on the site.
export function targetPath(flag) {
  if (!flag?.target) return null
  const id = flag.target
  if (id.startsWith('post:') || id.startsWith('reply:')) return `/posts/${encodeURIComponent(id)}`
  if (id.startsWith('group:')) return `/groups/${encodeURIComponent(id)}`
  if (id.startsWith('circle:')) return `/circles/${encodeURIComponent(id)}`
  if (id.startsWith('page:')) return `/pages/${encodeURIComponent(id)}`
  if (id.startsWith('@')) return `/users/${encodeURIComponent(id)}`
  return null
}

export function reportPath(flag) {
  return `/admin/moderation/${encodeURIComponent(flag.id)}`
}

// What a person would call the reported thing: its title, else an excerpt,
// else its bare ID.
export function targetLabel(flag) {
  const t = flag?.targetSummary
  if (t?.title) return t.title
  if (t?.excerpt) return t.excerpt
  if (t && t.exists === false) return i18n.t('admin.reports.itemGone')
  return flag?.target ?? '--'
}

export function personName(person, fallbackId) {
  return person?.name || person?.id || fallbackId || '--'
}

const KNOWN_TYPES = new Set(['Reply', 'Post', 'Page', 'Bookmark', 'Group', 'Circle', 'User'])

// What the reported thing is called ("Post", "Account"); unknown types show
// as the server sends them.
export function typeLabel(type) {
  if (KNOWN_TYPES.has(type)) return i18n.t(`admin.reports.types.${type}`)
  return type || i18n.t('admin.reports.item')
}

// The same in lower case, for use mid-sentence ("Remove this post?").
export function typeLower(type) {
  if (KNOWN_TYPES.has(type)) return i18n.t(`admin.reports.typesLower.${type}`)
  return type ? type.toLowerCase() : i18n.t('admin.reports.typesLower.Item')
}
