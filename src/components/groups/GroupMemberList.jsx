// GroupMemberList -- a group's members with role badges (Owner / Admin /
// Moderator) and, for the group's staff, a per-member moderation menu.
// The menu shows ONLY the actions the server says this viewer may take
// (`member.actions` from GET /groups/:id/members; the rules live in the
// server's methods/groups/moderation.js). Same actions and wording as the
// app's GroupMemberSheet. Remove and Block ask first; the person is never told.
//
// Props: members, groupId, viewerId, onChanged (reload after an action)

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, MoreHorizontal, ShieldCheck, ShieldHalf, ShieldOff, UserMinus } from 'lucide-react'
import { useClient } from '../../hooks/useClient'
import { toast } from '../../app/toast'
import sizedUrl from '../../lib/sizedUrl'

const ICONS = {
  makeAdmin: ShieldCheck,
  makeModerator: ShieldHalf,
  makeMember: ShieldOff,
  remove: UserMinus,
  block: Ban,
}

export function runGroupAction(client, { action, groupId, userId }) {
  const a = client.activities
  switch (action) {
    case 'makeAdmin': return a.setGroupRole({ groupId, userId, role: 'admin' })
    case 'makeModerator': return a.setGroupRole({ groupId, userId, role: 'moderator' })
    case 'makeMember': return a.setGroupRole({ groupId, userId, role: 'member' })
    case 'remove': return a.removeGroupMember({ groupId, userId })
    case 'block': return a.blockFromGroup({ groupId, userId })
    case 'unblock': return a.unblockFromGroup({ groupId, userId })
    default: return Promise.reject(new Error(`Unknown action ${action}`))
  }
}

function MemberMenu({ member, groupId, viewerId, onChanged }) {
  const { t } = useTranslation()
  const client = useClient()
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const name = member.name ?? member.id
  const self = member.id === viewerId

  const label = (action) =>
    self && action === 'makeMember' ? t('group.mod.stepDown') : t(`group.mod.${action}`)

  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    // Focus the first item; arrow keys move, Escape closes.
    menuRef.current?.querySelector('[role="menuitem"]')?.focus()
    const onClick = (e) => {
      if (menuRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close() ; return }
      if (e.key === 'Tab') { setOpen(false); return }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      const items = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])]
      if (!items.length) return
      e.preventDefault()
      const i = items.indexOf(document.activeElement)
      const next =
        e.key === 'Home' ? 0
        : e.key === 'End' ? items.length - 1
        : e.key === 'ArrowDown' ? (i + 1) % items.length
        : (i - 1 + items.length) % items.length
      items[next].focus()
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const choose = async (action) => {
    close()
    const confirmText =
      action === 'remove' ? `${t('group.mod.removeTitle', { name })}\n\n${t('group.mod.removeBody')}`
      : action === 'block' ? `${t('group.mod.blockTitle', { name })}\n\n${t('group.mod.blockBody')}`
      : self && action === 'makeMember' ? `${t('group.mod.stepDownTitle')}\n\n${t('group.mod.stepDownBody')}`
      : null
    if (confirmText && !window.confirm(confirmText)) return
    try {
      await runGroupAction(client, { action, groupId, userId: member.id })
      toast.success(
        self && action === 'makeMember' ? t('group.mod.done.stepDown') : t(`group.mod.done.${action}`, { name })
      )
      onChanged?.()
    } catch (e) {
      toast.error(t('group.mod.failed'), { detail: e?.message })
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) setAnchor(triggerRef.current?.getBoundingClientRect() ?? null)
          setOpen((v) => !v)
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('group.a11y.memberActions', { name })}
        title={t('group.a11y.memberActions', { name })}
        className="shrink-0 p-1.5 text-base-content/50 hover:text-base-content transition-colors"
      >
        <MoreHorizontal size={18} />
      </button>
      {open && anchor && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={t('group.mod.menuTitle', { name })}
          className="fixed z-[200] min-w-52 bg-base-100 border-2 border-base-300 shadow-lg flex flex-col"
          style={{
            top: anchor.bottom + 4,
            left: Math.max(8, Math.min(anchor.right - 208, window.innerWidth - 216)),
          }}
        >
          {member.actions.map((action) => {
            const Icon = ICONS[action] || ShieldOff
            const danger = action === 'remove' || action === 'block'
            return (
              <button
                key={action}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => choose(action)}
                className={`flex items-center gap-3 px-4 py-2.5 text-start font-ui text-xs uppercase tracking-widest transition-colors hover:bg-base-200 focus:bg-base-200 focus:outline-none ${danger ? 'text-error' : 'text-base-content'}`}
              >
                <Icon size={14} aria-hidden="true" className={danger ? 'text-error' : 'text-base-content/50'} />
                {label(action)}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </>
  )
}

export default function GroupMemberList({ members = [], groupId, viewerId, onChanged }) {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-col gap-0 border-t border-base-300">
      {members.map((member) => {
        const name = member.name ?? member.displayName ?? member.id
        const role = member.role && member.role !== 'member' ? t(`group.role.${member.role}`) : null
        const icon = member.icon || member.profile?.icon
        return (
          <li key={member.id} className="flex items-center gap-2 border-b border-base-300">
            <Link
              to={`/users/${encodeURIComponent(member.id)}`}
              aria-label={role
                ? t('group.a11y.openMemberWithRole', { name, role })
                : t('group.a11y.openMember', { name })}
              className="flex flex-1 items-center gap-3 py-3 hover:bg-base-200 px-2 -ms-2 transition-colors min-w-0"
            >
              <div className="w-8 h-8 shrink-0 rounded-full overflow-hidden bg-primary">
                {icon
                  ? <img loading="lazy" src={sizedUrl(icon, 200)} alt="" className="w-full h-full object-cover" />
                  : null}
              </div>
              <div className="flex flex-col gap-0 min-w-0">
                <span dir="auto" className="font-ui text-sm font-bold text-base-content leading-tight">{name}</span>
                <span dir="auto" className="font-ui text-xs uppercase tracking-widest text-base-content/50 truncate">{member.id}</span>
              </div>
              {role && (
                <span className="ms-auto font-ui text-xs uppercase tracking-widest text-base-content/40 shrink-0">
                  {role}
                </span>
              )}
            </Link>
            {member.actions?.length > 0 && (
              <MemberMenu member={member} groupId={groupId} viewerId={viewerId} onChanged={onChanged} />
            )}
          </li>
        )
      })}
    </ul>
  )
}
