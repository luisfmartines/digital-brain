import { useState, type FormEvent } from 'react'
import { CheckCircle2, ChevronDown, Circle, Globe2, Lock, Send, UserRound, UsersRound } from 'lucide-react'
import Dialog from '../../components/ui/Dialog'
import ActivityPicker from '../../components/ui/ActivityPicker'
import Avatar from '../../components/ui/Avatar'
import { postIcons } from '../../components/ui/postAppearance'
import appearance from '../../components/ui/PostAppearance.module.css'
import { useProfile } from '../../features/profile/useProfile'
import { MAX_PHOTOS, POST_LABELS, usePublishPost, type PostAudience, type PostKind } from '../../features/social/publishing'
import type { ActivityCategory } from '../../features/workouts/activities'
import { AddSocialPhoto, PhotoPreview } from './SocialPhotos'
import styles from './Social.module.css'

const audiences = {
  everyone: { label: 'Postar para todos', note: 'Qualquer pessoa no Hebbian pode ver', Icon: Globe2 },
  self: { label: 'Só eu', note: 'Visível apenas para você no app', Icon: Lock },
  clubs: { label: 'Apenas clubes', note: 'Membros das suas comunidades', Icon: UsersRound },
  friends: { label: 'Somente amigos', note: 'Pessoas que você segue e que seguem você', Icon: UserRound },
  club_friends: { label: 'Somente clube e amigos', note: 'Membros das suas comunidades e amigos', Icon: UsersRound },
} satisfies Record<PostAudience, { label: string; note: string; Icon: typeof Globe2 }>

const feedKinds = ['workout', 'meal', 'study', 'reading'] as const

