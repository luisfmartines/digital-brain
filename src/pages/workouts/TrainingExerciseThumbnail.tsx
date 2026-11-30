import { Dumbbell } from 'lucide-react'
import type { Exercise } from '../../features/workouts/queries'
import ExerciseImage, { SavedExerciseImage } from './ExerciseImage'

const fallback = <Dumbbell size={19} aria-hidden="true" />

export default function TrainingExerciseThumbnail({ exercise, externalId, name }: { exercise?: Exercise; externalId?: string | null; name: string }) {
  if (exercise) return <SavedExerciseImage exercise={exercise} fallback={fallback} />
  return externalId
    ? <ExerciseImage src={'https://static.exercisedb.dev/media/' + encodeURIComponent(externalId) + '.gif'}
      externalId={externalId} name={name} fallback={fallback} />
    : fallback
}
