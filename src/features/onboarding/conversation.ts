import { AI_NAME } from '../assistant/aiName'
import { ageInYears, dailyHealthPlan, type Activity, type Gender, type TrainingGoal } from './healthPlan'
import { formatBRL } from './utils'

export const PLUGGY_ENABLED = false
export const onboardingModules = {
  tasks: 'Tarefas', habits: 'Hábitos', finance: 'Finanças', workouts: 'Treino', calendar: 'Calendário',
} as const
export const initialHabits = {
  water: 'Beber água', read: 'Ler', meditation: 'Meditar', sleep: 'Dormir cedo', deepwork: 'Estudar', custom: 'Criar o meu',
} as const
export const challenges = ['Organizar minha rotina', 'Criar constância nos hábitos', 'Controlar meu dinheiro', 'Treinar melhor', 'Falta de tempo', 'Procrastinação']
export const profileGender = { male: 'Masculino', female: 'Feminino', unspecified: 'Prefiro não dizer' }
export const profileActivity = { sedentary: 'Sedentário, passo a maior parte do tempo sentado', moderate: 'Moderado', active: 'Ativo' }
export const trainingTypes = { strength: 'Musculação', running: 'Corrida', hybrid: 'Híbrido', other: 'Outros' }
export const trainingLevels = { beginner: 'Iniciante', intermediate: 'Intermediário', advanced: 'Avançado' }
export const trainingGoals = { lose: 'Perder gordura', maintain: 'Manter', gain: 'Ganhar massa', unknown: 'Ainda não sei' }
export const bankOptions = { connect: 'Conectar banco', manual: 'Prefiro lançar manualmente', later: 'Depois' }
export const calendarOptions = { connect: 'Conectar Google Agenda', later: 'Depois' }
export const notificationOptions = { enable: 'Ativar', later: 'Agora não' }

export type ModuleId = keyof typeof onboardingModules
export type Nutrition = NonNullable<ReturnType<typeof dailyHealthPlan>['nutrition']>
export interface Answers {
  name?: string
  challenge?: string
  modules?: ModuleId[]
  gender?: Gender
  date?: string | null
  height?: number | null
  weight?: number | null
  activity?: Activity | null
  waterMl?: number | null
  trainingType?: keyof typeof trainingTypes | null
  trainingLevel?: keyof typeof trainingLevels | null
  days?: number | null
  goal?: TrainingGoal
  weeklyChange?: number | null
  plan?: Partial<Nutrition> & { waterMl?: number }
  salary?: number | null
  bank?: keyof typeof bankOptions
  habits?: (keyof typeof initialHabits)[]
  customHabit?: string | null
  calendar?: keyof typeof calendarOptions
  notifications?: keyof typeof notificationOptions
}

export const questions = {
  name: `Oi! Eu sou a ${AI_NAME}. Organizo suas tarefas, hábitos, finanças e treino em um lugar só. Leva uns 2 minutos. Como posso chamar você?`,
  challenge: 'Qual é o seu maior desafio hoje?',
  modules: 'Quais partes do Hebbian você quer usar?',
  gender: 'Como você se identifica?',
  date: 'Qual é a sua data de nascimento?',
  height: 'Qual é a sua altura?',
  weight: 'Quanto você pesa hoje?',
  activity: 'Como é seu nível de atividade no dia a dia?',
  waterMl: 'Calculei uma meta de água para você. Quer usar essa ou ajustar?',
  trainingType: 'Que tipo de treino você faz?',
  trainingLevel: 'Qual é seu nível de treino?',
  days: 'Quantos dias por semana você treina?',
  goal: 'Qual é seu objetivo com o treino?',
  weeklyChange: 'Qual variação de peso por semana você quer acompanhar?',
  plan: 'Aqui está a estimativa do seu plano diário. Quer usar os valores ou ajustar?',
  salary: 'Qual é seu salário mensal?',
  bank: 'Quer conectar sua conta bancária para eu lançar os gastos sozinho?',
  habits: 'Quer começar com algum destes hábitos?',
  customHabit: 'Qual hábito você quer criar?',
  calendar: 'Quer conectar o Google Agenda?',
  notifications: 'Quer ativar as notificações?',
  summary: 'Seu Hebbian está pronto!',
} satisfies Record<keyof Answers | 'summary', string>

export type Step = keyof typeof questions
export type Answer = Answers[keyof Answers]
export const onboardingNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
export const waterLabel = (ml: number) => `${onboardingNumber.format(ml / 1000)} L`

