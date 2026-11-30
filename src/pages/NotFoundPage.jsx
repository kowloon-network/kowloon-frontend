// Shown for any address the router doesn't know (the catch-all route in
// app/router.jsx). Renders inside PublicLayout so the masthead and
// navigation are still there to get back from.
import { Link, useLocation } from 'react-router-dom'
import { useTranslation, Trans } from 'react-i18next'

export default function NotFoundPage() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <div className="flex flex-col items-center gap-5 py-20 text-center px-4">
      <p className="font-ui text-xs uppercase tracking-widest text-base-content/50">404</p>
      <h1 className="font-display text-3xl tracking-wide">
        {t('auth.notFound.title')}
      </h1>
      <p className="font-reading text-sm text-base-content/70 max-w-prose">
        <Trans
          i18nKey="auth.notFound.body"
          values={{ path: pathname }}
          components={{ path: <span className="font-ui break-all" /> }}
        />
      </p>
      <Link
        to="/"
        className="px-6 py-2.5 bg-primary text-primary-content font-ui text-xs uppercase tracking-widest hover:opacity-90"
      >
        {t('auth.notFound.home')}
      </Link>
    </div>
  )
}
