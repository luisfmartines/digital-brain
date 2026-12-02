import { ArrowLeft, CalendarDays, Flame, Trophy } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Avatar from '../../components/ui/Avatar'
import { useAuth } from '../../features/auth/useAuth'
import { memberCount, useCommunity } from '../../features/social/communities'
import { challengeRequirements, useChallenges } from '../../features/social/challenges'
import { rankingMonth, rankingPath, useGroupRanking, useGroupRankingPage, type RankingKind } from '../../features/social/groupRankings'
import { addDays, parseDate } from '../../lib/date'
import styles from './Social.module.css'

type RankingContext = { name: string; period: string; total: number; count: number; weekly?: boolean }
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })

function RankingDetails({ kind, id, context }: { kind: RankingKind; id: string; context: RankingContext }) {
  const { user } = useAuth()
  const summary = useGroupRanking(kind, id)
  const ranking = useGroupRankingPage(kind, id)
  const rows = ranking.data?.pages.flat() ?? []
  const personal = summary.data?.find((person) => person.user_id === user?.id)
  const unit = context.weekly ? 'semanas' : 'dias'
  const measure = context.weekly ? 'semanas concluídas' : kind === 'community' ? 'dias ativos' : 'dias concluídos'
  const streakLabel = (streak: number) => context.weekly
    ? streak === 1 ? 'semana seguida' : 'semanas seguidas'
    : streak === 1 ? 'dia seguido' : 'dias seguidos'

  return <>
    <section className={styles.rankingOverview} aria-label={context.name}>
      <span className={styles.rankingPeriod}><CalendarDays size={16} aria-hidden="true" /> {context.period}</span>
      <h2>{context.name}</h2>
      <p>{context.total} {unit} · {context.count} {context.count === 1 ? 'participante' : 'participantes'}</p>
      <p>{kind === 'community'
        ? 'Um hábito, tarefa, treino, leitura ou estudo registrado conta como dia ativo. O ranking recomeça no dia 1.'
        : 'Cada período conta quando você cumpre todas as metas do desafio para aquele período.'}</p>
    </section>
    {personal && <section className={styles.personalRank} aria-label="Sua posição">
      <Trophy size={22} aria-hidden="true" />
      <div><h2>Sua posição</h2><strong>{personal.position}º lugar</strong></div>
      <div><strong>{personal.active_days}/{context.total} {measure}</strong><small>{personal.streak} {streakLabel(personal.streak)}</small></div>
    </section>}
    <section className={styles.section} aria-label="Classificação geral">
      <h2>Classificação geral</h2>
      {ranking.isPending && <p role="status" className={styles.empty}>Carregando posições…</p>}
      {ranking.isSuccess && !rows.length && <p className={styles.empty}>Nenhum participante no ranking.</p>}
      {ranking.isError && <p role="alert" className={styles.error}>Não foi possível carregar as posições. <button type="button" onClick={() => ranking.refetch()}>Tentar novamente</button></p>}
      {rows.length > 0 && <ol className={styles.rankDetails} role="list" aria-label="Posições">
        {rows.map((person) => {
          const own = user?.id === person.user_id
          const name = person.display_name || person.username || 'Participante'
          return <li key={person.user_id} value={person.position} data-own={own || undefined}>
            <Link to={own ? '/profile' : '/profiles/' + person.user_id} viewTransition>
              <strong>{person.position}º</strong><Avatar name={name} url={person.avatar_url} size={37} />
              <span className={styles.rankName}><strong>{name}</strong>{own && <small>Você</small>}</span>
              <span className={styles.rankNumbers}>
                <strong><Flame size={14} aria-hidden="true" /> <span>{person.streak} {streakLabel(person.streak)}</span></strong>
                <small>{person.active_days}/{context.total} {measure}</small>
              </span>
            </Link>
          </li>
        })}
      </ol>}
      {ranking.hasNextPage && <button type="button" className={styles.secondary} disabled={ranking.isFetchingNextPage} onClick={() => ranking.fetchNextPage()}>
        {ranking.isFetchingNextPage ? 'Carregando…' : 'Ver mais posições'}
      </button>}
    </section>
  </>
}

function CommunityRanking({ id }: { id: string }) {
  const query = useCommunity(id)
  if (query.isPending) return <p role="status">Carregando comunidade…</p>
  if (query.isError) return <p role="alert">Não foi possível abrir a comunidade. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>
  const community = query.data
  if (!community?.joined) return <p className={styles.empty}>{community ? 'Entre na comunidade para ver o ranking.' : 'Comunidade indisponível.'}</p>
  const month = rankingMonth()
  return <RankingDetails kind="community" id={id} context={{ name: community.name, period: month.label, total: month.days, count: memberCount(community) }} />
}

function ChallengeRanking({ id }: { id: string }) {
  const query = useChallenges(id)
  if (query.isPending) return <p role="status">Carregando desafio…</p>
  if (query.isError) return <p role="alert">Não foi possível abrir o desafio. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>
  const challenge = query.data?.pages[0]?.find((item) => item.id === id)
  if (!challenge) return <p className={styles.empty}>Desafio indisponível.</p>
  const weekly = challenge.workout_photo_cadence === 'week' && Object.keys(challengeRequirements(challenge)).length > 0
  const period = dateFormat.formatRange(parseDate(challenge.starts_on), addDays(parseDate(challenge.ends_on), -1))
  return <RankingDetails kind="challenge" id={id} context={{
    name: challenge.name, period, weekly, total: weekly ? Math.ceil(challenge.duration_days / 7) : challenge.duration_days,
    count: challenge.participant_count,
  }} />
}

export default function GroupRankingPage({ kind }: { kind: RankingKind }) {
  const { id } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  if (!id) return null
  const group = kind === 'community' ? 'comunidade' : 'desafio'
  return <main className={styles.standalone + ' ' + styles.rankingPage}>
    <header className={styles.pageHeader}>
      <Link to={rankingPath(kind, id)} className={styles.iconButton} aria-label="Voltar" viewTransition replace onClick={(event) => {
        if (state?.fromGroup && window.history.state?.idx > 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          event.preventDefault()
          void navigate(-1)
        }
      }}><ArrowLeft size={20} /></Link>
      <h1>Ranking {kind === 'community' ? 'da' : 'do'} {group}</h1>
    </header>
    {kind === 'community' ? <CommunityRanking id={id} /> : <ChallengeRanking id={id} />}
  </main>
}
