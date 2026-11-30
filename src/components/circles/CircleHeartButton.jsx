// CircleHeartButton -- heart a circle (a React on the circle), tap again to take
// it back (an empty emoji clears the reaction). Seeded from the circle's
// `userReacted` / `reactCount`. Mirrors the mobile CircleHeartButton; same
// toggle as the heart on CirclePage.

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Heart } from 'lucide-react'
import { useClient } from '../../hooks/useClient'
import { toast } from '../../app/toast'

export default function CircleHeartButton({ circle }) {
  const { t } = useTranslation()
  const client = useClient()
  const [reacted, setReacted] = useState(!!circle?.userReacted)
  const [count, setCount] = useState(circle?.reactCount ?? 0)
  const [busy, setBusy] = useState(false)

  const toggle = async (e) => {
    e?.stopPropagation?.()
    if (busy || !client || !circle?.id) return
    setBusy(true)
    try {
      if (reacted) {
        await client.activities.react({ postId: circle.id, emoji: '' })
        setReacted(false)
        setCount((n) => Math.max(0, n - 1))
      } else {
        await client.activities.react({ postId: circle.id, emoji: '❤️', name: 'heart' })
        setReacted(true)
        setCount((n) => n + 1)
      }
    } catch (err) {
      toast.error(t('circle.didntWork'), { detail: err?.message })
    }
    setBusy(false)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={reacted}
      aria-label={count > 0 ? t('circle.a11y.heartWithCount', { count }) : t('circle.heart')}
      className={`flex items-center gap-1.5 px-2 py-1.5 font-ui text-xs transition-colors ${
        reacted ? 'text-error' : 'text-base-content/50 hover:text-base-content'
      }`}
    >
      <Heart size={16} strokeWidth={1.9} className={reacted ? 'fill-current' : ''} aria-hidden="true" />
      {count > 0 && <span aria-hidden="true">{count}</span>}
    </button>
  )
}
