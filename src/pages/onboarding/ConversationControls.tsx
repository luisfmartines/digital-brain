import { useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUp, BookOpen, CalendarDays, Check, ChevronRight, Droplet, Dumbbell, Flame, ListChecks, Wallet, type LucideIcon } from 'lucide-react'
import {
  healthPlanFor, initialHabits, notificationOptions, onboardingModules, onboardingNumber as decimal,
  onboardingOptions as options, onboardingSkips as skips, PLUGGY_ENABLED, waterLabel, type Answer, type Answers, type Step,
} from '../../features/onboarding/conversation'
import { ageInYears, CM_PER_INCH, POUNDS_PER_KG, weightProjection } from '../../features/onboarding/healthPlan'
import { useDevice } from '../../expo/device'
import WaterGoalCard from '../../components/water/WaterGoalCard'
import styles from './Conversation.module.css'

function Next({ children = 'Continuar', disabled }: { children?: ReactNode; disabled?: boolean }) {
  return <button type="submit" className={styles.primary} disabled={disabled}>{children}</button>
}

function Skip({ label = 'Prefiro pular', action }: { label?: string; action: () => void }) {
  return <button type="button" className={styles.secondary} onClick={action}>{label}</button>
}

function InputQuestion({ step, value, submit }: { step: 'name' | 'date' | 'salary' | 'customHabit'; value: Answer; submit: (value: Answer) => void }) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const [error, setError] = useState('')
  const label = { name: 'Seu nome', date: 'Data de nascimento', salary: 'Salário mensal em R$', customHabit: 'Nome do hábito' }[step]
  function proceed(event: FormEvent) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) { setError('Preencha o campo para continuar.'); return }
    if (step === 'date' && ageInYears(trimmed) === null) { setError('Informe uma data de nascimento válida.'); return }
    if (step === 'salary') {
      const brazilian = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(trimmed) || trimmed.includes(',')
      const normalized = brazilian ? trimmed.replaceAll('.', '').replace(',', '.') : trimmed
      const number = Number(normalized)
      if (!/^\d+(\.\d{1,2})?$/.test(normalized) || number > 100_000_000) { setError('Informe um valor válido em reais.'); return }
      submit(Math.round(number * 100) / 100)
    } else submit(trimmed)
  }
  return <form className={styles.composerShell} onSubmit={proceed}>
    <label className={styles.composerField}>{label}
      <input type={step === 'date' ? 'date' : 'text'} inputMode={step === 'salary' ? 'decimal' : undefined}
        autoComplete={step === 'name' ? 'given-name' : step === 'date' ? 'bday' : 'off'}
        maxLength={step === 'salary' ? 16 : 60} value={text} onChange={(event) => { setText(event.target.value); setError('') }} />
    </label>
    {error && <small role="alert" className={styles.error}>{error}</small>}
    <div className={styles.composerActions}>
      {skips[step] && <Skip label={skips[step]} action={() => submit(null)} />}
      <button type="submit" className={styles.primary}>Continuar <ArrowUp size={17} aria-hidden="true" /></button>
    </div>
  </form>
}

const wheelRow = 32
const feetAndInches = (value: number) => `${Math.floor(value / 12)}′ ${value % 12}″`

function MeasureWheel({ value, min, max, increment, label, imperialHeight, onChange }: {
  value: number; min: number; max: number; increment: number; label: string; imperialHeight: boolean
  onChange: (value: number) => void
}) {
  const wheel = useRef<HTMLDivElement>(null)
  const values = useMemo(() => Array.from({ length: Math.floor((max - min) / increment) + 1 }, (_, index) =>
    min + index * increment), [min, max, increment])
  const selected = Math.max(0, Math.min(values.length - 1, Math.round((value - min) / increment) || 0))
  const format = imperialHeight ? feetAndInches : decimal.format

  useLayoutEffect(() => {
    const element = wheel.current
    if (element && Math.round(element.scrollTop / wheelRow) !== selected) element.scrollTop = selected * wheelRow
  }, [selected])

  function select(index: number) {
    onChange(values[Math.max(0, Math.min(values.length - 1, index))])
  }

  return <div className={styles.wheelFrame}>
    <div className={styles.wheel} ref={wheel} role="slider" tabIndex={0} aria-label={label} aria-orientation="vertical"
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={values[selected]} aria-valuetext={format(values[selected])}
      onScroll={(event) => {
        const next = Math.round(event.currentTarget.scrollTop / wheelRow)
        if (next !== selected) select(next)
      }}
      onClick={(event) => {
        const target = event.target
        if (target instanceof HTMLElement && target.dataset.wheelIndex !== undefined) select(Number(target.dataset.wheelIndex))
      }}
      onKeyDown={(event) => {
        const keys: Record<string, number> = {
          ArrowUp: selected + 1, ArrowRight: selected + 1, ArrowDown: selected - 1, ArrowLeft: selected - 1,
          PageUp: selected + 5, PageDown: selected - 5, Home: 0, End: values.length - 1,
        }
        if (!Object.hasOwn(keys, event.key)) return
        event.preventDefault()
        select(keys[event.key])
      }}>
      {values.map((item, index) => <div className={styles.wheelValue} key={item} aria-hidden="true"
        data-wheel-index={index} data-selected={index === selected || undefined}>{format(item)}</div>)}
    </div>
  </div>
}

