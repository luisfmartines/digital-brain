import { useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarDays, Camera, Check, Footprints, Pencil, Share2, Trash2, Trophy, UsersRound, Utensils } from 'lucide-react'
import FloatingAction from '../../components/ui/FloatingAction'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { MAX_PHOTOS } from '../../features/social/publishing'
import { AddSocialPhoto, PhotoPreview } from './SocialPhotos'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useBackNavigation } from '../../hooks/useBackNavigation'
import Dialog from '../../components/ui/Dialog'
import { addDays, localDateStr, parseDate } from '../../lib/date'
import { useChallengeMembership, useChallenges, useSaveChallenge, useDeleteChallenge, type Challenge } from '../../features/social/challenges'
import { useAuth } from '../../features/auth/useAuth'
import { useGroupRanking } from '../../features/social/groupRankings'
import { publicAppOrigin, useDevice } from '../../expo/device'
import GroupRanking from './GroupRanking'
import styles from './Social.module.css'
import workouts from '../workouts/workouts.module.css'

const formatDate = (day: Date) => day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
const challengeCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })

function ChallengeForm({ existing, close }: { existing?: Challenge; close: () => void }) {
  const [id] = useState(() => existing?.id ?? crypto.randomUUID())
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const today = challengeCalendar.format(new Date())
  const [startsOn, setStartsOn] = useState(existing?.starts_on ?? today)
  const [duration, setDuration] = useState(String(existing?.duration_days ?? 30))
  const [photoGoal, setPhotoGoal] = useState(String(existing?.workout_photo_goal ?? 1))
  const [cadence, setCadence] = useState<'day' | 'week'>(existing?.workout_photo_cadence ?? 'day')
  const [keptPhotos, setKeptPhotos] = useState(existing?.photo_urls ?? [])
  const [photos, setPhotos] = useState<{ id: string; file: File }[]>([])
  const [picking, setPicking] = useState(false)
  const create = useSaveChallenge(existing)
  const busy = create.isPending || picking
  const days = Number(duration)
  const goal = Number(photoGoal)
  const validGoal = Number.isInteger(goal) && goal >= 1 && goal <= (cadence === 'week' ? 21 : 3)
  const valid = validGoal && name.trim().length >= 2 && !!startsOn && Number.isInteger(days) && days >= 1 && days <= 365

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    create.mutate({ id, name: name.trim(), description: description.trim(), starts_on: startsOn, duration_days: days, workout_photo_goal: goal, workout_photo_cadence: cadence, keptPhotos, photos: photos.map(({ file }) => file) }, { onSuccess: close })
  }

  return (
    <Dialog title={existing ? 'Editar desafio' : 'Criar desafio'} onClose={close} busy={busy}>
      <form className={styles.form} onSubmit={submit}>
        <fieldset className={styles.fields} disabled={busy}>
          <label>Nome do desafio<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="30 dias em movimento" /></label>
          <label>Descrição<textarea rows={3} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <div className={styles.fieldRow}>
            <label>Data de início<input type="date" required min={existing && existing.starts_on < today ? existing.starts_on : today} max={localDateStr(addDays(parseDate(today), 365))} value={startsOn} onChange={(event) => setStartsOn(event.target.value)} /></label>
            <label>Duração em dias<input type="number" required min={1} max={365} value={duration} onChange={(event) => setDuration(event.target.value)} /></label>
          </div>
          <div className={styles.previews}>
            {keptPhotos.map((url, index) => <div key={url}>
              <img className={styles.challengePhoto} src={url} alt={'Foto ' + (index + 1) + ' do desafio'} />
              <button type="button" className={styles.secondary} aria-label={'Remover foto ' + (index + 1)}
                onClick={() => setKeptPhotos((current) => current.filter((item) => item !== url))}><Trash2 size={16} /></button>
            </div>)}
            {photos.map(({ id, file }, index) => <PhotoPreview key={id} file={file} alt={'Nova foto ' + (index + 1)} disabled={busy}
              onRemove={() => setPhotos((current) => current.filter((photo) => photo.id !== id))} />)}
          </div>
          {keptPhotos.length + photos.length < MAX_PHOTOS && <AddSocialPhoto label="Adicionar foto" disabled={busy} onPicking={setPicking}
            onAdd={(file) => setPhotos((current) => [...current, { id: crypto.randomUUID(), file }])} />}
          <fieldset className={styles.goalPicker}>
            <legend>Frequência da meta de fotos de treino</legend>
            <div className={styles.cadenceOptions}>{(['day', 'week'] as const).map((period) => <label key={period} className={styles.goalOption}>
              <input type="radio" name="workout-photo-cadence" checked={cadence === period} onChange={() => {
                setCadence(period)
                if (period === 'day' && !(goal >= 1 && goal <= 3)) setPhotoGoal('1')
              }} />
              <CalendarDays size={18} aria-hidden="true" /> {period === 'day' ? 'Por dia' : 'Por semana'}
            </label>)}</div>
          </fieldset>
          <fieldset className={styles.goalPicker}>
            <legend>{cadence === 'day' ? 'Meta de fotos de treino por dia' : 'Meta de fotos de treino por semana'}</legend>
            {cadence === 'week' && <label>Fotos de treino por semana<input type="number" min={1} max={21} required
              value={photoGoal} onChange={(event) => setPhotoGoal(event.target.value)} /></label>}
            {cadence === 'day' && <div>{[1, 2, 3].map((amount) => <label key={amount} className={styles.goalOption}>
              <input type="radio" name="workout-photo-goal" checked={goal === amount} onChange={() => setPhotoGoal(String(amount))} />
              <Camera size={18} aria-hidden="true" />
              {amount} {amount === 1 ? 'foto' : 'fotos'}
            </label>)}</div>}
          </fieldset>
          <IllustrativeGoals />
        </fieldset>
        {create.isError && <p className={styles.error} role="alert">{create.error.message}</p>}
        <button className={styles.primary} type="submit" disabled={busy || !valid}>
          {create.isPending ? 'Salvando…' : existing ? 'Salvar alterações' : 'Criar desafio'}
        </button>
      </form>
    </Dialog>
  )
}

