import { useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarDays, Pencil, Trash2, Trophy, UsersRound } from 'lucide-react'
import FloatingAction from '../../components/ui/FloatingAction'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { MAX_PHOTOS } from '../../features/social/publishing'
import { AddSocialPhoto, PhotoPreview } from './SocialPhotos'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useBackNavigation } from '../../hooks/useBackNavigation'
import Dialog from '../../components/ui/Dialog'
import { addDays, localDateStr, parseDate } from '../../lib/date'
import { useChallengeMembership, useChallenges, useSaveChallenge, useDeleteChallenge, type Challenge } from '../../features/social/challenges'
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
  const [keptPhotos, setKeptPhotos] = useState(existing?.photo_urls ?? [])
  const [photos, setPhotos] = useState<{ id: string; file: File }[]>([])
  const [picking, setPicking] = useState(false)
  const create = useSaveChallenge(existing)
  const busy = create.isPending || picking
  const days = Number(duration)
  const valid = name.trim().length >= 2 && !!startsOn && Number.isInteger(days) && days >= 1 && days <= 365

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    create.mutate({ id, name: name.trim(), description: description.trim(), starts_on: startsOn, duration_days: days, keptPhotos, photos: photos.map(({ file }) => file) }, { onSuccess: close })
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
          <p className={styles.muted}>Cada dia com pelo menos um treino registrado conta uma vez.</p>
        </fieldset>
        {create.isError && <p className={styles.error} role="alert">{create.error.message}</p>}
        <button className={styles.primary} type="submit" disabled={busy || !valid}>
          {create.isPending ? 'Salvando…' : existing ? 'Salvar alterações' : 'Criar desafio'}
        </button>
      </form>
    </Dialog>
  )
}

function ChallengeCard({ challenge, featured, detail = false }: { challenge: Challenge; featured: boolean; detail?: boolean }) {
  const membership = useChallengeMembership(challenge.id)
  const remove = useDeleteChallenge()
  const confirmation = useConfirmation()
  const [editing, setEditing] = useState(false)
  const range = formatDate(parseDate(challenge.starts_on)) + ' a ' + formatDate(addDays(parseDate(challenge.ends_on), -1))
  const progress = Math.min(challenge.active_days, challenge.duration_days)

  return (
    <li className={styles.challenge} data-featured={featured || undefined}>
      <Trophy size={21} aria-hidden="true" />
      <div className={styles.challengeInfo}>
        <div className={styles.challengeHeading}>
          <h2>{detail ? challenge.name : <Link to={`/feed/challenges/${challenge.id}`}>{challenge.name}</Link>}</h2>
          {challenge.closed ? <small>Encerrado</small> : challenge.is_creator ? <small>Criado por você</small>
            : challenge.joined && <small>Participando</small>}
        </div>
        {!!challenge.photo_urls?.length && <div className={styles.previews}>
          {challenge.photo_urls.map((url, index) => <img key={url} className={styles.challengePhoto} loading="lazy" src={url} alt={'Foto ' + (index + 1) + ' do desafio'} />)}
        </div>}
        {challenge.is_creator && <div className={styles.challengeMeta}>
          <button type="button" className={styles.secondary} onClick={() => setEditing(true)} disabled={remove.isPending}><Pencil size={15} /> Editar</button>
          <button type="button" className={styles.secondary} disabled={remove.isPending} onClick={() => confirmation.ask({
            title: 'Excluir este desafio?', description: 'A exclusão também remove as participações e as fotos deste desafio.',
            confirmLabel: 'Excluir desafio', danger: true, onConfirm: () => remove.mutate(challenge.id),
          })}><Trash2 size={15} /> Excluir</button>
        </div>}
        {remove.isError && <p role="alert" className={styles.error}>{remove.error.message}</p>}
        {confirmation.dialog}
        {editing && <ChallengeForm existing={challenge} close={() => setEditing(false)} />}
        {challenge.description && <p>{challenge.description}</p>}
        <div className={styles.challengeMeta}>
          <span><CalendarDays size={15} /> {range}</span>
          <span><UsersRound size={15} /> {challenge.participant_count} {challenge.participant_count === 1 ? 'participante' : 'participantes'}</span>
        </div>
        {challenge.joined && <div>
          <small>{progress} de {challenge.duration_days} {challenge.duration_days === 1 ? 'dia' : 'dias'} em movimento</small>
          <progress aria-label={'Progresso no desafio ' + challenge.name} max={challenge.duration_days} value={progress} />
        </div>}
        {!challenge.closed && !challenge.is_creator && <button type="button" className={challenge.joined ? styles.secondary : styles.primary}
          disabled={membership.isPending} onClick={() => membership.mutate(!challenge.joined)}>
          {challenge.joined ? 'Sair do desafio' : 'Entrar no desafio'}
        </button>}
        {membership.isError && <p role="alert" className={styles.error}>{membership.error.message}</p>}
      </div>
    </li>
  )
}

export function ChallengePage() {
  const { id } = useParams()
  const back = useBackNavigation('/?tab=feed&section=challenges')
  const query = useChallenges(id)
  const challenge = query.data?.pages[0]?.find((item) => item.id === id)
  return <main className={styles.standalone}>
    <header className={styles.detailHeader}>
      <button className={workouts.back} type="button" onClick={back} aria-label="Voltar"><ArrowLeft size={20} /></button>
      <h1>Desafio</h1>
    </header>
    {query.isPending ? <p role="status">Carregando desafio…</p>
      : query.isError ? <p role="alert">Não foi possível carregar o desafio. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>
        : challenge ? <ul className={styles.challengeList}><ChallengeCard challenge={challenge} featured detail /></ul>
          : <p>Este desafio está indisponível.</p>}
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