export default function PostComposer({ onClose, onPublished, initialKind, photoRequired = false }: {
  onClose: () => void; onPublished: () => void; initialKind?: PostKind; photoRequired?: boolean
}) {
  const { data: profile } = useProfile()
  const [id] = useState(() => crypto.randomUUID())
  const [caption, setCaption] = useState('')
  const [kind, setKind] = useState<PostKind>(initialKind ?? 'workout')
  const [studyTopic, setStudyTopic] = useState('')
  const [bookName, setBookName] = useState('')
  const [steps, setSteps] = useState('')
  const workout = kind === 'workout'
  const meal = kind === 'meal'
  const timedActivity = kind === 'study' || kind === 'reading'
  const title = kind === 'reading' ? 'Adicionar leitura' : kind === 'steps' ? 'Registrar passos' : 'Adicionar ' + POST_LABELS[kind].toLowerCase()
  const activityName = kind === 'study' ? studyTopic : bookName
  const [category, setCategory] = useState<ActivityCategory>('Musculação')
  const [choosing, setChoosing] = useState(false)
  const [audience, setAudience] = useState<PostAudience>('friends')
  const [choosingAudience, setChoosingAudience] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [photos, setPhotos] = useState<{ id: string; file: File }[]>([])
  const [picking, setPicking] = useState(false)
  const publish = usePublishPost()
  const busy = publish.isPending || picking
  const valid = !(photoRequired && photos.length === 0) &&
    !(meal && !caption.trim() && photos.length === 0) &&
    !(timedActivity && !activityName.trim()) &&
    !(kind === 'steps' && !steps)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !valid) return
    publish.mutate({
      id, caption: caption.trim(), audience, minutes: minutes ? Number(minutes) : undefined, photos: photos.map(({ file }) => file),
      category: workout ? category : undefined, kind,
      activityName: timedActivity ? activityName.trim() : undefined,
      steps: kind === 'steps' ? Number(steps) : undefined,
    }, { onSuccess: onPublished })
  }

  return (
    <Dialog title={title} onClose={onClose} busy={busy} className={styles.composer}>
      <form className={styles.composeForm} onSubmit={submit}>
        <fieldset disabled={busy} className={styles.composeBody}>
          <div className={styles.composeAuthor}>
            <Avatar url={profile?.avatar_url} name={profile?.display_name} size={48} />
            <div>
              <strong>{profile?.display_name || profile?.username || 'Seu perfil'}</strong>
              {workout && <button className={styles.modalityTrigger} type="button" aria-label="Modalidade" aria-haspopup="dialog" onClick={() => setChoosing(true)}>{category} <ChevronDown size={15} /></button>}
            </div>
          </div>
          {!initialKind && <div className={styles.postKinds} role="group" aria-label="Tipo de publicação">
            {feedKinds.map((value) => {
              const Icon = postIcons[value]
              return <button key={value} type="button" className={appearance.accent} data-kind={value} aria-pressed={kind === value}
                onClick={() => setKind(value)}><Icon size={17} aria-hidden="true" /> {POST_LABELS[value]}</button>
            })}
          </div>}
          {timedActivity && <label className={styles.durationField}>{kind === 'study' ? 'Tópico do estudo' : 'Nome do livro'}
            <input required maxLength={120} value={activityName} onChange={(event) => {
              if (kind === 'study') setStudyTopic(event.target.value)
              else setBookName(event.target.value)
            }} />
          </label>}
          {kind === 'steps' && <label className={styles.durationField}>Quantidade de passos
            <input type="number" required min={1} max={150000} step={1} value={steps} onChange={(event) => setSteps(event.target.value)} />
          </label>}
          {(workout || timedActivity) && <label className={styles.durationField}>Duração em minutos (opcional)
            <input type="number" min={1} max={1440} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          </label>}
          <textarea aria-label={meal ? 'Legenda da refeição' : workout ? 'Legenda do treino' : 'Legenda da publicação'} placeholder={meal ? 'O que você comeu hoje?' : 'O que você fez hoje?'}
            rows={4} maxLength={1500} value={caption} onChange={(e) => setCaption(e.target.value)} />
          {photos.length > 0 && <div className={styles.previews}>{photos.map(({ id, file }, i) =>
            <PhotoPreview key={id} file={file} alt={'Foto ' + (i + 1)} disabled={busy}
              onRemove={() => setPhotos((current) => current.filter((photo) => photo.id !== id))} />)}
          </div>}
          <div className={styles.attachments}>
            {photos.length < MAX_PHOTOS && <AddSocialPhoto label="Adicionar foto" onPicking={setPicking}
              onAdd={(file) => setPhotos((current) => [...current, { id: crypto.randomUUID(), file }])} disabled={busy} />}
            <small>{photos.length}/{MAX_PHOTOS} fotos</small>
          </div>
          {publish.isError && <p className={styles.error} role="alert">{publish.error.message}</p>}
        </fieldset>
        <footer className={styles.composeFooter}>
          <div className={styles.audience}>
            <span><Globe2 size={17} /> Quem pode ver?</span>
            <button type="button" aria-label={'Quem pode ver? ' + audiences[audience].label} aria-haspopup="dialog" disabled={busy}
              onClick={() => setChoosingAudience(true)}>{audiences[audience].label} <ChevronDown size={16} /></button>
          </div>
          <button className={styles.primary} type="submit" disabled={busy || !valid}>
            <Send size={17} /> {publish.isPending ? 'Publicando…' : 'Publicar ' + POST_LABELS[kind].toLowerCase()}
          </button>
        </footer>
      </form>
      {choosingAudience && <Dialog title="Quem pode ver?" className={styles.audienceSheet} onClose={() => setChoosingAudience(false)} closeOnBackdrop>
        <div className={styles.audienceChoices}>
          {(Object.keys(audiences) as PostAudience[]).filter((value) => !initialKind || value !== 'self').map((value) => {
            const { Icon, label, note } = audiences[value]
            return <button key={value} type="button" aria-pressed={value === audience}
              onClick={() => { setAudience(value); setChoosingAudience(false) }}>
              <Icon size={18} aria-hidden="true" /><span><strong>{label}</strong><small>{note}</small></span>
              {value === audience ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
            </button>
          })}
        </div>
      </Dialog>}
      {choosing && <ActivityPicker value={category} onClose={() => setChoosing(false)} onSelect={(value) => { setCategory(value); setChoosing(false) }} />}
    </Dialog>
  )
}
