import { Bell, Cable, ChartNoAxesColumnIncreasing, Newspaper, Sparkles, Trophy, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import Dialog from '../ui/Dialog'
import Avatar from '../ui/Avatar'
import { useProfile } from '../../features/profile/useProfile'
import { useProfileActivity } from '../../features/social/sharedProfile'
import styles from './SideMenu.module.css'

const items = [
  { to: '/?tab=feed', label: 'Feed', icon: Newspaper },
  { to: '/?tab=feed&section=communities', label: 'Comunidade', icon: UsersRound },
  { to: '/?tab=feed&section=challenges', label: 'Desafios', icon: Trophy },
  { to: '/workouts/stats', label: 'Estatísticas', icon: ChartNoAxesColumnIncreasing },
  { to: '/profile?tab=connections', label: 'Conexões', icon: Cable },
]

export default function SideMenu({ open, onClose, onNotifications }: {
  open: boolean; onClose: () => void; onNotifications: () => void
}) {
  const { data: profile } = useProfile()
  const { data: activity } = useProfileActivity(open ? profile?.id : undefined)

  return (
    <Dialog title="Menu" className={styles.drawer} open={open} onClose={onClose} closeOnBackdrop>
      <Link to="/profile" className={styles.profile} onClick={onClose} viewTransition>
        <Avatar name={profile?.display_name} url={profile?.avatar_url} size={62} ring />
        <strong>{profile?.display_name || 'Meu perfil'}</strong>
        {profile?.username && <small>@{profile.username}</small>}
      </Link>
      <div className={styles.counts}>
        <Link to="/profile/following" onClick={onClose}><strong>{activity?.following?.toLocaleString('pt-BR') ?? '—'}</strong> Seguindo</Link>
        <Link to="/profile/followers" onClick={onClose}><strong>{activity?.followers?.toLocaleString('pt-BR') ?? '—'}</strong> Seguidores</Link>
      </div>
      <nav className={styles.navigation} aria-label="Funcionalidades do Hebbian">
        <ul>
          <li><button type="button" disabled><Sparkles size={24} aria-hidden="true" /> Hebbian Pro</button></li>
          {items.map(({ to, label, icon: Icon }) => <li key={to}>
            <Link to={to} onClick={onClose} viewTransition><Icon size={24} aria-hidden="true" /> {label}</Link>
          </li>)}
          <li><button type="button" onClick={onNotifications} aria-haspopup="dialog"><Bell size={24} aria-hidden="true" /> Notificações</button></li>
        </ul>
      </nav>
    </Dialog>
  )
}
