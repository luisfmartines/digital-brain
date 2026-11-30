import { Dumbbell } from 'lucide-react'
import type { Routine } from '../../features/workouts/queries'
import { SavedExerciseImage } from './ExerciseImage'
import TrainingExerciseThumbnail from './TrainingExerciseThumbnail'
import styles from './workouts.module.css'

type Preview = Pick<Routine['routine_exercises'][number], 'id'> & {
  name?: string
  externalId?: string | null
  exercise?: Routine['routine_exercises'][number]['exercise']
}

export default function RoutineThumbnailStack({ exercises }: { exercises: Preview[] }) {
  return (
    <div className={styles.routinePreviews} aria-hidden="true">
      {exercises.slice(0, 3).map(({ id, exercise, name, externalId }) => (
        <span key={id} className={styles.routineThumb}>
          {exercise ? <SavedExerciseImage exercise={exercise} fallback={<Dumbbell size={15} />} /> : <TrainingExerciseThumbnail externalId={externalId} name={name ?? 'Exercício'} />}
        </span>
      ))}
      {exercises.length > 3 && <span className={styles.routineThumb}>+{exercises.length - 3}</span>}
    </div>
  )
}
