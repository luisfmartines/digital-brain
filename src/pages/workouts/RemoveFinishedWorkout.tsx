import { Trash2 } from 'lucide-react'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { useRemoveFinishedWorkout } from '../../features/workouts/queries'
import styles from './workouts.module.css'

export default function RemoveFinishedWorkout({ id, onRemoved }: { id: string; onRemoved: () => void }) {
  const confirmation = useConfirmation()
  const remove = useRemoveFinishedWorkout(id, onRemoved)
  return <>
    <button type="button" className={styles.removeFinished} disabled={remove.isPending} onClick={() => confirmation.ask({
      title: 'Remover este treino?',
      description: 'O treino será removido do feed, do histórico e das estatísticas.',
      confirmLabel: 'Remover treino',
      danger: true,
      onConfirm: () => remove.mutate(),
    })}><Trash2 size={17} /> {remove.isPending ? 'Removendo treino…' : 'Remover treino'}</button>
    {remove.isError && <p className={styles.error} role="alert">{remove.error.message}</p>}
    {confirmation.dialog}
  </>
}
