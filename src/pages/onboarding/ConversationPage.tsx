import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import AiAvatar, { type AiAvatarState } from '../../components/assistant/AiAvatar'
import { useDevice } from '../../expo/device'
import { AI_NAME } from '../../features/assistant/aiName'
import {
  answerLabel, conversationSteps, loadConversation, onboardingModules, questions, saveConversation,
  trainingGoals, trainingTypes, type Answer, type Answers, type ConversationDraft, type Step,
} from '../../features/onboarding/conversation'
import ConversationControls, { PlanDetails } from './ConversationControls'
import styles from './Conversation.module.css'

export function WelcomePage() {
  const resume = loadConversation().step !== 'name'
  const reduceMotion = useDevice()?.reduceMotion
  return <main className={styles.welcome} data-reduced-motion={reduceMotion}>
    <div className={styles.welcomeMark}><AiAvatar state="idle" size={148} progress={.65} /></div>
    <div className={styles.welcomeCopy}>
      <h1>Hebbian</h1>
      <p>Monte sua rotina com {AI_NAME}.</p>
    </div>
    <div className={styles.welcomeActions}>
      <Link className={styles.primary} to="/onboarding">{resume ? 'Continuar configuração' : 'Começar'} <ArrowRight size={18} /></Link>
      <Link className={styles.secondary} to="/login">Já tenho conta</Link>
    </div>
  </main>
}

function Summary({ answers }: { answers: Answers }) {
  return <div className={styles.summary}>
    <dl className={styles.summaryList}>
      <div><dt>Módulos</dt><dd>{answers.modules?.map((item) => onboardingModules[item]).join(', ')}</dd></div>
      {answers.modules?.includes('workouts') && <div><dt>Treino</dt><dd>
        {[answers.trainingType && trainingTypes[answers.trainingType], answers.days && `${answers.days} × por semana`,
          answers.goal && trainingGoals[answers.goal]].filter(Boolean).join(' · ') || 'A definir'}
      </dd></div>}
      {answers.modules?.includes('finance') && <div><dt>Salário</dt><dd>{answers.salary == null ? 'A definir' : answerLabel('salary', answers.salary)}</dd></div>}
    </dl>
    <PlanDetails answers={answers} />
    <strong className={styles.xp}>+100 XP</strong>
    <Link to="/login?mode=signup" className={styles.primary}>Entrar no Hebbian <ArrowRight size={18} /></Link>
  </div>
}

