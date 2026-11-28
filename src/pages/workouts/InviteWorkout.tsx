import { useState } from 'react'
import { Check, Search, UserPlus } from 'lucide-react'
import Dialog from '../../components/ui/Dialog'
import Avatar from '../../components/ui/Avatar'
import { useFollowers, useFollowingProfiles } from '../../features/social/queries'
import { useInviteWorkout } from '../../features/social/notifications'
import styles from './workouts.module.css'

function InviteDialog({ workoutId, onClose }: { workoutId: string; onClose: () => void }) {
  const contacts = useFollowingProfiles()
  const followers = useFollowers()
  const loading = contacts.loading || followers.isPending
  const failed = contacts.error || followers.isError
  const invite = useInviteWorkout(workoutId)
  const [invited, setInvited] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const fold = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
  const followerIds = new Set(followers.data?.map((person) => person.id))
  const term = fold(search.trim())
  const profiles = contacts.profiles.filter((person) => followerIds.has(person.id) && fold([person.display_name, person.username].join(' ')).includes(term))

  return <Dialog title="Convidar para treinar" onClose={onClose} busy={invite.isPending}>
    <p className={styles.inviteHint}>Cada pessoa registra as próprias cargas.</p>
    <label className={styles.inviteSearch}><Search size={18} aria-hidden="true" />
      <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Buscar amigo" placeholder="Nome ou @usuário" />
    </label>
    {loading && <p role="status">Carregando amigos…</p>}
    {failed && <p role="alert">Não foi possível carregar seus contatos.</p>}
    {!loading && !failed && !profiles.length && <p className={styles.inviteHint}>{term ? 'Nenhum amigo encontrado.' : 'Os perfis que seguem você de volta aparecem aqui.'}</p>}
    <ul className={styles.inviteList}>
      {profiles.map((person) => <li key={person.id} className={styles.invitePerson}>
        <Avatar url={person.avatar_url} name={person.display_name} size={32} />
        <div className={styles.inviteName}><strong>{person.display_name || person.username || 'Pessoa'}</strong>
          {person.username && <small>@{person.username}</small>}
        </div>
        <button type="button" className={styles.inviteButton} disabled={invite.isPending || invited.includes(person.id)}
          onClick={() => invite.mutate(person.id, { onSuccess: () => setInvited((items) => [...items, person.id]) })}>
          {invited.includes(person.id) ? <><Check size={14} /> Enviado</> : 'Convidar'}
        </button>
      </li>)}
    </ul>
    {invite.isError && <p role="alert">{invite.error.message}</p>}
  </Dialog>
}

export default function InviteWorkout({ workoutId, disabled }: { workoutId: string; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className={styles.pauseBtn} disabled={disabled} onClick={() => setOpen(true)}
      aria-label="Convidar para treinar" title="Convidar para treinar" aria-haspopup="dialog"><UserPlus size={17} /></button>
    {open && <InviteDialog workoutId={workoutId} onClose={() => setOpen(false)} />}
  </>
}
