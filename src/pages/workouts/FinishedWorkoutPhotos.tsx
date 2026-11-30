import { useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { useAppendFinishedWorkoutPhoto, useRemoveFinishedWorkoutPhoto } from '../../features/workouts/queries'
import { MAX_PHOTOS } from '../../features/social/publishing'
import { AddSocialPhoto } from '../social/SocialPhotos'
import styles from './workouts.module.css'

export default function FinishedWorkoutPhotos({ workoutId, photos }: { workoutId: string; photos: string[] }) {
  const confirmation = useConfirmation()
  const remove = useRemoveFinishedWorkoutPhoto(workoutId)
  const add = useAppendFinishedWorkoutPhoto(workoutId)
  const [picking, setPicking] = useState(false)
  const busy = picking || add.isPending || remove.isPending

  return (
    <section className={styles.panel}>
      <div className={styles.sectionHead}><span><Camera size={14} /> Fotos do treino</span></div>
      <div className={styles.mediaGrid}>
        {photos.map((url, index) => (
          <div className={styles.photoCard} key={url}>
            <img src={url} alt={`Foto ${index + 1} do treino`} loading="lazy" />
            <button type="button" className={styles.removePhoto} disabled={busy}
              aria-label={`Remover foto ${index + 1}`} onClick={() => confirmation.ask({
                title: 'Remover esta foto?',
                description: 'A foto será removida do treino e da publicação no feed.',
                confirmLabel: 'Remover foto',
                danger: true,
                onConfirm: () => remove.mutate(url),
              })}>
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
      {photos.length < MAX_PHOTOS && <AddSocialPhoto label="Adicionar foto" disabled={busy} onPicking={setPicking} onAdd={(photo) => add.mutate(photo)} />}
      {add.isPending && <p className={styles.publishNote} role="status">Adicionando foto…</p>}
      {add.isError && <p role="alert" className={styles.error}>{add.error.message}</p>}
      {remove.isPending && <p className={styles.publishNote} role="status">Removendo foto…</p>}
      {remove.error && <p className={styles.error} role="alert">{remove.error.message}</p>}
      {confirmation.dialog}
    </section>
  )
}