export default function ConversationPage() {
  const [draft, setDraft] = useState(loadConversation)
  const [phase, setPhase] = useState<'typing' | 'ack' | 'ready'>(() => draft.step === 'summary' ? 'ready' : 'typing')
  const [storageError, setStorageError] = useState(false)
  const page = useRef<HTMLElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const currentTurn = useRef<HTMLDivElement>(null)
  const device = useDevice()
  const steps = conversationSteps(draft.answers)
  const step = steps.includes(draft.step) ? draft.step : steps[0]
  const index = steps.indexOf(step)
  const percent = index / (steps.length - 1)
  const composer = step === 'name' || step === 'date' || step === 'salary' || step === 'customHabit'
  const avatar: AiAvatarState = phase === 'ack' ? 'happy' : phase === 'typing' ? 'thinking' : step === 'summary' ? 'celebrating' : 'idle'

  useEffect(() => {
    if (phase === 'ready') return
    const timer = window.setTimeout(() => setPhase(phase === 'ack' && step !== 'summary' ? 'typing' : 'ready'), phase === 'ack' ? 220 : 300)
    return () => window.clearTimeout(timer)
  }, [phase, step])

  useEffect(() => {
    const log = thread.current
    const turn = currentTurn.current
    if (!log || !turn) return
    const logBounds = log.getBoundingClientRect()
    const bounds = turn.getBoundingClientRect()
    const top = bounds.height + 20 > log.clientHeight
      ? log.scrollTop + bounds.top - logBounds.top - 12 : log.scrollHeight - log.clientHeight
    log.scrollTo({ top, behavior: device?.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [step, phase, device?.reduceMotion])

  useEffect(() => {
    const viewport = window.visualViewport
    const root = page.current
    if (!viewport || !root) return
    const resize = () => {
      if (viewport.scale === 1 && window.innerHeight - viewport.height > 80) {
        root.style.setProperty('--conversation-height', `${viewport.height}px`)
      } else root.style.removeProperty('--conversation-height')
    }
    viewport.addEventListener('resize', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      root.style.removeProperty('--conversation-height')
    }
  }, [])

  function store(next: ConversationDraft, nextPhase: typeof phase) {
    try { saveConversation(next); setStorageError(false) }
    catch { setStorageError(true) }
    setDraft(next)
    setPhase(nextPhase)
  }

  function moveBack() {
    if (index > 0) store({ ...draft, step: steps[index - 1], signup: undefined }, 'ready')
  }

  function reply(answer: Answer) {
    if (phase !== 'ready' || step === 'summary') return
    const answers: Answers = { ...draft.answers, [step]: answer }
    const nextSteps = conversationSteps(answers)
    const next = nextSteps[nextSteps.indexOf(step) + 1] ?? 'summary'
    store({ step: next, answers }, 'ack')
  }

  function message(key: Step, recent = false) {
    const answer = key === 'summary' ? undefined : draft.answers[key]
    const question = key === 'waterMl' && !draft.answers.weight
      ? 'Podemos começar com uma meta padrão de água. Quer usar essa ou ajustar?' : questions[key]
    return <div key={key} className={styles.turn} data-recent={recent || undefined} data-current={key === step || undefined}>
      <div className={styles.bubble}>{question}</div>
      {key !== step && answer !== undefined && <div className={styles.reply}>{answerLabel(key, answer)}</div>}
    </div>
  }

  const activeControls = phase === 'ready' && (step === 'summary' ? <Summary answers={draft.answers} />
    : <ConversationControls key={step} step={step} answers={draft.answers} submit={reply} />)

  return <main className={styles.page} ref={page} data-reduced-motion={device?.reduceMotion}>
    <header className={styles.header}>
      <div className={styles.progressTrack}>
        <progress value={index} max={steps.length - 1} aria-label="Progresso do onboarding" />
        <span style={{ '--completion': percent } as CSSProperties} aria-hidden="true" />
      </div>
      <div className={styles.headerRow}>
        {index > 0 ? <button className={styles.back} type="button" onClick={moveBack} aria-label="Voltar"><ArrowLeft size={20} /></button>
          : <Link className={styles.back} to="/welcome" aria-label="Voltar"><ArrowLeft size={20} /></Link>}
        <div className={styles.guide}>
          {index > 0 && <AiAvatar state={avatar} size={38} progress={percent} />}
          <h1>{AI_NAME}</h1>
        </div>
      </div>
    </header>
    <div className={styles.thread} ref={thread} role="log" aria-label="Conversa">
      {index === 0 && <div className={styles.opening}><AiAvatar state={avatar} size={148} progress={percent} /></div>}
      {steps.slice(0, index).map((key, position) => message(key, position === index - 1 && phase !== 'ready'))}
      <div className={styles.activeTurn} ref={currentTurn}>
        {phase === 'ready' ? message(step) : <div className={styles.typing} role="status">
          <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span><span>Digitando…</span>
        </div>}
        {!composer && activeControls && <div key={step} className={styles.inlineControls} aria-live="off">{activeControls}</div>}
      </div>
    </div>
    {(storageError || composer && activeControls) && <div className={styles.response}>
      {storageError && <p className={styles.error} role="alert">O aparelho não conseguiu guardar o progresso. Mantenha esta página aberta para continuar.</p>}
      {composer && activeControls}
    </div>}
  </main>
}
