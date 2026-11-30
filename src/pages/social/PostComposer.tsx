import { useState, type FormEvent } from 'react'
import { CheckCircle2, ChevronDown, Circle, Dumbbell, Globe2, Lock, Send, UserRound, UsersRound, Utensils } from 'lucide-react'
import Dialog from '../../components/ui/Dialog'
import ActivityPicker from '../../components/ui/ActivityPicker'
import Avatar from '../../components/ui/Avatar'
import { useProfile } from '../../features/profile/useProfile'
import { MAX_PHOTOS, usePublishPost, type PostAudience } from '../../features/social/publishing'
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

export default function PostComposer({ onClose, onPublished }: {
  onClose: () => void; onPublished: () => void
}) {
  const { data: profile } = useProfile()
  const [id] = useState(() => crypto.randomUUID())
  const [caption, setCaption] = useState('')
  const [meal, setMeal] = useState(false)
  const [category, setCategory] = useState<ActivityCategory>('Musculação')
  const [choosing, setChoosing] = useState(false)
  const [audience, setAudience] = useState<PostAudience>('friends')
  const [choosingAudience, setChoosingAudience] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [photos, setPhotos] = useState<{ id: string; file: File }[]>([])
  const [picking, setPicking] = useState(false)
  const publish = usePublishPost()
  const busy = publish.isPending || picking

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    publish.mutate({
      id, caption: caption.trim(), audience, minutes: minutes ? Number(minutes) : undefined, photos: photos.map(({ file }) => file),
      category: meal ? undefined : category, kind: meal ? 'meal' : undefined,
    }, { onSuccess: onPublished })
  }

  return (
    <Dialog title={meal ? "Adicionar refeição" : "Adicionar treino"} onClose={onClose} busy={busy} className={styles.composer}>
      <form className={styles.composeForm} onSubmit={submit}>
        <fieldset disabled={busy} className={styles.composeBody}>
          <div className={styles.composeAuthor}>
            <Avatar url={profile?.avatar_url} name={profile?.display_name} size={48} />
            <div>
              <strong>{profile?.display_name || profile?.username || 'Seu perfil'}</strong>
              {!meal && <button className={styles.modalityTrigger} type="button" aria-label="Modalidade" aria-haspopup="dialog" onClick={() => setChoosing(true)}>{category} <ChevronDown size={15} /></button>}
            </div>
          </div>
          <div className={styles.postKinds} role="group" aria-label="Tipo de publicação">
            <button type="button" aria-pressed={!meal} onClick={() => setMeal(false)}><Dumbbell size={17} /> Treino</button>
            <button type="button" aria-pressed={meal} onClick={() => setMeal(true)}><Utensils size={17} /> Refeição</button>
          </div>
          <textarea aria-label={meal ? 'Legenda da refeição' : 'Legenda do treino'} placeholder={meal ? 'O que você comeu hoje?' : 'O que você fez hoje?'}
            rows={4} maxLength={1500} value={caption} onChange={(e) => setCaption(e.target.value)} />
          {!meal && <label className={styles.durationField}>Duração em minutos (opcional)
            <input type="number" min={1} max={1440} step={1} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          </label>}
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
          <button className={styles.primary} type="submit" disabled={busy || (meal && !caption.trim() && photos.length === 0)}>
            <Send size={17} /> {publish.isPending ? 'Publicando…' : meal ? 'Publicar refeição' : 'Publicar treino'}
          </button>
        </footer>
      </form>
      {choosingAudience && <Dialog title="Quem pode ver?" className={styles.audienceSheet} onClose={() => setChoosingAudience(false)} closeOnBackdrop>
        <div className={styles.audienceChoices}>
          {(Object.keys(audiences) as PostAudience[]).map((value) => {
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
