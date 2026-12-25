// PostMeta — author avatar, name, handle (left) + post-type label and compact
// timestamp (right), matching the mobile app's card header.
// Props: post object

import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import UserAvatar from '../ui/UserAvatar'
import Timestamp from '../ui/Timestamp'
import { POST_TYPES } from '../../lib/postTypes'
import { useGroupPage } from '../groups/GroupPageContext'

const TIMESTAMP_LINK_TYPES = ['Note', 'Article', 'Media', 'Link', 'Event']

export default function PostMeta({ post }) {
  const { t } = useTranslation()
  const author = post?.actor
  const userUrl = author?.id ? `/users/${encodeURIComponent(author.id)}` : null
  const timestampTo = TIMESTAMP_LINK_TYPES.includes(post?.type) && post?.id
    ? `/posts/${encodeURIComponent(post.id)}`
    : null
  const typeMeta = POST_TYPES[post?.type]
  // A group post outside its own group page says which group it's from.
  const groupPage = useGroupPage()
  const group = post?.group?.id && post.group.id !== groupPage?.groupId ? post.group : null

  return (
    <div className="flex flex-col gap-2">
    {group && (
      <Link
        to={`/groups/${encodeURIComponent(group.id)}`}
        dir="auto"
        className="self-start font-ui text-[11px] uppercase tracking-[0.16em] text-base-content/60 hover:text-primary transition-colors"
      >
        {t('group.inGroup', { name: group.name || t('group.group') })}
      </Link>
    )}
    <div className="flex items-center gap-3">
      {userUrl
        ? <Link to={userUrl}><UserAvatar user={author} size="md" /></Link>
        : <UserAvatar user={author} size="md" />
      }
      <div className="flex flex-col min-w-0 flex-1 leading-[1.05]">
        {userUrl
          ? <Link dir="auto" to={userUrl} className="font-ui text-base font-medium text-base-content truncate !leading-[1.05] hover:text-primary transition-colors">
              {author?.name ?? author?.id}
            </Link>
          : <span dir="auto" className="font-ui text-base font-medium text-base-content truncate !leading-[1.05]">
              {author?.name ?? author?.id}
            </span>
        }
        {userUrl
          ? <Link dir="auto" to={userUrl} className="font-ui text-xs text-base-content/55 dark:text-base-content/70 !leading-[1.05] truncate hover:text-primary transition-colors mt-1">
              {author?.id}
            </Link>
          : <span dir="auto" className="font-ui text-xs text-base-content/55 dark:text-base-content/70 !leading-[1.05] truncate mt-1">
              {author?.id}
            </span>
        }
      </div>
      {/* Type label + compact time — right column, matching the app */}
      <div className="flex flex-col items-end shrink-0 ms-2">
        {typeMeta && (
          <span
            className="font-ui text-[10px] uppercase tracking-[0.16em] leading-none"
            style={{ color: typeMeta.color }}
          >
            {t(`postTypes.${post.type}`, { defaultValue: typeMeta.label })}
          </span>
        )}
        <Timestamp
          date={post?.published ?? post?.publishedAt ?? post?.createdAt}
          to={timestampTo}
          className="font-ui text-xs text-base-content/55 dark:text-base-content/70 leading-none mt-1"
        />
      </div>
    </div>
    </div>
  )
}
