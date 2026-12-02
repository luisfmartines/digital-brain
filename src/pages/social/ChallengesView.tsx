import { useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarDays, Camera, Check, Pencil, Newspaper, Share2, Trash2, Trophy, UsersRound } from 'lucide-react'
import FloatingAction from '../../components/ui/FloatingAction'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { MAX_PHOTOS, POST_LABELS, type PostKind } from '../../features/social/publishing'
import { AddSocialPhoto, PhotoPreview } from './SocialPhotos'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useBackNavigation } from '../../hooks/useBackNavigation'
import Dialog from '../../components/ui/Dialog'
import { postIcons } from '../../components/ui/postAppearance'
import appearance from '../../components/ui/PostAppearance.module.css'
import { addDays, localDateStr, parseDate } from '../../lib/date'
import { useChallengeMembership, useChallenges, useSaveChallenge, useDeleteChallenge, CHALLENGE_CATEGORIES, challengeRequirements, type Challenge, type ChallengeRequirements } from '../../features/social/challenges'
import { useAuth } from '../../features/auth/useAuth'
import { useGroupRanking } from '../../features/social/groupRankings'
import { challengeCalendar, useChallengeHealth } from '../../features/social/challengeHealth'
import { publicAppOrigin, useDevice } from '../../expo/device'
import PostComposer from './PostComposer'
import GroupRanking from './GroupRanking'
import styles from './Social.module.css'
import workouts from '../workouts/workouts.module.css'

const categories = Object.keys(CHALLENGE_CATEGORIES) as PostKind[]

const formatDate = (day: Date) => day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
const number = new Intl.NumberFormat('pt-BR')
const maxSteps = 2_147_483_647

