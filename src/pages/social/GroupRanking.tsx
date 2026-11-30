import { useState } from 'react'
import { ChevronRight, Flame } from 'lucide-react'
import { Link } from 'react-router-dom'
import PodiumRanking from '../../components/ui/PodiumRanking'
import Avatar from '../../components/ui/Avatar'
import Dialog from '../../components/ui/Dialog'
import { useAuth } from '../../features/auth/useAuth'
import { useCommunityRankingPage, useGroupRanking, type GroupRank } from '../../features/social/groupRankings'
import styles from './Social.module.css'

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
const monthName = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' })
const months = () => {
  const now = new Date()
  const [year, month] = calendar.format(now).split('-').map(Number)
  return { label: monthName.format(now), days: new Date(Date.UTC(year, month, 0)).getUTCDate() }
}

function CommunityRankingDialog({ id, userId, label, days, personal, onClose }: {
  id: string; userId?: string; label: string; days: number; personal?: GroupRank; onClose: () => void
}) {
  const ranking = useCommunityRankingPage(id)
  const rows = ranking.data?.pages.flat() ?? []
  return <Dialog title="Ranking da comunidade" className={styles.rankingDialog} onClose={onClose}>
    <div className={styles.rankHeading}>
      <span>{label} · {days} dias</span>
      {personal && <strong>Sua posição {personal.position}º</strong>}
    </div>
    <p className={styles.muted}>Compare a sequência atual e o total de dias ativos de cada membro. O ranking recomeça no dia 1.</p>
    {ranking.isPending && <p role="status">Carregando ranking…</p>}
    {ranking.isError && <p role="alert" className={styles.error}>Não foi possível carregar todas as posições. <button type="button" onClick={() => ranking.refetch()}>Tentar novamente</button></p>}
    <ol className={styles.rankDetails} role="list" aria-label="Posições da comunidade">
      {rows.map((person) => {
        const name = person.display_name || person.username || 'Membro'
        return <li key={person.user_id} value={person.position}>
          <Link to={person.user_id === userId ? '/profile' : '/profiles/' + person.user_id}>
            <strong>{person.position}º</strong><Avatar name={name} url={person.avatar_url} size={37} />
            <span className={styles.rankName}><strong>{name}</strong>{userId === person.user_id && <small>Você</small>}</span>
            <span className={styles.rankNumbers}><strong><Flame size={15} aria-hidden="true" /> {person.streak} {person.streak === 1 ? 'dia seguido' : 'dias seguidos'}</strong>
              <small>{person.active_days}/{days} dias ativos</small></span>
          </Link>
        </li>
      })}
    </ol>
    {ranking.hasNextPage && <button type="button" className={styles.secondary} disabled={ranking.isFetchingNextPage} onClick={() => ranking.fetchNextPage()}>
      {ranking.isFetchingNextPage ? 'Carregando…' : 'Ver mais posições'}
    </button>}
  </Dialog>
}

export default function GroupRanking({ kind, id, days, weekly = false }: { kind: 'community' | 'challenge'; id: string; days?: number; weekly?: boolean }) {
  const { user } = useAuth()
  const ranking = useGroupRanking(kind, id)
  const [expanded, setExpanded] = useState(false)
  const month = kind === 'community' ? months() : undefined
  const total = month?.days ?? days ?? 0
  const unit = weekly ? 'semanas' : 'dias'
  const rows = ranking.data ?? []
  return <section className={styles.section} aria-label="Ranking">
    <div className={styles.rankHeading}>
      <h2>Ranking</h2>
      {month && <button className={styles.secondary} type="button" onClick={() => setExpanded(true)}>Ver ranking <ChevronRight size={16} /></button>}
    </div>
    {month && <p className={styles.muted}>{month.label} · {month.days} dias. Um hábito, tarefa ou treino registrado já conta para o dia.</p>}
    {ranking.isPending && <p role="status">Carregando ranking…</p>}
    {ranking.isError && <p role="alert" className={styles.error}>Não foi possível carregar o ranking. <button type="button" onClick={() => ranking.refetch()}>Tentar novamente</button></p>}
    {ranking.isSuccess && (rows.length ? <PodiumRanking rows={month ? rows.slice(0, 3) : rows} userId={user?.id}
      score={(person) => <>{person.streak} <small>{weekly ? person.streak === 1 ? 'semana seguida' : 'semanas seguidas'
        : person.streak === 1 ? 'dia seguido' : 'dias seguidos'}</small></>}
      detail={(person) => <><Flame size={12} aria-hidden="true" /> {person.active_days}/{total} {unit}</>} />
      : <p className={styles.empty}>Nenhum participante no ranking.</p>)}
    {month && expanded && <CommunityRankingDialog id={id} userId={user?.id} days={month.days} label={month.label}
      personal={rows.find((person) => person.user_id === user?.id)} onClose={() => setExpanded(false)} />}
  </section>
}
