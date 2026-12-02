import { Menu, UserPlus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../ui/Avatar'
import { useProfile } from '../../features/profile/useProfile'
import NotificationButton from './NotificationButton'
import styles from './AppHeader.module.css'

export default function AppHeader({ title, openMenu, menuOpen, notificationsOpen, onNotificationsChange }: {
  title: string; openMenu: () => void; menuOpen: boolean; notificationsOpen: boolean; onNotificationsChange: (open: boolean) => void
}) {
  const { data: profile } = useProfile()
  const navigate = useNavigate()

  return (
    <header className={styles.header}>
      <div className={styles.actions}>
        <button type="button" className={styles.iconBtn} onClick={openMenu} aria-label="Abrir menu lateral" aria-haspopup="dialog" aria-expanded={menuOpen}>
          <Menu size={22} />
        </button>
        <span className={styles.title}>{title}</span>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.iconBtn} onClick={() => navigate('/friends/add')} aria-label="Adicionar amigos">
          <UserPlus size={20} />
        </button>
        <NotificationButton open={notificationsOpen} setOpen={onNotificationsChange} />
        <button type="button" className={styles.avatarBtn} onClick={() => navigate('/profile')} aria-label="Perfil">
          <Avatar url={profile?.avatar_url} name={profile?.display_name} size={34} ring />
        </button>
      </div>
    </header>
  )
}
