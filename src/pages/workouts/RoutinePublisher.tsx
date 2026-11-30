import { useState } from 'react'
import ChoiceField from '../../components/ui/ChoiceField'
import Dialog from '../../components/ui/Dialog'
import { usePublishRoutine, type PostAudience } from '../../features/social/publishing'
import type { Routine } from '../../features/workouts/queries'
import RoutineThumbnailStack from './RoutineThumbnailStack'
import styles from './RoutinePublisher.module.css'

const AUDIENCES: { value: PostAudience; label: string }[] = [
  { value: 'everyone', label: 'Postar para todos' },
  { value: 'club_friends', label: 'Somente clube e amigos' },
  { value: 'friends', label: 'Somente amigos' },
]

export default function RoutinePublisher({ routine, onClose, onPublished }: { routine: Routine; onClose: () => void; onPublished: () => void }) {
  const [draftId] = useState(() => crypto.randomUUID())
  const [caption, setCaption] = useState('')
  const [audience, setAudience] = useState<PostAudience>('friends')
  const publish = usePublishRoutine()
  return <Dialog title="Publicar rotina" onClose={onClose} busy={publish.isPending}>
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault()
      if (!publish.isPending) publish.mutate({ draftId, routineId: routine.id, caption, audience }, { onSuccess: onPublished })
    }}>
      <div className={styles.summary}><RoutineThumbnailStack exercises={routine.routine_exercises} /><strong>{routine.name}</strong><small>Musculação</small></div>
      <label>Legenda opcional<textarea value={caption} maxLength={1500} rows={3} onChange={(event) => setCaption(event.target.value)} /></label>
      <ChoiceField label="Quem pode ver?" options={AUDIENCES} value={audience} onChange={setAudience} disabled={publish.isPending} />
      {publish.isError && <p role="alert">{publish.error.message}</p>}
      <button className={styles.submit} type="submit" disabled={publish.isPending}>{publish.isPending ? 'Publicando…' : 'Publicar no feed'}</button>
    </form>
  </Dialog>
}