function Measures({ step, value, submit }: { step: 'height' | 'weight'; value: Answer; submit: (value: Answer) => void }) {
  const height = step === 'height'
  const unitLabel = height ? 'cm' : 'kg'
  const alternate = height ? 'ft' : 'lb'
  const factor = height ? CM_PER_INCH * 12 : 1 / POUNDS_PER_KG
  const min = height ? 60 : 15
  const max = height ? 250 : 400
  const [unit, setUnit] = useState(unitLabel)
  const [metric, setMetric] = useState(value == null ? (height ? 170 : 70) : Number(value))
  const [error, setError] = useState(false)
  const imperialHeight = height && unit === alternate
  const inches = Number.isFinite(metric) ? Math.round(metric / CM_PER_INCH) : 0
  const displayed = unit === unitLabel ? metric : Math.round(metric / factor * 10) / 10
  const wheelFactor = imperialHeight ? CM_PER_INCH : unit === unitLabel ? 1 : factor
  const wheelIncrement = height ? 1 : .5
  return <form className={`${styles.controls} ${styles.measure}`} onSubmit={(event) => {
    event.preventDefault()
    if (!Number.isFinite(metric) || metric < min || metric > max) { setError(true); return }
    submit(Math.round(metric * 10) / 10)
  }}>
    <div className={styles.units} role="group" aria-label="Unidade">
      {[unitLabel, alternate].map((option) => <button type="button" key={option} aria-pressed={unit === option} onClick={() => setUnit(option)}>{option}</button>)}
    </div>
    {imperialHeight ? <div className={styles.measureRow}>
      <label className={styles.field}>Pés<input type="number" min={1} max={8} step={1} value={Math.floor(inches / 12)}
        onChange={(event) => { setError(false); setMetric((event.target.valueAsNumber * 12 + inches % 12) * CM_PER_INCH) }} /></label>
      <label className={styles.field}>Polegadas<input type="number" min={0} max={11} step={1} value={inches % 12}
        onChange={(event) => { setError(false); setMetric((Math.floor(inches / 12) * 12 + event.target.valueAsNumber) * CM_PER_INCH) }} /></label>
    </div> : <label className={styles.field}>{height ? 'Altura' : 'Peso'} ({unit})
      <input type="number" step="any" inputMode="decimal" value={Number.isFinite(displayed) ? displayed : ''}
        onChange={(event) => { setError(false); setMetric(event.target.valueAsNumber * (unit === unitLabel ? 1 : factor)) }} />
    </label>}
    <MeasureWheel key={unit} value={metric / wheelFactor} min={Math.ceil(min / wheelFactor / wheelIncrement) * wheelIncrement}
      max={Math.floor(max / wheelFactor / wheelIncrement) * wheelIncrement} increment={wheelIncrement}
      label={`Ajuste em ${unit}`} imperialHeight={imperialHeight}
      onChange={(selection) => { setError(false); setMetric(selection * wheelFactor) }} />
    {error && <small className={styles.error} role="alert">Informe um valor entre {min} e {max} {unitLabel}.</small>}
    <div className={styles.actions}><Next /><Skip action={() => submit(null)} /></div>
  </form>
}

const multiIcons: Record<string, LucideIcon> = {
  tasks: ListChecks, habits: Flame, finance: Wallet, workouts: Dumbbell, calendar: CalendarDays, water: Droplet, read: BookOpen,
}