function ChallengeForm({ existing, close }: { existing?: Challenge; close: () => void }) {
  const [id] = useState(() => existing?.id ?? crypto.randomUUID())
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const today = challengeCalendar.format(new Date())
  const [startsOn, setStartsOn] = useState(existing?.starts_on ?? today)
  const [duration, setDuration] = useState(String(existing?.duration_days ?? 30))
  const [requirements, setRequirements] = useState(() => challengeRequirements(existing))
  const [steps, setSteps] = useState(existing?.steps_per_day ? String(existing.steps_per_day) : '')
  const [cadence, setCadence] = useState<'day' | 'week'>(existing?.workout_photo_cadence ?? 'day')
  const [keptPhotos, setKeptPhotos] = useState(existing?.photo_urls ?? [])
  const [photos, setPhotos] = useState<{ id: string; file: File }[]>([])
  const [picking, setPicking] = useState(false)
  const create = useSaveChallenge(existing)
  const busy = create.isPending || picking
  const days = Number(duration)
  const maxPhotos = cadence === 'week' ? 21 : 3
  const validGoals = Object.values(requirements).every((rule) =>
    !rule || (Number.isInteger(rule.goal) && rule.goal >= 0 && rule.goal <= (rule.mode === 'photo' ? maxPhotos : 2147483647)))
  const stepsGoal = Number(steps)
  const valid = validGoals && Number.isInteger(stepsGoal) && stepsGoal >= 0 && stepsGoal <= maxSteps
    && name.trim().length >= 2 && !!startsOn && Number.isInteger(days) && days >= 1 && days <= 365

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    const enabled: ChallengeRequirements = Object.fromEntries(Object.entries(requirements).filter(([, rule]) => rule && rule.goal > 0))
    create.mutate({ id, name: name.trim(), description: description.trim(), starts_on: startsOn, duration_days: days, requirements: enabled,
      steps_per_day: stepsGoal, workout_photo_cadence: cadence, keptPhotos, photos: photos.map(({ file }) => file) }, { onSuccess: close })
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
            <legend>Frequência das metas</legend>
            <div className={styles.cadenceOptions}>{(['day', 'week'] as const).map((period) => <label key={period} className={styles.goalOption}>
              <input type="radio" name="challenge-cadence" checked={cadence === period} onChange={() => setCadence(period)} />
              <CalendarDays size={18} aria-hidden="true" /> {period === 'day' ? 'Por dia' : 'Por semana'}
            </label>)}</div>
          </fieldset>
          <fieldset className={styles.goalPicker}>
            <legend>O que conta no desafio</legend>
            <p className={styles.muted}>Escolha os registros exigidos por período. Uma meta de 0 desativa a categoria.</p>
            <div className={styles.requirements}>
              {categories.filter((kind) => kind !== 'steps' || existing?.requirements?.steps).map((kind) => {
                const rule = requirements[kind]
                const label = CHALLENGE_CATEGORIES[kind]
                const Icon = postIcons[kind]
                const countLabel = (rule?.mode === 'photo' ? 'Fotos de ' : 'Posts de ') + POST_LABELS[kind].toLowerCase()
                return <fieldset key={kind} className={styles.requirementCard + ' ' + appearance.accent} data-kind={kind}>
                  <legend><span><Icon size={17} aria-hidden="true" /></span>{label}</legend>
                  <div className={styles.requirementModes}>
                    {([
                      ['off', 'Sem meta', null], ['post', 'Posts', Newspaper], ['photo', 'Fotos', Camera],
                    ] as const).map(([mode, name, ModeIcon]) => <label key={mode}>
                      <input type="radio" name={kind + '-requirement'} checked={(rule?.mode ?? 'off') === mode}
                        onChange={() => setRequirements((current) => ({ ...current, [kind]: mode === 'off' ? undefined : { mode, goal: 1 } }))} />
                      {ModeIcon && <ModeIcon size={14} aria-hidden="true" />}{name}
                    </label>)}
                  </div>
                  {rule && <label className={styles.requirementCount}>{countLabel}
                    <small>{rule.mode === 'post' ? 'Foto opcional' : 'Fotos obrigatórias'}</small>
                    <input type="number" required min={0} max={rule.mode === 'photo' ? maxPhotos : 2147483647} step={1}
                      aria-label={countLabel} value={Number.isNaN(rule.goal) ? '' : rule.goal}
                      onChange={(event) => setRequirements((current) => ({ ...current, [kind]: { mode: rule.mode, goal: event.target.valueAsNumber } }))} />
                  </label>}
                </fieldset>
              })}
              <fieldset className={styles.requirementCard + ' ' + appearance.accent} data-kind="steps">
                <legend><span><postIcons.steps size={17} aria-hidden="true" /></span>Passos por dia</legend>
                <label className={styles.requirementCount}>Meta diária de passos
                  <small>Deixe em branco ou informe 0 para desativar.</small>
                  <input type="number" inputMode="numeric" min={0} max={maxSteps} step={1} value={steps}
                    onChange={(event) => setSteps(event.currentTarget.value)} />
                </label>
              </fieldset>
            </div>
          </fieldset>
        </fieldset>
        {create.isError && <p className={styles.error} role="alert">{create.error.message}</p>}
        <button className={styles.primary} type="submit" disabled={busy || !valid}>
          {create.isPending ? 'Salvando…' : existing ? 'Salvar alterações' : 'Criar desafio'}
        </button>
      </form>
    </Dialog>
  )
}

function ChallengeCover({ challenge }: { challenge: Challenge }) {
  const today = parseDate(challengeCalendar.format(new Date()))
  const start = parseDate(challenge.starts_on)
  const photos = challenge.photo_urls ?? []
  const day = Math.round((today.getTime() - start.getTime()) / 86400000) + 1
  const phase = day < 1 ? 'Em breve' : challenge.closed ? 'Encerrado' : `Dia ${number.format(day)} de ${number.format(challenge.duration_days)}`
  return <div className={styles.challengeCover}>
    {photos[0] ? <img src={photos[0]} alt="Capa do desafio" loading="lazy" /> : <Trophy size={42} aria-hidden="true" />}
    <span><Trophy size={14} aria-hidden="true" /> {phase}</span>
  </div>
}

