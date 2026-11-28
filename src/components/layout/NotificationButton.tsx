import { useState } from 'react'
import { Bell, Dumbbell, MessageSquare, Trophy } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useNotifications, useReadNotifications, useRespondWorkoutInvite } from '../../features/social/notifications'
import { ago } from '../../features/workouts/utils'
import Dialog from '../ui/Dialog'
import styles from './AppHeader.module.css'

const icons = { post: MessageSquare, challenge: Trophy, invite: Dumbbell, app: Bell }

export default function NotificationButton() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const query = useNotifications()
  const read = useReadNotifications()
  const respond = useRespondWorkoutInvite()
  const items = query.data ?? []
  const unread = items.filter((item) => !item.read_at).length
  const close = () => setOpen(false)

  function visit(to: string, id: string, isUnread: boolean) {
    if (isUnread) read.mutate(id)
    close()
    navigate(to)
  }

  return <>
    <button type="button" className={styles.notificationButton + ' ' + styles.iconBtn} aria-haspopup="dialog"
      aria-label={unread ? `Notificações (${unread} ${unread === 1 ? 'nova' : 'novas'})` : 'Notificações'} onClick={() => setOpen(true)}>
      <Bell size={20} />
      {unread > 0 && <span className={styles.unreadBadge} aria-hidden="true">{unread}</span>}
    </button>
    {open && <Dialog title="Notificações" onClose={close} busy={respond.isPending}>
      {unread > 0 && <button type="button" className={styles.notificationAction} disabled={read.isPending}
        onClick={() => read.mutate(undefined)}>Marcar todas como lidas</button>}
      {query.isPending && <p role="status">Carregando notificações…</p>}
      {query.isError && <p role="alert">Não foi possível carregar as notificações. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>}
      {query.isSuccess && !items.length && <p>Você ainda não tem notificações.</p>}
      <ul className={styles.notifications}>
        {items.map((item) => {
          const Icon = icons[item.kind]
          const person = item.actor?.display_name || item.actor?.username
          const to = item.post_id ? `/feed/posts/${item.post_id}/comments` : item.challenge_id
            ? `/?tab=feed&section=challenges&challenge=${item.challenge_id}` : item.kind === 'app' ? '/?tab=monthly' : null
          const title = item.kind === 'post' && person ? person + ' publicou no feed' : item.title
          return <li key={item.id} className={!item.read_at ? styles.unreadNotification : undefined}>
            <Icon size={19} aria-hidden="true" />
            <div>
              <strong>{title}</strong>
              {item.kind === 'invite' && person && <p>{person} convidou você para treinar junto.</p>}
              <small>{ago(item.created_at)}</small>
              {to && <div><button type="button" className={styles.notificationAction}
                onClick={() => visit(to, item.id, !item.read_at)}>Abrir</button></div>}
              {item.invitation?.status === 'pending' && item.invitation_id && <div className={styles.notificationActions}>
                <button type="button" className={styles.notificationAction} disabled={respond.isPending} onClick={() =>
                  respond.mutate({ invitation: item.invitation_id!, accept: true }, { onSuccess: (id) => {
                    if (id) { close(); navigate('/workouts/active/' + id) }
                  } })}>Aceitar convite</button>
                <button type="button" className={styles.notificationAction} disabled={respond.isPending} onClick={() =>
                  respond.mutate({ invitation: item.invitation_id!, accept: false })}>Recusar</button>
              </div>}
              {item.invitation?.status === 'accepted' && <p>Convite aceito</p>}
              {item.invitation?.status === 'declined' && <p>Convite recusado</p>}
            </div>
          </li>
        })}
      </ul>
      {read.isError && <p role="alert">{read.error.message}</p>}
      {respond.isError && <p role="alert">{respond.error.message}</p>}
    </Dialog>}
  </>
}