function IllustrativeGoals() {
  return <div className={styles.illustrativeGoals} aria-label="Metas em breve">
    <div className={styles.goalProgress}><span><Footprints size={18} aria-hidden="true" /> Passos</span><small>Em breve</small></div>
    <div className={styles.goalProgress}><span><Utensils size={18} aria-hidden="true" /> Fotos de refeição</span><small>Em breve</small></div>
  </div>
}

function ChallengeCover({ challenge }: { challenge: Challenge }) {
  const today = parseDate(challengeCalendar.format(new Date()))
  const start = parseDate(challenge.starts_on)
  const photos = challenge.photo_urls ?? []
  const day = Math.round((today.getTime() - start.getTime()) / 86400000) + 1
  const phase = day < 1 ? 'Em breve' : challenge.closed ? 'Encerrado' : 'Dia ' + day + ' de ' + challenge.duration_days
  return <div className={styles.challengeCover}>
    {photos[0] ? <img src={photos[0]} alt="Capa do desafio" loading="lazy" /> : <Trophy size={42} aria-hidden="true" />}
    <span><Trophy size={14} aria-hidden="true" /> {phase}</span>
  </div>
}

function ChallengeMeta({ challenge }: { challenge: Challenge }) {
  const range = formatDate(parseDate(challenge.starts_on)) + ' a ' + formatDate(addDays(parseDate(challenge.ends_on), -1))
  return <div className={styles.challengeMeta}>
    <span><CalendarDays size={15} /> {range}</span>
    <span><UsersRound size={15} /> {challenge.participant_count} {challenge.participant_count === 1 ? 'participante' : 'participantes'}</span>
  </div>
}