function ChallengeMeta({ challenge }: { challenge: Challenge }) {
  const range = formatDate(parseDate(challenge.starts_on)) + ' a ' + formatDate(addDays(parseDate(challenge.ends_on), -1))
  return <div className={styles.challengeMeta}>
    <span><CalendarDays size={15} /> {range}</span>
    <span><UsersRound size={15} /> {number.format(challenge.participant_count)} {challenge.participant_count === 1 ? 'participante' : 'participantes'}</span>
  </div>
}

type PersonalProgress = Challenge['personal_progress']

function MembershipStatus({ personal }: { personal: PersonalProgress }) {
  return <span className={styles.memberStatus}><Check size={17} /> Você está participando{personal ? ` · ${number.format(personal.position)}º lugar` : ''}</span>
}

const requirementLabels: Record<PostKind, string> = {
  workout: 'treino', meal: 'dieta', reading: 'leitura', study: 'estudo', steps: 'passos',
}

function ChallengeGoals({ challenge, personal, detail, onCompose }: {
  challenge: Challenge; personal: PersonalProgress; detail?: boolean; onCompose?: (kind: PostKind) => void
}) {
  const requirements = challengeRequirements(challenge)
  const tracked = categories.filter((kind) => (requirements[kind]?.goal ?? 0) > 0)
  const weekly = challenge.workout_photo_cadence === 'week' && tracked.length > 0
  const stepsGoal = challenge.steps_per_day ?? 0
  const elapsed = challengeCalendar.format(new Date()) >= challenge.starts_on && !challenge.closed
  const daysDone = personal?.completed_days ?? (!weekly ? personal?.active_days : undefined) ?? 0
  const stepsDone = personal?.steps_today ?? 0
  const stepsLabel = number.format(stepsDone) + ' / ' + number.format(stepsGoal)
  const Heading = detail ? 'h2' : 'h3'

  function postRequirements() {
    return tracked.map((kind) => {
      const { mode, goal } = requirements[kind]!
      const Icon = postIcons[kind]
      const count = personal?.period_progress?.[kind] ??
        (kind === 'workout' && mode === 'photo' ? personal?.period_photos ?? personal?.today_photos : null) ?? 0
      const label = (mode === 'photo' ? 'Foto de ' : 'Post de ') + requirementLabels[kind]
      return <div key={kind} className={styles.requirementProgress}>
        <div className={styles.goalProgress}><span><Icon size={17} aria-hidden="true" /> {label}</span>
          <strong>{number.format(Math.min(count, goal))}/{number.format(goal)}</strong>
        </div>
        {detail && personal && <progress value={Math.min(count, goal)} max={goal} aria-label={`Progresso de ${CHALLENGE_CATEGORIES[kind]}`} />}
        {onCompose && elapsed && challenge.joined && <button type="button" className={styles.secondary} onClick={() => onCompose(kind)}>
          {mode === 'photo' ? 'Enviar foto de ' : 'Publicar '}{POST_LABELS[kind].toLowerCase()}
        </button>}
      </div>
    })
  }

  return <>
    <section className={detail ? styles.challengeGoals : styles.cardGoals}>
      <header><Heading>{detail ? 'Metas de hoje' : 'Hoje'}</Heading>
        {challenge.joined && ((!weekly && tracked.length > 0) || stepsGoal > 0) &&
          <small>{number.format(daysDone)}/{number.format(challenge.duration_days)} dias</small>}
      </header>
      {!weekly && postRequirements()}
      {stepsGoal > 0 && <div className={styles.requirementProgress}>
        <div className={styles.goalProgress}><span><postIcons.steps size={17} aria-hidden="true" /> Passos</span><strong>{stepsLabel}</strong></div>
        <progress value={Math.min(stepsDone, stepsGoal)} max={stepsGoal} aria-label="Progresso de passos" aria-valuetext={stepsLabel} />
      </div>}
      {(weekly || !tracked.length) && !stepsGoal && <p>Sem metas diárias.</p>}
    </section>
    {weekly && <section className={detail ? styles.challengeGoals : styles.cardGoals}>
      <header><Heading>Esta semana</Heading>
        {challenge.joined && <small>{number.format(personal?.active_days ?? 0)}/{number.format(Math.ceil(challenge.duration_days / 7))} semanas</small>}
      </header>
      {postRequirements()}
    </section>}
  </>
}