function MultiQuestion({ step, answers, submit }: { step: 'modules' | 'habits'; answers: Answers; submit: (value: Answer) => void }) {
  const items = step === 'modules' ? onboardingModules : initialHabits
  const [selected, setSelected] = useState<string[]>(answers[step] ?? [])
  return <form className={styles.controls} onSubmit={(event) => { event.preventDefault(); submit(selected as Answer) }}>
    <div className={styles.choices}>
      {Object.entries(items).map(([id, label]) => {
        const chosen = selected.includes(id)
        const Icon = multiIcons[id]
        return <button key={id} type="button" aria-pressed={chosen}
          onClick={() => setSelected((current) => chosen ? current.filter((option) => option !== id) : [...current, id])}>
          {Icon && <Icon size={17} aria-hidden="true" />}
          <span>{label}</span><span className={styles.check} aria-hidden="true">{chosen && <Check size={13} />}</span>
        </button>
      })}
    </div>
    <div className={styles.actions}><Next disabled={step === 'modules' && !selected.length} />
      {step === 'habits' && <Skip label="Depois" action={() => submit([])} />}
    </div>
  </form>
}

function Projection({ answers, submit }: { answers: Answers; submit: (value: Answer) => void }) {
  const [change, setChange] = useState(answers.weeklyChange ?? .5)
  const points = weightProjection(answers.weight!, change, answers.goal === 'lose' ? 'lose' : 'gain')
  const span = Math.max(...points) - Math.min(...points) || 1
  const coordinates = points.map((weight, week) => `${12 + week * 32},${86 - (weight - Math.min(...points)) / span * 68}`)
  return <form className={styles.controls} onSubmit={(event) => { event.preventDefault(); submit(change) }}>
    <label className={styles.range}>{decimal.format(change)} kg por semana
      <input type="range" min={.25} max={1} step={.25} value={change} onChange={(event) => setChange(event.target.valueAsNumber)} aria-label="Variação semanal em kg" />
    </label>
    <figure className={styles.chart}>
      <svg viewBox="0 0 280 104" role="img" aria-label={`Projeção do peso nas próximas oito semanas`}>
        <path d="M12 18H268M12 52H268M12 86H268" />
        <polygon points={`12,86 ${coordinates.join(' ')} 268,86`} />
        <polyline pathLength={1} points={coordinates.join(' ')} />
        {coordinates.filter((_, week) => week === 0 || week === 8).map((point) => {
          const [cx, cy] = point.split(',')
          return <circle key={point} cx={cx} cy={cy} r="4" />
        })}
      </svg>
      <figcaption><span>Hoje · {decimal.format(points[0])} kg</span><span>8 semanas · {decimal.format(points.at(-1)!)} kg</span></figcaption>
    </figure>
    <div className={styles.actions}><Next /><Skip action={() => submit(null)} /></div>
  </form>
}

const nutritionLabels = { calories: 'Calorias', protein: 'Proteína', carbs: 'Carboidratos', fat: 'Gordura' } as const

export function PlanDetails({ answers }: { answers: Answers }) {
  const plan = healthPlanFor(answers)
  return <div className={styles.metrics}>
    <div><span>Água</span><strong>{waterLabel(plan.waterMl)}</strong></div>
    {Object.entries(nutritionLabels).map(([key, label]) => <div key={key}>
      <span>{label}</span><strong>{plan.nutrition ? `${decimal.format(plan.nutrition[key as keyof typeof nutritionLabels])} ${key === 'calories' ? 'kcal' : 'g'}` : 'A definir'}</strong>
    </div>)}
  </div>
}

