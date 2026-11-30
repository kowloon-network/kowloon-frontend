// AdminCircleEditPage -- /admin/circles/new and /admin/circles/:id/edit.

import { useState, useEffect } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useClient } from '../../hooks/useClient'
import Spinner from '../../components/ui/Spinner'
import { AdminFormShell } from '../../components/admin/AdminPageHeader'
import CircleForm from '../../components/admin/forms/CircleForm'

export default function AdminCircleEditPage() {
  const { id } = useParams()
  const isEdit = !!id
  const client = useClient()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [circle, setCircle] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!client || !isEdit) return
    client.admin.getCircle({ circleId: id })
      .then((res) => setCircle(res?.circle ?? null))
      .catch((err) => setError(err?.message || t('adminContent.circles.couldNotLoadOne')))
      .finally(() => setLoading(false))
  }, [client, id, isEdit, t])

  const done = () => navigate('/admin/circles')
  // A new circle is empty: go straight to its page to add members.
  const saved = (c) => (!isEdit && c?.id ? navigate(`/circles/${encodeURIComponent(c.id)}`) : done())

  return (
    <AdminFormShell backTo="/admin/circles" backLabel={t('adminContent.circles.title')} title={isEdit ? t('adminContent.circles.editCircle') : t('adminContent.circles.newCircle')}>
      {loading ? <Spinner centered /> : error || (isEdit && !circle) ? (
        <p className="font-ui text-sm text-error">{error || t('adminContent.circles.notFound')}</p>
      ) : (
        <>
          {isEdit && (
            <p className="font-ui text-sm text-base-content/60 mb-6">
              <Trans
                i18nKey="adminContent.circles.membersLink"
                count={circle.memberCount ?? circle.members?.length ?? 0}
                components={{
                  link: <Link to={`/circles/${encodeURIComponent(circle.id)}`} className="text-primary hover:underline" />,
                }}
              />
            </p>
          )}
          <CircleForm initial={circle ?? undefined} onSave={saved} onCancel={done} />
        </>
      )}
    </AdminFormShell>
  )
}
