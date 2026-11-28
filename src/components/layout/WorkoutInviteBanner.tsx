import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { INVITE_LIFETIME_MS, inviteDeadline, useNotifications, useNotificationUpdates, useRespondWorkoutInvite } from '../../features/social/notifications'
import Avatar from '../ui/Avatar'
import styles from './Notifications.module.css'

export default function WorkoutInviteBanner() {
  const connected = useNotificationUpdates()
  const { data, dataUpdatedAt } = useNotifications(connected ? 30_000 : 3_000)
  const respond = useRespondWorkoutInvite()
  const navigate = useNavigate()
  const [dismissed, setDismissed] = useState<string>()
  const [now, setNow] = useState(Date.now)
  const [modal, setModal] = useState<HTMLDialogElement | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const time = Math.max(now, dataUpdatedAt)
  const found = data?.find((item) =>
    item.id + item.created_at !== dismissed && item.invitation_id && item.invitation?.status === 'pending' && inviteDeadline(item) > time)
  const deadline = found ? inviteDeadline(found) : 0
  const seconds = Math.ceil(Math.min(INVITE_LIFETIME_MS, deadline - time) / 1000)

  useEffect(() => {
    if (!deadline) return
    const timer = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(timer)
  }, [deadline])

  const visible = !!found && seconds > 0
  useEffect(() => {
    if (!visible) return
    const checkModal = () => setModal([...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1) ?? null)
    checkModal()
    const observer = new MutationObserver(checkModal)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
    return () => observer.disconnect()
  }, [visible])

  useEffect(() => {
    const node = panel.current
    if (visible && node?.showPopover) node.showPopover()
    return () => { if (node?.hidePopover && node.matches(':popover-open')) node.hidePopover() }
  }, [visible, modal])

  if (!visible || !found?.invitation_id) return null
  const invitation = found.invitation_id
  const inviteKey = found.id + found.created_at
  const sender = found.actor?.username ? '@' + found.actor.username : found.actor?.display_name || 'Um amigo'
  function answer(accept: boolean) {
    if (Date.now() >= deadline) return
    respond.mutate({ invitation, accept }, { onSuccess: (id) => {
      setDismissed(inviteKey)
      if (id) navigate('/workouts/active/' + id)
    } })
  }

  return createPortal(<div ref={panel} popover={typeof HTMLElement.prototype.showPopover === 'function' ? 'manual' : undefined}
    className={styles.invite} role="region" aria-label="Convite para treino em conjunto">
    <Avatar url={found.actor?.avatar_url} name={found.actor?.display_name || found.actor?.username} size={38} />
    <div className={styles.inviteText}>
      <strong>{sender} te convidou para treinar junto</strong>
      <small>{seconds}s para aceitar</small>
      {respond.isError && respond.variables?.invitation === invitation && <small role="alert">{respond.error.message}</small>}
    </div>
    <button type="button" className={styles.decline} aria-label="Recusar convite" disabled={respond.isPending} onClick={() => answer(false)}><X size={21} /></button>
    <button type="button" className={styles.accept} aria-label="Aceitar convite" disabled={respond.isPending} onClick={() => answer(true)}><Check size={21} /></button>
    <span className={styles.timer} aria-hidden="true" style={{ width: `${seconds * 10}%` }} />
  </div>, modal ?? document.body)
}