function ChallengeCard({ challenge, featured }: { challenge: Challenge; featured: boolean }) {
  return <li className={styles.challengeTile} data-featured={featured || undefined}>
    <Link to={'/feed/challenges/' + challenge.id} viewTransition>
      <ChallengeCover challenge={challenge} />
      <div className={styles.challengeBody}>
        <h2>{challenge.name}</h2>
        <ChallengeMeta challenge={challenge} />
        {challenge.joined && <span className={styles.memberStatus}><Check size={16} /> Você está participando</span>}
      </div>
    </Link>
  </li>
}

function ChallengeDetail({ challenge }: { challenge: Challenge }) {
  const { user } = useAuth()
  const device = useDevice()
  const membership = useChallengeMembership(challenge.id)
  const remove = useDeleteChallenge()
  const back = useBackNavigation('/?tab=feed&section=challenges')
  const confirmation = useConfirmation()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const ranking = useGroupRanking('challenge', challenge.joined ? challenge.id : undefined)
  const personal = ranking.data?.find((person) => person.user_id === user?.id)
  const goal = challenge.workout_photo_goal ?? 1
  const weekly = challenge.workout_photo_cadence === 'week'
  const periods = weekly ? Math.ceil(challenge.duration_days / 7) : challenge.duration_days
  const today = challengeCalendar.format(new Date())
  const underway = !challenge.closed && today >= challenge.starts_on
  const photosToday = Math.min(personal?.period_photos ?? personal?.today_photos ?? 0, goal)

  async function invite() {
    setNotice('')
    try {
      const url = new URL('/feed/challenges/' + challenge.id, publicAppOrigin()).href
      if (device) await device.shareText(challenge.name, url)
      else if (navigator.share) await navigator.share({ title: challenge.name, url })
      else { await navigator.clipboard.writeText(url); setNotice('Link copiado.') }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setNotice('Não foi possível compartilhar o desafio.')
    }
  }

  return <>
    <article className={styles.challengeTile}>
      <ChallengeCover challenge={challenge} />
      <div className={styles.challengeBody}>
        <h1>{challenge.name}</h1>
        <ChallengeMeta challenge={challenge} />
        {challenge.joined && <span className={styles.memberStatus}><Check size={17} /> Você está participando{personal ? ' · ' + personal.position + 'º lugar' : ''}</span>}
        {challenge.description && <p>{challenge.description}</p>}
        {(challenge.photo_urls?.length ?? 0) > 1 && <div className={styles.challengeGallery}>
          {challenge.photo_urls?.slice(1).map((url, index) => <img key={url} src={url} alt={'Foto adicional ' + (index + 1) + ' do desafio'} loading="lazy" />)}
        </div>}
      </div>
    </article>
    {challenge.joined && <section className={styles.challengeGoals}>
      <header><h2>{weekly ? 'Metas da semana' : underway ? 'Metas de hoje' : 'Meta diária'}</h2>{personal && <small>{personal.active_days}/{periods} {weekly ? 'semanas concluídas' : 'dias concluídos'}</small>}</header>
      <div className={styles.goalProgress}><span><Camera size={18} /> Fotos de treino</span>
        <strong>{underway && personal ? photosToday + '/' + goal : goal + (goal === 1 ? ' foto' : ' fotos')}</strong>
      </div>
      {underway && personal && <progress value={photosToday} max={goal} aria-label="Progresso da meta de fotos de treino" />}
      <p>Para {weekly ? 'a semana' : 'o dia'} contar, adicione {goal === 1 ? '1 foto' : goal + ' fotos'} aos treinos do período. As fotos devem ser enviadas no dia do treino, após entrar no desafio.{weekly && ' Cada semana começa a cada sete dias a partir do início do desafio.'}</p>
      <IllustrativeGoals />
      {underway && <Link to="/workouts" className={styles.secondary}>Ir para meus treinos</Link>}
    </section>}
    <GroupRanking kind="challenge" id={challenge.id} days={periods} weekly={weekly} />
    {challenge.is_creator && <section aria-label="Gerenciar desafio" className={styles.challengeManage}>
      <button type="button" className={styles.secondary} onClick={() => setEditing(true)} disabled={remove.isPending}><Pencil size={15} /> Editar desafio</button>
      <button type="button" className={styles.secondary} disabled={remove.isPending} onClick={() => confirmation.ask({
        title: 'Excluir este desafio?', description: 'A exclusão também remove as participações e as fotos deste desafio.',
        confirmLabel: 'Excluir desafio', danger: true, onConfirm: () => remove.mutate(challenge.id, { onSuccess: back }),
      })}><Trash2 size={15} /> Excluir desafio</button>
    </section>}
    {challenge.joined && !challenge.is_creator && !challenge.closed && <button type="button" className={styles.leave}
      disabled={membership.isPending} onClick={() => confirmation.ask({
        title: 'Sair do desafio?', description: 'Se entrar de novo, seu progresso contará a partir da nova entrada.',
        confirmLabel: 'Sair do desafio', danger: true, onConfirm: () => membership.mutate(false),
      })}>Sair do desafio</button>}
    <footer className={styles.challengeFooter}>
      {notice && <p role="status">{notice}</p>}
      {(membership.isError || remove.isError) && <p role="alert" className={styles.error}>{(membership.error ?? remove.error)?.message}</p>}
      {challenge.joined ? <button type="button" className={styles.primary} onClick={() => void invite()}><Share2 size={17} /> Convidar amigos</button>
        : !challenge.closed && <button type="button" className={styles.primary} disabled={membership.isPending} onClick={() => membership.mutate(true)}><Trophy size={17} /> Participar do desafio</button>}
    </footer>
    {confirmation.dialog}
    {editing && <ChallengeForm existing={challenge} close={() => setEditing(false)} />}
  </>
}

