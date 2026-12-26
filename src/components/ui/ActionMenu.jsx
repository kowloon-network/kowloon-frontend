// ActionMenu -- a button that opens a small dropdown of actions, portalled to
// <body> so overflow-hidden parents can't clip it. Same look as the post
// "More options" menu. Items: { key, Icon, label, onClick | to, danger,
// badge } or { key, sep: true }.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'

const MENU_WIDTH = 224

export default function ActionMenu({ items, children, ariaLabel, className = '' }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [rect, setRect] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    // Focus the first item so keyboard users land inside the menu.
    menuRef.current?.querySelector('[role=menuitem]')?.focus()
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const visible = items.filter(Boolean)
  if (!visible.some((i) => !i.sep)) return null

  const toggle = () => {
    if (!open) setRect(triggerRef.current?.getBoundingClientRect() ?? null)
    setOpen((v) => !v)
  }

  const choose = (item) => {
    setOpen(false)
    if (item.to) navigate(item.to)
    else item.onClick?.()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={className}
      >
        {children}
      </button>
      {open && rect && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-[200] bg-base-100 border-2 border-base-300 shadow-lg flex flex-col"
          style={{
            width: MENU_WIDTH,
            top: rect.bottom + 4,
            left: Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8)),
          }}
        >
          {visible.map((item) =>
            item.sep ? (
              <div key={item.key} className="border-t border-base-300" />
            ) : (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                onClick={() => choose(item)}
                disabled={item.disabled}
                className={`flex items-center gap-3 px-4 py-2.5 text-start font-ui text-xs uppercase tracking-widest transition-colors hover:bg-base-200 focus:bg-base-200 outline-none disabled:opacity-40 ${item.danger ? 'text-error' : 'text-base-content'}`}
              >
                <item.Icon size={14} className={item.danger ? 'text-error' : 'text-base-content/50'} />
                <span className="flex-1">{item.label}</span>
                {item.badge ? (
                  <span className="min-w-5 h-5 px-1.5 flex items-center justify-center bg-header text-header-content text-[11px] font-bold tracking-normal">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ),
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
