// EventCard — event-specific post layout.
// Calendar tear-off block (month + day) beside title, location prominent below.
// Used by PostCard whenever post.type === 'Event'.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import PostMeta from './PostMeta'
import { ContentWarningGate, HiddenLine, SensitiveMedia } from './ContentWarning'
import { useContentWarning, useHiddenCard } from '../../hooks/useContentWarning'
import PostToolbar from './PostToolbar'
import VisibilityIcon from '../ui/VisibilityIcon'
import { POST_TYPES } from '../../lib/postTypes'
import SafeHtml from '../ui/SafeHtml'
import { HeaderImage } from './PostImages'

const EVENT_COLOR = POST_TYPES['Event']?.color ?? '#cc272e'

function formatStartTime(start) {
  if (!start) return null
  return new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
}

function CalendarBlock({ date }) {
  const { i18n } = useTranslation()
  if (!date) return null
  const d = new Date(date)
  // Month and weekday names come from Intl in the app's language, so they
  // translate themselves ("SEP", "MON" in English).
  const lang  = i18n.language
  const month = d.toLocaleDateString(lang, { month: 'short' }).toLocaleUpperCase(lang)
  const day   = d.getDate()
  const dow   = d.toLocaleDateString(lang, { weekday: 'short' }).toLocaleUpperCase(lang)
  const full  = d.toLocaleDateString(lang, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  return (
    <div role="img" aria-label={full} className="flex flex-col shrink-0 w-14 border-2 border-base-300 overflow-hidden self-start">
      {/* Month strip */}
      <div
        className="flex items-center justify-center py-0.5"
        style={{ backgroundColor: EVENT_COLOR }}
      >
        <span className="font-ui text-[10px] font-bold uppercase tracking-widest text-white">{month}</span>
      </div>
      {/* Day number */}
      <div className="flex flex-col items-center justify-center py-1 bg-base-100">
        <span className="font-display text-3xl leading-none text-base-content">{day}</span>
        <span className="font-ui text-[9px] uppercase tracking-widest text-base-content/40 mt-0.5">{dow}</span>
      </div>
    </div>
  )
}

export default function EventCard({ post, showFull = false, onDeleted }) {
  const { t } = useTranslation()
  const startTime    = formatStartTime(post?.startTime)
  const locationName = post?.location?.name ?? null
  const isTruncated  = !showFull && !!post?.summary
  const body  = isTruncated ? post.summary : (post?.body ?? '')
  const image = post?.featuredImage ?? null
  const cw = useContentWarning(post)
  const hidden = useHiddenCard(post)
  const [mediaShown, setMediaShown] = useState(false)
  const postUrl = post?.id ? `/posts/${encodeURIComponent(post.id)}` : null

  const subheader = [startTime, locationName].filter(Boolean).join(' | ')

  if (hidden.hidden) {
    return (
      <article id={post?.id} data-post-id={post?.id} className="py-3 mb-4">
        <HiddenLine label={hidden.label} onShow={hidden.unhide} />
      </article>
    )
  }

  return (
    <article
      id={post?.id}
      data-post-id={post?.id}
      className="flex flex-col gap-3 py-5 mb-8"
    >
      <ContentWarningGate post={post} hideHandled header={<PostMeta post={post} />}>

      {/* Featured image */}
      {image && (
        <SensitiveMedia blur={cw.blurMedia && !mediaShown} onReveal={() => setMediaShown(true)}>
          <HeaderImage uri={image} info={post?.featuredImageInfo} />
        </SensitiveMedia>
      )}

      {/* Top row: calendar block + title + subheader */}
      <div className="flex gap-4 items-start">
        <CalendarBlock date={post?.startTime} />

        <div className="flex flex-col gap-1 min-w-0 flex-1">
          <Link
            to={`/posts/${encodeURIComponent(post?.id)}`}
            className="font-display text-4xl leading-tight tracking-wide text-base-content hover:text-primary transition-colors"
          >
            {post?.title ?? t('post.untitledEvent')}
          </Link>

          {subheader && (
            <p className="font-ui text-sm tracking-wide font-bold text-base-content">{subheader}</p>
          )}
        </div>
      </div>

      {/* Author */}
      <PostMeta post={post} />

      {/* Body (description) if present */}
      {body && (
        <>
          <SafeHtml
            html={body}
            className="font-reading text-base-content/80 leading-relaxed prose prose-sm max-w-none"
          />
          {isTruncated && postUrl && (
            <div className="flex justify-end mt-4">
              <Link
                to={postUrl}
                className="font-reading italic text-base-content/50 hover:text-primary transition-colors"
              >
                {t('post.continueReading')}
              </Link>
            </div>
          )}
        </>
      )}
      </ContentWarningGate>

      {/* Footer -- #65: PostTypeIcon removed, redundant with PostMeta's
          colored type label above; same fix as PostCard.jsx. */}
      <div className="flex items-center gap-3 pt-2">
        <VisibilityIcon visibility={post?.visibility} />
        <PostToolbar post={post} onDeleted={onDeleted} />
      </div>

    </article>
  )
}
