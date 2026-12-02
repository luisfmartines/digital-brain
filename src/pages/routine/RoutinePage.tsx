import { Link, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../features/profile/useProfile'
import TasksPage from '../tasks/TasksPage'
import HabitsPage from '../habits/HabitsPage'
import WaterGoalDialog from '../habits/WaterGoalDialog'
import styles from './Routine.module.css'

type Tab = 'tasks' | 'habits'

const TABS: { id: Tab; label: string }[] = [
  { id: 'tasks', label: 'Tarefas' },
  { id: 'habits', label: 'Hábitos' },
]

export default function RoutinePage() {
  const profile = useProfile()
  const [params, setParams] = useSearchParams()
  const modules: string[] = profile.data?.enabled_modules ?? []
  const tabs = TABS.filter((t) => modules.includes(t.id))
  const requested = params.get('tab')
  const tab = tabs.find((t) => t.id === requested)?.id ?? tabs[0]?.id
  const waterEditor = tab !== 'habits' && params.get('edit') === 'water' &&
    <WaterGoalDialog onClose={() => setParams(tab ? { tab } : {}, { replace: true })} />

  if (profile.isPending) return <p role="status">Carregando rotina…</p>
  if (profile.isError) return <p role="alert">Não foi possível carregar seus módulos ativos.</p>
  if (!tab) return <div className={styles.page}>{waterEditor}<p>Ative Hábitos ou Tarefas para montar sua rotina.</p><Link to="/profile#modules">Gerenciar módulos</Link></div>

  return (
    <div className={styles.page}>
      {tabs.length > 1 && (
        <div className={styles.tabs} role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? styles.tabOn : styles.tab}
              onClick={() => setParams({ tab: t.id }, { replace: true })}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {tab === 'habits' ? <HabitsPage /> : <TasksPage />}
      {waterEditor}
    </div>
  )
}