export const onboardingOptions: Partial<Record<Step, Record<string, string>>> = {
  challenge: Object.fromEntries(challenges.map((label) => [label, label])),
  gender: profileGender, activity: profileActivity, trainingType: trainingTypes, trainingLevel: trainingLevels,
  days: { '1': '1 dia', '2': '2 dias', '3': '3 dias', '4': '4 dias', '5': '5 dias', '6': '6 dias', '7': '7 dias', unknown: 'Ainda não sei' },
  goal: trainingGoals, bank: bankOptions, calendar: calendarOptions, notifications: notificationOptions,
}
export const onboardingSkips: Partial<Record<Step, string>> = {
  date: 'Prefiro pular', height: 'Prefiro pular', weight: 'Prefiro pular', activity: 'Prefiro pular',
  salary: 'Definir depois', customHabit: 'Prefiro pular', trainingType: 'Prefiro pular', trainingLevel: 'Prefiro pular',
}

export function answerLabel(step: Step, answer: Answer) {
  if (answer === null) return step === 'days' ? 'Ainda não sei' : onboardingSkips[step] ?? 'Definir depois'
  if (step === 'modules') return (answer as NonNullable<Answers['modules']>).map((module) => onboardingModules[module]).join(', ')
  if (step === 'habits') return (answer as NonNullable<Answers['habits']>).map((habit) => initialHabits[habit]).join(', ') || 'Depois'
  if (step === 'waterMl') return waterLabel(Number(answer))
  if (step === 'plan') return Object.keys(answer as object).length ? 'Usar plano ajustado' : 'Usar plano'
  if (step === 'salary') return formatBRL(Number(answer))
  if (step === 'date') return String(answer).split('-').reverse().join('/')
  if (step === 'height' || step === 'weight' || step === 'weeklyChange') return `${onboardingNumber.format(Number(answer))} ${step === 'height' ? 'cm' : 'kg'}`
  return onboardingOptions[step]?.[String(answer)] ?? String(answer)
}

export interface ConversationDraft {
  step: Step
  answers: Answers
  signup?: { provider: 'email'; email: string } | { provider: 'google' }
}
const key = 'hebbian:tally-onboarding:v1'
const notifyKey = 'hebbian:tally-calendar:v1'

export function loadConversation(): ConversationDraft {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (data && typeof data.answers === 'object' && data.answers && Object.hasOwn(questions, data.step)) return data
  } catch { /* Storage may be unavailable. */ }
  return { step: 'name', answers: {} }
}

export function saveConversation(draft: ConversationDraft) {
  localStorage.setItem(key, JSON.stringify(draft))
}

export function clearConversation() {
  localStorage.removeItem(key)
}

export function pendingConversation(email?: string) {
  const draft = loadConversation()
  if (draft.step !== 'summary' || !draft.signup) return null
  if (draft.signup.provider === 'email' && draft.signup.email !== email?.toLowerCase()) return null
  return draft
}

export function markCalendarPending(userId: string, pending: boolean) {
  if (pending) localStorage.setItem(notifyKey, userId)
  else if (localStorage.getItem(notifyKey) === userId) localStorage.removeItem(notifyKey)
}

export function isCalendarPending(userId?: string) {
  try { return !!userId && localStorage.getItem(notifyKey) === userId }
  catch { return false }
}

export function healthPlanFor(answers: Answers) {
  const training = answers.modules?.includes('workouts') === true
  const result = dailyHealthPlan({
    weight: answers.weight ?? undefined, height: answers.height ?? undefined, date: answers.date ?? undefined,
    gender: answers.gender, activity: answers.activity ?? undefined, days: training ? answers.days ?? undefined : undefined,
    goal: training ? answers.goal : undefined, weeklyChange: training ? answers.weeklyChange ?? undefined : undefined,
    waterMl: answers.waterMl ?? undefined,
  })
  return {
    ...result,
    waterMl: answers.plan?.waterMl ?? result.waterMl,
    nutrition: result.nutrition && !result.minor ? { ...result.nutrition, ...answers.plan } : result.nutrition,
  }
}

export function conversationSteps(answers: Answers): Step[] {
  const modules = answers.modules ?? []
  const age = answers.date ? ageInYears(answers.date) : null
  const eligibleProjection = age !== null && age >= 18 && !!answers.weight
  const steps: Step[] = ['name', 'challenge', 'modules', 'gender', 'date', 'height', 'weight', 'activity', 'waterMl']
  if (modules.includes('workouts')) {
    steps.push('trainingType', 'trainingLevel', 'days', 'goal')
    if (eligibleProjection && (answers.goal === 'lose' || answers.goal === 'gain')) steps.push('weeklyChange')
  }
  steps.push('plan')
  if (modules.includes('finance')) steps.push('salary', 'bank')
  if (modules.includes('habits')) {
    steps.push('habits')
    if (answers.habits?.includes('custom')) steps.push('customHabit')
  }
  if (modules.includes('calendar') || modules.includes('tasks')) steps.push('calendar')
  return [...steps, 'notifications', 'summary']
}

export function answersForSave(answers: Answers): Answers {
  return Object.fromEntries(Object.entries(answers).filter(([step]) => conversationSteps(answers).includes(step as Step)))
}
