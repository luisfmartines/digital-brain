import { Navigate, useSearchParams } from 'react-router-dom'
import TrainingView from './TraningView'
import RankingView from './RankingView'
import styles from './workouts.module.css'

const TABS = [
  { id: 'train', label: 'Treinamento' },
  { id: 'ranking', label: 'Classificação' },
]

export default function WorkoutsPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find(({ id }) => id === params.get('tab'))?.id ?? 'train'

  if (params.get('tab') === 'feed') return <Navigate to="/?tab=feed&section=friends" replace />

  return (
    <div className={styles.page}>
      <div className={styles.tabs + ' ' + styles.trainingTabs} role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? styles.tabOn : styles.tab} onClick={() => {
            if (tab === t.id) return
            const next = new URLSearchParams(params)
            next.set('tab', t.id)
            setParams(next, { replace: true, preventScrollReset: true, viewTransition: true })
          }}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'ranking' ? <RankingView /> : <TrainingView />}
    </div>
  )
}
