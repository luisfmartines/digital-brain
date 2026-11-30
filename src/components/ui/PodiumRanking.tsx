import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import Avatar from './Avatar'
import styles from './PodiumRanking.module.css'

type Participant = { user_id: string; display_name: string | null; username: string | null; avatar_url: string | null; position?: number }

export default function PodiumRanking<T extends Participant>({ rows, userId, score, detail }: {
  rows: T[]
  userId?: string
  score: (person: T) => ReactNode
  detail?: (person: T) => ReactNode
}) {
  function render(athlete: T, place: number) {
    const own = athlete.user_id === userId
    const leader = place === 1
    const name = athlete.display_name ?? athlete.username ?? 'Participante'
    return <li key={athlete.user_id} value={place} className={styles.athlete} data-leader={leader || undefined}>
      <Link to={own ? '/profile' : '/profiles/' + athlete.user_id} viewTransition>
        <span className={styles.position} aria-label={place + 'º lugar'}>
          {leader && <Trophy size={13} aria-hidden="true" />} {place}º
        </span>
        <Avatar url={athlete.avatar_url} name={name} size={leader ? 42 : 38} />
        <span className={styles.identity}>
          <strong title={name}>{name}</strong>
          {own ? <small>Você</small> : place > 3 && athlete.username && <small>@{athlete.username}</small>}
        </span>
        <span className={styles.score}><strong>{score(athlete)}</strong>{detail && <span>{detail(athlete)}</span>}</span>
      </Link>
    </li>
  }

  return <>
    <ol className={styles.podium} role="list" aria-label="Pódio">
      {[2, 1, 3].filter((place) => place <= rows.length).map((place) => render(rows[place - 1], place))}
    </ol>
    {rows.length > 3 && <ol className={styles.list} role="list" start={4} aria-label="Demais posições">
      {rows.slice(3).map((athlete, index) => render(athlete, athlete.position ?? index + 4))}
    </ol>}
  </>
}
