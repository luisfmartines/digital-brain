import { useEffect, useState } from 'react'
import { ArrowLeft, Bell, ChevronRight, Dumbbell, MessageSquare, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { inviteDeadline, useNotifications, useReadNotifications, type AppNotification } from '../../features/social/notifications'
import { ago } from '../../features/workouts/utils'
import Avatar from '../ui/Avatar'
import Dialog from '../ui/Dialog'
import header from './AppHeader.module.css'
import styles from './Notifications.module.css'

const filters = [
  { kind: 'all', label: 'Todas' },
  { kind: 'post', label: 'Publicações' },
  { kind: 'invite', label: 'Convites' },
  { kind: 'challenge', label: 'Desafios' },
] as const
const icons = { post: MessageSquare, challenge: Trophy, invite: Dumbbell, app: Bell }

function NotificationRow({ item, now, close, markRead }: { item: AppNotification; now: number; close: () => void; markRead: (id: string) => void }) {
  const Icon = icons[item.kind]
  const name = item.actor?.display_name || item.actor?.username
  const to = item.post_id ? `/feed/posts/${item.post_id}` : item.challenge_id
    ? `/feed/challenges/${item.challenge_id}` : item.invitation?.guest_workout
      ? '/workouts/active/' + item.invitation.guest_workout : undefined
  const preview = item.post?.photo_urls?.[0] || item.post?.photo_url
  const status = item.kind === 'invite' && item.invitation?.status
  const content = <>
    <span className={styles.avatar}><Avatar url={item.actor?.avatar_url} name={name} size={46} /><i><Icon size={11} /></i></span>
    <span className={styles.rowCopy}>
      <span>{name && (item.kind === 'post' || item.kind === 'invite') ? <>
        <strong>{name}</strong> {item.kind === 'post' ? 'publicou no feed' : 'convidou você para treinar junto'}
      </> : <strong>{item.title}</strong>} <time dateTime={item.created_at}>{ago(item.created_at)}</time></span>
      {item.post?.caption && <small>{item.post.caption}</small>}
      {status && <small>{status === 'accepted' ? 'Convite aceito' : status === 'declined' ? 'Convite recusado'
        : inviteDeadline(item) <= now ? 'Convite expirado' : 'Aguardando resposta'}</small>}
    </span>
    {preview ? <img className={styles.preview} src={preview} alt="" loading="lazy" /> : to && <ChevronRight className={styles.arrow} size={16} />}
    {!item.read_at && <span className={styles.unreadDot} aria-label="Nova" />}
  </>
  return <li>{to
    ? <Link className={styles.row} to={to} onClick={() => { if (!item.read_at) markRead(item.id); close() }}>{content}</Link>
    : <div className={styles.row}>{content}</div>}
  </li>
}

export default function NotificationButton() {
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [filter, setFilter] = useState<(typeof filters)[number]['kind']>('all')
  const query = useNotifications()
  const read = useReadNotifications()
  const items = query.data ?? []
  const unread = items.filter((item) => !item.read_at).length
  const close = () => setOpen(false)
  const cutoff = new Date(now)
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - (cutoff.getDay() + 6) % 7)
  const selected = filter === 'all' ? items : items.filter((item) => item.kind === filter)
  const groups = [
    { label: 'Esta semana', items: selected.filter((item) => Date.parse(item.created_at) >= cutoff.getTime()) },
    { label: 'Anteriores', items: selected.filter((item) => Date.parse(item.created_at) < cutoff.getTime()) },
  ]
  const waiting = open && items.some((item) => item.invitation?.status === 'pending' && inviteDeadline(item) > now)
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [waiting])

  return <>
    <button type="button" className={header.notificationButton + ' ' + header.iconBtn} aria-haspopup="dialog"
      aria-label={unread ? `Notificações (${unread} ${unread === 1 ? 'nova' : 'novas'})` : 'Notificações'} onClick={() => { setNow(Date.now()); setOpen(true) }}>
      <Bell size={20} />
      {unread > 0 && <span className={header.unreadBadge} aria-hidden="true">{unread}</span>}
    </button>
    {open && <Dialog title="Notificações" onClose={close} className={styles.inbox} closeIcon={ArrowLeft} closeLabel="Voltar">
      <div className={styles.filters} role="group" aria-label="Filtrar notificações">
        {filters.map(({ kind, label }) => <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{label}</button>)}
      </div>
      {unread > 0 && <button type="button" className={styles.markRead} disabled={read.isPending} onClick={() => read.mutate(undefined)}>Marcar todas como lidas</button>}
      {query.isPending && <p role="status">Carregando notificações…</p>}
      {query.isError && <p role="alert">Não foi possível carregar as notificações. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>}
      {query.isSuccess && !selected.length && <p>Nenhuma notificação nesta lista.</p>}
      {groups.map((group) => group.items.length > 0 && <section key={group.label}>
        <h3 className={styles.groupTitle}>{group.label}</h3>
        <ul className={styles.list}>
          {group.items.map((item) => <NotificationRow key={item.id} item={item} now={now} close={close} markRead={read.mutate} />)}
        </ul>
      </section>)}
      {read.isError && <p role="alert">{read.error.message}</p>}
    </Dialog>}
  </>
}
