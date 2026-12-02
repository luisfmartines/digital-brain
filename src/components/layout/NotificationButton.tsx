import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bell, ChevronRight, Dumbbell, Heart, MessageSquare, Trash2, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { inviteDeadline, useDeleteNotification, useNotifications, useReadNotifications, type AppNotification } from '../../features/social/notifications'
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

function NotificationRow({ item, now, close, markRead, remove, removing }: { item: AppNotification; now: number; close: () => void; markRead: (id: string) => void; remove: () => void; removing: boolean }) {
  const touchStart = useRef<{ x: number; y: number; id: number } | null>(null)
  const [offset, setOffset] = useState(0)
  const Icon = item.interaction === 'like' ? Heart : item.interaction === 'comment' ? MessageSquare : icons[item.kind]
  const name = item.actor?.display_name || item.actor?.username
  const to = item.post_id ? `/feed/posts/${item.post_id}${item.interaction === 'comment' ? '/comments' : ''}` : item.challenge_id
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
  return <li className={styles.swipeRow} data-read={!!item.read_at}
    onTouchStart={(event) => {
      const touch = event.touches[0]
      touchStart.current = item.read_at && !removing && event.touches.length === 1
        ? { x: touch.clientX, y: touch.clientY, id: touch.identifier } : null
    }}
    onTouchMove={(event) => {
      const start = touchStart.current
      if (!start || event.touches.length !== 1) return
      const { clientX, clientY } = event.touches[0]
      const dx = clientX - start.x
      setOffset(Math.abs(dx) > Math.abs(clientY - start.y) * 1.5 ? Math.max(-88, Math.min(0, dx)) : 0)
    }}
    onTouchEnd={(event) => {
      const start = touchStart.current
      touchStart.current = null
      setOffset(0)
      const touch = Array.from(event.changedTouches).find((point) => point.identifier === start?.id)
      if (!start || !touch) return
      const dx = start.x - touch.clientX
      if (dx >= 68 && dx > Math.abs(touch.clientY - start.y) * 1.5) {
        event.preventDefault()
        remove()
      }
    }}
    onTouchCancel={() => { touchStart.current = null; setOffset(0) }}>
    {item.read_at && <button type="button" className={styles.deleteNotification}
      aria-label={'Excluir notificação: ' + item.title} disabled={removing} onClick={remove}><Trash2 size={17} /></button>}
    <div className={styles.swipeContent} style={offset ? { transform: 'translateX(' + offset + 'px)' } : undefined}>{to
    ? <Link className={styles.row} to={to} onClick={() => { if (!item.read_at) markRead(item.id); close() }}>{content}</Link>
    : <div className={styles.row}>{content}</div>}</div>
  </li>
}

export default function NotificationButton({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const [now, setNow] = useState(Date.now)
  const [filter, setFilter] = useState<(typeof filters)[number]['kind']>('all')
  const query = useNotifications()
  const read = useReadNotifications()
  const deletion = useDeleteNotification()
  const items = query.data ?? []
  const unread = items.filter((item) => !item.read_at).length
  const close = () => setOpen(false)
  const cutoff = new Date(now)
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - (cutoff.getDay() + 6) % 7)
  const selected = filter === 'all' ? items : items.filter((item) => item.kind === filter || (filter === 'post' && item.interaction))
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
          {group.items.map((item) => <NotificationRow key={item.id} item={item} now={now} close={close} markRead={read.mutate}
            remove={() => deletion.mutate(item.id)} removing={deletion.isPending} />)}
        </ul>
      </section>)}
      {deletion.isError && <p role="alert">{deletion.error.message}</p>}
      {read.isError && <p role="alert">{read.error.message}</p>}
    </Dialog>}
  </>
}
