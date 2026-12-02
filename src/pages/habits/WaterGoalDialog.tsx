import { useState } from 'react'
import Dialog from '../../components/ui/Dialog'
import { useSetWaterGoal, useWater, WATER_DEFAULT } from '../../features/water/queries'
import WaterGoalCard from '../../components/water/WaterGoalCard'
import styles from './habits.module.css'

export default function WaterGoalDialog({ onClose }: { onClose: () => void }) {
  const water = useWater()
  const save = useSetWaterGoal()
  const [goal, setGoal] = useState<number | null>(null)
  const value = goal ?? water.data?.goal ?? WATER_DEFAULT
  return <Dialog title="Meta de água" onClose={onClose} busy={save.isPending}>
    <form className={styles.waterForm} onSubmit={(event) => {
      event.preventDefault()
      if (!save.isPending && goal !== null) save.mutate(value, { onSuccess: onClose })
    }}>
      <WaterGoalCard value={value} onChange={setGoal} />
      {save.isError && <p className={styles.error} role="alert">Não foi possível salvar a meta de água.</p>}
      <button type="submit" className={styles.primary} disabled={save.isPending || goal === null}>Salvar alterações</button>
    </form>
  </Dialog>
}
