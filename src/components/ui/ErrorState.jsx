// ErrorState — error display with optional retry action.
// Props: message (string), onRetry (optional fn)
//
// Retry wording is "Retry" (kowloon-design/components/StateFeedback.md),
// not "Try again" -- shorter, and matches mobile's existing wording once
// mobile's own error state moves to this chrome-label register.

import { useTranslation } from 'react-i18next'

export default function ErrorState({ message, onRetry }) {
  const { t } = useTranslation()
  message = message ?? t('common.somethingWrong')
  return (
    <div role="alert" aria-live="assertive" className="flex flex-col items-center gap-4 py-16 text-center border-l-4 border-error pl-6">
      <p className="font-ui text-sm uppercase tracking-widest text-error">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="font-ui text-xs uppercase tracking-widest text-base-content/60 hover:text-base-content underline"
        >
          {t('feed.retry')}
        </button>
      )}
    </div>
  )
}
