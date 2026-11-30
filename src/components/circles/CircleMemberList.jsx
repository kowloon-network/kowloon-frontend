// CircleMemberList — members of a circle. Owner view only.
// Props: members (array), loading, error

import UserAvatar from '../ui/UserAvatar'
import { useTranslation } from 'react-i18next'
import Spinner from '../ui/Spinner'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'

export default function CircleMemberList({ members = [], loading, error, onRetry }) {
  const { t } = useTranslation()
  if (loading) return <Spinner centered />
  if (error)   return <ErrorState message={error} onRetry={onRetry} />
  if (!members.length) return <EmptyState message={t('circle.noMembers')} />

  return (
    <div className="flex flex-col gap-3">
      {members.map((member) => (
        <div key={member.id} className="flex items-center gap-3 py-2 border-b border-base-300">
          <UserAvatar user={member} size="sm" />
          <div className="flex flex-col min-w-0">
            <span dir="auto" className="font-ui text-sm font-medium truncate">{member.name ?? member.displayName ?? member.username}</span>
            <span dir="auto" className="font-ui text-xs text-base-content/50 truncate">{member.id}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
