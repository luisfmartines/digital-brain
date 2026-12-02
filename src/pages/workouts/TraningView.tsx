import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, BrainCircuit, MoreHorizontal, Pencil, Play, Plus, Share2, Timer, TrendingUp } from 'lucide-react'
import { localDateStr } from '../../lib/date'
import { AI_NAME } from '../../features/assistant/aiName'
import FloatingAction from '../../components/ui/FloatingAction'
import ActionSheet from '../../components/ui/ActionSheet'
import { useConfirmation } from '../../components/ui/useConfirmation'
import {
  useActiveWorkout, useDeleteRoutine, useRoutines, useStartWorkout, type Routine,
} from '../../features/workouts/queries'
import RoutineThumbnailStack from './RoutineThumbnailStack'
import RoutinePublisher from './RoutinePublisher'
import WorkoutTimeline from './WorkoutTimeline'
import styles from './workouts.module.css'

export default function TrainingView() {
  const navigate = useNavigate()
  const routineList = useRoutines()
  const routines = routineList.data ?? []
  const active = useActiveWorkout().data
  const start = useStartWorkout()
  const remove = useDeleteRoutine()
  const confirmation = useConfirmation()
  const [publishing, setPublishing] = useState<Routine | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [registerDay, setRegisterDay] = useState<string | null>(null)

  const go = (routine?: Routine) => start.mutate(routine, { onSuccess: (id) => navigate(`/workouts/active/${id}`, { viewTransition: true }) })
  const renderRoutines = () => {
    return (
      <section className={styles.routineSection} aria-label="Meus treinos">
        <div className={styles.trainingHeading}>
          <h1>Meus treinos</h1>
        </div>

        {routineList.isPending && <p className={styles.loading} role="status">Carregando rotinas…</p>}
        {routineList.isError && <p className={styles.error} role="alert">Não foi possível carregar as rotinas. <button type="button" onClick={() => routineList.refetch()}>Tentar novamente</button></p>}
        {routineList.isSuccess && routines.length === 0 && <p className={styles.empty}>Crie uma rotina para salvar os exercícios que você costuma fazer.</p>}

        {routines.length > 0 && (
          <ul className={styles.routineGrid} aria-label="Rotinas de treino">
            {routines.map((routine) => {
              const count = routine.routine_exercises.length
              const isOpen = menuId === routine.id
              return (
                <li key={routine.id} className={styles.routine}>
                  <div className={styles.rHead}>
                    <RoutineThumbnailStack exercises={routine.routine_exercises} />
                    <div className={styles.menuWrap}
                      onBlur={(event) => {
                        if (isOpen && !event.currentTarget.contains(event.relatedTarget)) setMenuId(null)
                      }}
                      onKeyDown={(event) => {
                        if (isOpen && event.key === 'Escape') {
                          event.stopPropagation()
                          setMenuId(null)
                          event.currentTarget.querySelector('button')?.focus()
                        }
                      }}>
                      <button type="button" className={styles.routineMenu} aria-label={`Opções de ${routine.name}`} aria-expanded={isOpen}
                        onClick={() => setMenuId((id) => id === routine.id ? null : routine.id)}><MoreHorizontal size={20} /></button>
                      {isOpen && (
                        <div className={styles.routineMenuItems}>
                          <Link to={`/workouts/routines/${routine.id}/edit`} viewTransition><Pencil size={14} /> Editar rotina</Link>
                          <button type="button" className={styles.shareRoutine} onClick={() => { setMenuId(null); setPublishing(routine) }}><Share2 size={14} /> Publicar rotina</button>
                          <button type="button" onClick={() => {
                            setMenuId(null)
                            confirmation.ask({ title: 'Excluir rotina?', description: routine.name, danger: true, confirmLabel: 'Excluir rotina',
                              onConfirm: () => remove.mutate(routine.id) })
                          }}>Excluir rotina</button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={styles.routineInfo}>
                    <h2 aria-label={routine.name}>
                      <Link className={styles.routinePreviewHit} to={`/workouts/routines/${routine.id}`}
                        aria-label={`Pré-visualizar ${routine.name}`} viewTransition>{routine.name}</Link>
                    </h2>
                    <small>{count} {count === 1 ? 'exercício' : 'exercícios'}</small>
                  </div>
                  <button type="button" className={`${styles.routineAction} ${styles.quickStart}`} onClick={() => go(routine)}
                    disabled={start.isPending} aria-label={`Iniciar ${routine.name}`}><Play size={14} /> Iniciar</button>
                </li>
              )
            })}
          </ul>
        )}

        {confirmation.dialog}
        {remove.isError && <p role="alert" className={styles.error}>Não foi possível excluir a rotina.</p>}
      </section>
    )
  }

  return (
    <>
      {active && (
        <button type="button" className={styles.banner} onClick={() => navigate(`/workouts/active/${active.id}`, { viewTransition: true })}>
          <i className={styles.liveDot} />
          <span className={styles.rText}><strong>Treino em andamento</strong><small>{active.name}</small></span>
          <span className={styles.resume}>Retomar</span>
        </button>
      )}
      {start.isError && !registerDay && <p className={styles.error} role="alert">Não foi possível iniciar o treino. Tente novamente.</p>}
      <WorkoutTimeline onRegister={(day) => { start.reset(); setRegisterDay(day) }} renderRoutines={renderRoutines} />
      <div className={styles.trainingTools}>
        <Link to="/workouts/stats?tab=charts" className={styles.routineAction} viewTransition><TrendingUp size={15} /> Estatísticas</Link>
      </div>

      <FloatingAction icon={Plus} label="Adicionar treino" onClick={() => { start.reset(); setCreating(true) }} />
      {publishing && <RoutinePublisher routine={publishing} onClose={() => setPublishing(null)}
        onPublished={() => { setPublishing(null); navigate('/?tab=feed&section=friends', { viewTransition: true }) }} />}
      {creating && <ActionSheet title="Adicionar treino" onClose={() => setCreating(false)} busy={start.isPending}>
        <Link to="/workouts/library" viewTransition><BookOpen size={21} /><span><strong>Biblioteca de treinos</strong></span></Link>
        <Link to="/workouts/routines/new" viewTransition><Pencil size={21} /><span><strong>Montar minha rotina</strong><small>Escolha os exercícios e as séries.</small></span></Link>
        <Link to="/?tally=open" viewTransition state={{ prompt: 'Quero montar uma rotina de treino. Antes de criar, pergunte meu objetivo, experiência e quantos dias posso treinar.' }}>
          <BrainCircuit size={21} /><span><strong>Montar com a {AI_NAME}</strong><small>Monte uma rotina a partir do seu objetivo.</small></span>
        </Link>
        {active ? <Link to={'/workouts/active/' + active.id} viewTransition><Play size={21} /><span><strong>Retomar treino</strong><small>{active.name}</small></span></Link>
          : <button type="button" onClick={() => go()} disabled={start.isPending}><Timer size={21} /><span><strong>Iniciar treino vazio</strong><small>Adicione os exercícios durante o treino.</small></span></button>}
        {start.isError && <p role="alert">Não foi possível iniciar o treino. Tente novamente.</p>}
      </ActionSheet>}
      {registerDay && <ActionSheet title="Registrar novo treino" onClose={() => setRegisterDay(null)} busy={start.isPending}>
        {active ? <>
          <p>Finalize seu treino em andamento para iniciar outro.</p>
          <Link to={`/workouts/active/${active.id}`} viewTransition><Play size={21} /><span><strong>Retomar treino</strong><small>{active.name}</small></span></Link>
        </> : <>
          {registerDay !== localDateStr() && <p>O novo treino ficará na data em que você concluir.</p>}
          <button type="button" onClick={() => go()} disabled={start.isPending}><Timer size={21} /><span><strong>Iniciar treino vazio</strong><small>Adicione os exercícios durante o treino.</small></span></button>
          {routineList.isPending && <p role="status">Carregando rotinas…</p>}
          {routineList.isError && <button type="button" onClick={() => routineList.refetch()}>Recarregar rotinas</button>}
          {routines.map((routine) => <button key={routine.id} type="button" onClick={() => go(routine)} disabled={start.isPending}>
            <div className={styles.sheetThumbs}><RoutineThumbnailStack exercises={routine.routine_exercises} /></div>
            <span><strong>{routine.name}</strong><small>{routine.routine_exercises.length} {routine.routine_exercises.length === 1 ? 'exercício' : 'exercícios'}</small></span>
          </button>)}
        </>}
        {start.isError && <p role="alert">Não foi possível iniciar o treino. Tente novamente.</p>}
      </ActionSheet>}
    </>
  )
}
