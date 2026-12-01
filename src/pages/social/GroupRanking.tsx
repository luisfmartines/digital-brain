import { ChevronRight, Flame } from 'lucide-react'
import { Link } from 'react-router-dom'
import PodiumRanking from '../../components/ui/PodiumRanking'
import { useAuth } from '../../features/auth/useAuth'
import { rankingMonth, rankingPath, useGroupRanking, type RankingKind } from '../../features/social/groupRankings'
import styles from './Social.module.css'

export default function GroupRanking({ kind, id, days, weekly = false }: { kind: RankingKind; id: string; days?: number; weekly?: boolean }) {
  const { user } = useAuth()
  const ranking = useGroupRanking(kind, id)
  const month = kind === 'community' ? rankingMonth() : undefined
  const total = month?.days ?? days ?? 0
  const unit = weekly ? 'semanas' : 'dias'
  const rows = ranking.data ?? []
  return <section className={styles.section} aria-label="Ranking">
    <div className={styles.rankHeading}>
      <h2>Ranking</h2>
      <Link className={styles.secondary} to={rankingPath(kind, id) + '/ranking'} state={{ fromGroup: true }} viewTransition>Ver ranking <ChevronRight size={16} /></Link>
    </div>
    {month && <p className={styles.muted}>{month.label} · {month.days} dias. Um hábito, tarefa ou treino registrado já conta para o dia.</p>}
    {ranking.isPending && <p role="status">Carregando ranking…</p>}
    {ranking.isError && <p role="alert" className={styles.error}>Não foi possível carregar o ranking. <button type="button" onClick={() => ranking.refetch()}>Tentar novamente</button></p>}
    {ranking.isSuccess && (rows.length ? <PodiumRanking rows={rows.slice(0, 3)} userId={user?.id}
      score={(person) => <>{person.streak} <small>{weekly ? person.streak === 1 ? 'semana seguida' : 'semanas seguidas'
        : person.streak === 1 ? 'dia seguido' : 'dias seguidos'}</small></>}
      detail={(person) => <><Flame size={12} aria-hidden="true" /> {person.active_days}/{total} {unit}</>} />
      : <p className={styles.empty}>Nenhum participante no ranking.</p>)}
  </section>
}