function PlanQuestion({ step, answers, submit }: { step: 'waterMl' | 'plan'; answers: Answers; submit: (value: Answer) => void }) {
  const waterOnly = step === 'waterMl'
  const original = healthPlanFor({ ...answers, plan: waterOnly ? undefined : answers.plan })
  const suggested = waterOnly ? healthPlanFor({ ...answers, waterMl: undefined, plan: undefined }).waterMl : undefined
  const [adjust, setAdjust] = useState(false)
  const [metrics, setMetrics] = useState(() => ({ ...original.nutrition, waterMl: original.waterMl }))
  const editor = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    editor.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [adjust])
  return <div className={styles.controls}>
    {waterOnly ? <>
      {!adjust && <WaterGoalCard value={original.waterMl} suggested={answers.weight && original.waterMl !== suggested ? suggested : undefined} />}
      <div className={styles.metrics}><div><span>IMC</span><strong>{original.bmi === null ? 'A definir' : decimal.format(original.bmi)}</strong></div></div>
    </> : <PlanDetails answers={answers} />}
    {!waterOnly && original.minor && <p className={styles.note}>Mostrei calorias de manutenção. Se quiser mudar sua alimentação, converse com um profissional de saúde.</p>}
    {!waterOnly && !original.nutrition && <p className={styles.note}>Posso calcular calorias e macros quando você informar idade, altura e peso.</p>}
    {!adjust ? <div className={styles.actions}>
      <button type="button" className={styles.primary} onClick={() => submit(waterOnly ? original.waterMl : answers.plan ?? {})}>{waterOnly ? 'Ok, usar essa' : 'Usar este plano'}</button>
      <Skip label="Ajustar" action={() => setAdjust(true)} />
    </div> : <form className={styles.controls} ref={editor} onSubmit={(event) => {
      event.preventDefault()
      submit(waterOnly ? metrics.waterMl : metrics)
    }}>
      <WaterGoalCard value={metrics.waterMl} suggested={suggested} onChange={(waterMl) => setMetrics({ ...metrics, waterMl })} />
      {!waterOnly && original.nutrition && !original.minor && <div className={styles.measureRow}>
        {Object.entries(nutritionLabels).map(([id, label]) => {
          const field = id as keyof typeof nutritionLabels
          return <label className={styles.field} key={id}>{label} ({id === 'calories' ? 'kcal' : 'g'})
            <input type="number" required min={id === 'calories' ? Math.ceil(original.bmr!) : 0} max={id === 'calories' ? 15000 : 3000} step={1}
              value={Number.isFinite(metrics[field]) ? metrics[field] : ''} onChange={(event) => setMetrics({ ...metrics, [field]: event.target.valueAsNumber })} />
          </label>
        })}
      </div>}
      <div className={styles.actions}><Next>Usar ajuste</Next><Skip label="Cancelar" action={() => {
        setMetrics({ ...original.nutrition, waterMl: original.waterMl })
        setAdjust(false)
      }} /></div>
    </form>}
  </div>
}

export default function ConversationControls({ step, answers, submit }: { step: Step; answers: Answers; submit: (value: Answer) => void }) {
  const device = useDevice()
  const [bankPreview, setBankPreview] = useState(false)
  const [requestingNotifications, setRequestingNotifications] = useState(false)
  const [permissionMessage, setPermissionMessage] = useState('')
  const value = step === 'summary' ? undefined : answers[step]
  if (step === 'name' || step === 'date' || step === 'salary' || step === 'customHabit') return <InputQuestion step={step} value={value} submit={submit} />
  if (step === 'height' || step === 'weight') return <Measures step={step} value={value} submit={submit} />
  if (step === 'modules' || step === 'habits') return <MultiQuestion step={step} answers={answers} submit={submit} />
  if (step === 'waterMl' || step === 'plan') return <PlanQuestion step={step} answers={answers} submit={submit} />
  if (step === 'weeklyChange') return <Projection answers={answers} submit={submit} />
  if (step === 'notifications') return <div className={styles.controls}>
    {permissionMessage && <p className={styles.note} role="status">{permissionMessage}</p>}
    <div className={styles.chips}>
      <button type="button" disabled={requestingNotifications} onClick={async () => {
        if (permissionMessage) { submit('enable'); return }
        setRequestingNotifications(true)
        try {
          const granted = device ? await device.requestNotifications?.() : 'Notification' in window ? (await Notification.requestPermission()) === 'granted' : undefined
          if (granted) submit('enable')
          else setPermissionMessage('A permissão ainda não está ativa neste aparelho. Você pode ativá-la depois nas configurações.')
        } catch {
          setPermissionMessage('Não consegui pedir a permissão neste aparelho.')
        } finally {
          setRequestingNotifications(false)
        }
      }}>{permissionMessage ? 'Continuar' : notificationOptions.enable}</button>
      <button type="button" disabled={requestingNotifications} onClick={() => submit('later')}>{notificationOptions.later}</button>
    </div>
  </div>
  if (step === 'bank' && bankPreview) return <div className={styles.controls}>
    <p className={styles.note} role="status">{PLUGGY_ENABLED ? 'Escolha seu banco.' : 'Em breve. Vou guardar sua preferência por conectar o banco.'}</p>
    <div className={styles.actions}><button type="button" className={styles.primary} onClick={() => submit('connect')}>Continuar</button>
      <Skip label="Voltar às opções" action={() => setBankPreview(false)} /></div>
  </div>
  return <div className={styles.choices}>
    {Object.entries(options[step] ?? {}).map(([id, label]) => <button type="button" key={id} aria-pressed={value === id ? true : undefined}
      onClick={() => step === 'bank' && id === 'connect' ? setBankPreview(true) : submit(step === 'days' ? id === 'unknown' ? null : Number(id) : id)}>
      <span>{label}</span><ChevronRight size={16} aria-hidden="true" />
    </button>)}
    {skips[step] && <Skip label={skips[step]} action={() => submit(null)} />}
  </div>
}