function ConnectChallengeHealth({ pendingMembership }: { pendingMembership: boolean }) {
  const { supported, consent, sync, connect, status } = useChallengeHealth()
  if (status === 'ok' || (consent && (sync.isLoading || status === 'idle'))) return null
  return <section className={styles.challengeGoals} aria-label="Conexão com o app Saúde">
    <h2>Conecte o app Saúde</h2>
    <p>Seus passos entram no desafio automaticamente.</p>
    {!supported && <p>Abra o desafio no app Hebbian instalado no Android ou iPhone para conectar.</p>}
    {status === 'permission' && <p>Permita a leitura de passos para sincronizar o desafio.</p>}
    {status === 'no-data' && <p>Nenhum passo disponível. Confira se o Hebbian tem acesso aos passos no app Saúde.</p>}
    {supported && status === 'unavailable' && <p>Verifique se o Health Connect ou o app Saúde está disponível neste aparelho.</p>}
    {(sync.isError || connect.isError) && <p role="alert">Não foi possível sincronizar os passos. Tente novamente.</p>}
    <button type="button" className={styles.secondary} disabled={!supported || connect.isPending || pendingMembership}
      onClick={() => connect.mutate()}>{connect.isPending ? 'Conectando…' : 'Conectar app Saúde'}</button>
  </section>
}

function ChallengeCard({ challenge, featured }: { challenge: Challenge; featured: boolean }) {
  return <li className={styles.challengeTile} data-featured={featured || undefined}>
    <Link to={'/feed/challenges/' + challenge.id} viewTransition>
      <ChallengeCover challenge={challenge} />
      <div className={styles.challengeBody}>
        <h2>{challenge.name}</h2>
        <ChallengeMeta challenge={challenge} />
        {challenge.joined && <MembershipStatus personal={challenge.personal_progress} />}
        <ChallengeGoals challenge={challenge} personal={challenge.personal_progress} />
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
  const personal = ranking.data?.find((person) => person.user_id === user?.id) ?? challenge.personal_progress
  const [composing, setComposing] = useState<PostKind | null>(null)
  const requirements = challengeRequirements(challenge)
  const tracked = categories.filter((kind) => requirements[kind])
  const weekly = challenge.workout_photo_cadence === 'week' && tracked.length > 0
  const periods = weekly ? Math.ceil(challenge.duration_days / 7) : challenge.duration_days
  const today = challengeCalendar.format(new Date())
  const underway = !challenge.closed && today >= challenge.starts_on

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
        {challenge.joined && <MembershipStatus personal={personal} />}
        {challenge.description && <p>{challenge.description}</p>}
        {(challenge.photo_urls?.length ?? 0) > 1 && <div className={styles.challengeGallery}>
          {challenge.photo_urls?.slice(1).map((url, index) => <img key={url} src={url} alt={'Foto adicional ' + (index + 1) + ' do desafio'} loading="lazy" />)}
        </div>}
      </div>
    </article>
    <ChallengeGoals challenge={challenge} personal={personal} detail onCompose={setComposing} />
    {!challenge.closed && challenge.joined && (challenge.steps_per_day ?? 0) > 0 && <ConnectChallengeHealth pendingMembership={membership.isPending} />}
    {underway && challenge.joined && requirements.workout?.mode === 'photo' && <Link to="/workouts" className={styles.secondary}>Ir para meus treinos</Link>}
    {(tracked.length > 0 || !!challenge.steps_per_day) && <GroupRanking kind="challenge" id={challenge.id} days={periods} weekly={weekly} />}
    {composing && <PostComposer initialKind={composing} photoRequired={requirements[composing]?.mode === 'photo'}
      onClose={() => setComposing(null)} onPublished={() => { setComposing(null); setNotice('Publicação enviada.') }} />}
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