export function ChallengePage() {
  const { id } = useParams()
  const back = useBackNavigation('/?tab=feed&section=challenges')
  const query = useChallenges(id)
  const challenge = query.data?.pages[0]?.find((item) => item.id === id)
  return <main className={styles.standalone + ' ' + styles.challengePage}>
    <header className={styles.detailHeader}>
      <button className={workouts.back} type="button" onClick={back} aria-label="Voltar"><ArrowLeft size={20} /></button>
      <span>Desafio</span>
    </header>
    {query.isPending ? <p role="status">Carregando desafio…</p>
      : query.isError ? <p role="alert">Não foi possível carregar o desafio. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>
        : challenge ? <ChallengeDetail key={challenge.id} challenge={challenge} /> : <p>Este desafio está indisponível.</p>}
  </main>
}

export default function ChallengesView() {
  const [creating, setCreating] = useState(false)
  const [params] = useSearchParams()
  const requestedId = params.get('challenge')
  const featuredId = requestedId && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestedId) ? requestedId : undefined
  const query = useChallenges(featuredId)
  const challenges = query.data?.pages.flat() ?? []

  return (
    <section className={styles.stack}>
      <div className={styles.intro}><div><h1>Desafios</h1><p>Crie um desafio ou participe com outras pessoas.</p></div></div>
      {query.isPending && <p className={styles.empty} role="status">Carregando desafios…</p>}
      {query.isError && <p className={styles.error} role="alert">Não foi possível carregar os desafios. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>}
      {query.isSuccess && !challenges.length && <p className={styles.empty}>Ainda não há desafios. Crie o primeiro.</p>}
      {challenges.length > 0 && <ul className={styles.challengeList} aria-label="Desafios disponíveis">
        {challenges.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} featured={challenge.id === featuredId} />)}
      </ul>}
      {query.hasNextPage && <button type="button" className={styles.secondary} disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Carregando…' : 'Ver mais desafios'}
      </button>}
      <FloatingAction icon={Trophy} label="Criar desafio" onClick={() => setCreating(true)} />
      {creating && <ChallengeForm close={() => setCreating(false)} />}
    </section>
  )
}
