import { Flame } from 'lucide-react'
import PodiumRanking from '../../components/ui/PodiumRanking'
import { useAuth } from '../../features/auth/useAuth'
import { useGroupRanking } from '../../features/social/groupRankings'
import styles from './Social.module.css'

export default function GroupRanking({ kind, id, days }: { kind: 'community' | 'challenge'; id: string; days: number }) {
  const { user } = useAuth()
  const ranking = useGroupRanking(kind, id)
  return <section className={styles.section} aria-label="Ranking">
    <div>
      <h2>Ranking</h2>
      {kind === 'community' && <p className={styles.muted}>Últimos 28 dias. Concluir um hábito ou tarefa, ou registrar um treino de qualquer modalidade, conta uma vez por dia.</p>}
    </div>
    {ranking.isPending && <p role="status">Carregando ranking…</p>}
    {ranking.isError && <p role="alert" className={styles.error}>Não foi possível carregar o ranking. <button type="button" onClick={() => ranking.refetch()}>Tentar novamente</button></p>}
    {ranking.isSuccess && (ranking.data.length ? <PodiumRanking rows={ranking.data} userId={user?.id}
      score={(person) => <>{person.streak} <small>{person.streak === 1 ? 'dia seguido' : 'dias seguidos'}</small></>}
      detail={(person) => <><Flame size={12} aria-hidden="true" /> {person.active_days}/{days} dias</>} />
      : <p className={styles.empty}>Nenhum participante no ranking.</p>)}
  </section>
}
