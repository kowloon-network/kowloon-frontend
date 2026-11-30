import { useTranslation } from 'react-i18next'
import { Trash2, Flame, RotateCcw, X } from 'lucide-react'

export default function BatchActionBar({ count, filter, onSoftDelete, onHardDelete, onRestore, onClear, busy }) {
  const { t } = useTranslation()
  if (count === 0) return null

  // A handler left out hides its button (moderators can't delete content).
  const canDelete = filter !== 'deleted' && !!onSoftDelete
  const canRestore = filter === 'deleted'

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-secondary text-secondary-content mb-4">
      <span className="font-ui text-xs uppercase tracking-widest font-bold" role="status">
        {t('adminContent.batch.selected', { count })}
      </span>
      <div className="flex gap-0 ml-2">
        {canDelete && (
          <button
            onClick={onSoftDelete}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest bg-secondary-content/10 hover:bg-secondary-content/20 transition-colors disabled:opacity-40"
            title={t('adminContent.batch.softDeleteTitle')}
          >
            <Trash2 size={12} aria-hidden="true" /> {t('common.delete')}
          </button>
        )}
        {onHardDelete && (
        <button
          onClick={onHardDelete}
          disabled={busy}
          className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest bg-error/20 hover:bg-error/30 text-error-content transition-colors disabled:opacity-40"
          title={t('adminContent.batch.hardDeleteTitle')}
        >
          <Flame size={12} aria-hidden="true" /> {t('adminContent.batch.hardDelete')}
        </button>
        )}
        {canRestore && (
          <button
            onClick={onRestore}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-1.5 font-ui text-xs uppercase tracking-widest bg-secondary-content/10 hover:bg-secondary-content/20 transition-colors disabled:opacity-40"
          >
            <RotateCcw size={12} aria-hidden="true" /> {t('adminContent.restore')}
          </button>
        )}
      </div>
      <button
        onClick={onClear}
        className="ml-auto p-1 opacity-60 hover:opacity-100 transition-opacity"
        title={t('adminContent.batch.clearSelection')}
        aria-label={t('adminContent.batch.clearSelection')}
      >
        <X size={14} />
      </button>
    </div>
  )
}
