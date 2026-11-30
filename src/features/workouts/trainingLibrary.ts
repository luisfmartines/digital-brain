const EXERCISES = {
  squat: ['bTpEUcm', 'Agachamento com barra baixa', 'quads', 'Barra'],
  bench: ['EIeI8Vf', 'Supino reto', 'chest', 'Barra'],
  lat: ['LEprlgG', 'Puxada frontal', 'back', 'Polia'],
  cableRow: ['A3P4O0R', 'Remada sentada', 'back', 'Polia'],
  curlLeg: ['C5jncD2', 'Flexão de pernas em pé', 'hamstrings', 'Máquina'],
  lateral: ['DsgkuIt', 'Elevação lateral', 'shoulders', 'Halteres'],
  curl: ['25GPyDY', 'Rosca direta', 'biceps', 'Barra'],
  overhead: ['znQUdHY', 'Desenvolvimento sentado', 'shoulders', 'Halteres'],
  stiff: ['rR0LJzx', 'Stiff com halteres', 'hamstrings', 'Halteres'],
  press: ['10Z2DXU', 'Leg press 45°', 'quads', 'Máquina'],
  pushUp: ['I4hDWkc', 'Flexão de braços', 'chest', 'Peso corporal'],
  inclinePushUp: ['B1EVP9F', 'Flexão inclinada', 'chest', 'Peso corporal'],
  reachSquat: ['QChZi3x', 'Agachamento com alcance', 'quads', 'Peso corporal'],
  bridge: ['u0cNiij', 'Ponte de glúteos', 'glutes', 'Peso corporal'],
  bridgeMarch: ['GibBPPg', 'Ponte de glúteos com marcha', 'glutes', 'Peso corporal'],
  climber: ['RJgzwny', 'Escalador', 'core', 'Peso corporal'],
  dumbbellRow: ['BJ0Hz5L', 'Remada curvada', 'back', 'Halteres'],
  lunge: ['ecl28tP', 'Avanço com halter', 'quads', 'Halteres'],
  crunch: ['cJgSTmh', 'Abdominal oblíquo', 'core', 'Peso corporal'],
  calf: ['6HmFgmx', 'Elevação de panturrilha no degrau', 'calves', 'Peso corporal'],
  triceps: ['9tvVVM9', 'Tríceps na polia', 'triceps', 'Polia'],
  pullUp: ['5ipN0iE', 'Barra fixa assistida', 'back', 'Máquina'],
  dumbbellBench: ['SpYC0Kp', 'Supino com halteres', 'chest', 'Halteres'],
  deadlift: ['ila4NZS', 'Levantamento terra', 'hamstrings', 'Barra'],
  reverseFly: ['EAs3xL9', 'Crucifixo invertido', 'shoulders', 'Halteres'],
  jumpSquat: ['LIlE5Tn', 'Agachamento com salto', 'quads', 'Peso corporal'],
  deadBug: ['iny3m5y', 'Dead bug', 'core', 'Peso corporal'],
  incline: ['3TZduzM', 'Supino inclinado', 'chest', 'Barra'],
  stepUp: ['aXtJhlg', 'Subida no banco', 'quads', 'Halteres'],
} as const

type ExerciseKey = keyof typeof EXERCISES
type Goal = 'Força' | 'Hipertrofia' | 'Condicionamento'
type Level = 'Iniciante' | 'Intermediário' | 'Avançado'
type Location = 'Academia' | 'Em casa'
type Day = 'Segunda' | 'Terça' | 'Quarta' | 'Quinta' | 'Sexta' | 'Sábado'
type Template = { name: string; focus: string; moves: ExerciseKey[] }

const fullA: Template = { name: 'Corpo inteiro A', focus: 'Corpo inteiro', moves: ['squat', 'bench', 'lat', 'curlLeg', 'lateral', 'deadBug'] }
const fullB: Template = { name: 'Corpo inteiro B', focus: 'Corpo inteiro', moves: ['stiff', 'press', 'dumbbellBench', 'cableRow', 'calf', 'curl'] }
const upper: Template = { name: 'Superiores', focus: 'Peito, costas e braços', moves: ['bench', 'cableRow', 'overhead', 'lat', 'triceps', 'curl'] }
const lower: Template = { name: 'Inferiores', focus: 'Pernas e glúteos', moves: ['squat', 'stiff', 'press', 'curlLeg', 'calf'] }
const push: Template = { name: 'Empurrar', focus: 'Peito, ombros e tríceps', moves: ['bench', 'incline', 'overhead', 'lateral', 'triceps'] }
const pull: Template = { name: 'Puxar', focus: 'Costas e bíceps', moves: ['lat', 'cableRow', 'pullUp', 'reverseFly', 'curl'] }
const legs: Template = { name: 'Pernas', focus: 'Pernas e glúteos', moves: ['press', 'stiff', 'lunge', 'curlLeg', 'calf'] }
const chest: Template = { name: 'Peito e tríceps', focus: 'Peito e tríceps', moves: ['bench', 'incline', 'dumbbellBench', 'triceps'] }
const back: Template = { name: 'Costas e bíceps', focus: 'Costas e bíceps', moves: ['pullUp', 'cableRow', 'dumbbellRow', 'curl'] }
const shoulders: Template = { name: 'Ombros e abdômen', focus: 'Ombros e abdômen', moves: ['overhead', 'lateral', 'reverseFly', 'crunch', 'deadBug'] }
const strengthA: Template = { name: 'Agachamento e supino', focus: 'Força de base', moves: ['squat', 'bench', 'cableRow', 'deadBug'] }
const strengthB: Template = { name: 'Terra e desenvolvimento', focus: 'Força de base', moves: ['deadlift', 'overhead', 'lat', 'calf'] }
const homeA: Template = { name: 'Corpo inteiro A', focus: 'Peso corporal', moves: ['reachSquat', 'inclinePushUp', 'bridge', 'deadBug', 'calf'] }
const homeB: Template = { name: 'Corpo inteiro B', focus: 'Peso corporal', moves: ['reachSquat', 'pushUp', 'bridgeMarch', 'crunch', 'climber'] }
const homeC: Template = { name: 'Circuito', focus: 'Corpo inteiro', moves: ['climber', 'jumpSquat', 'pushUp', 'bridgeMarch', 'deadBug'] }
const dumbbellA: Template = { name: 'Superiores com halteres', focus: 'Peito, costas e ombros', moves: ['dumbbellBench', 'dumbbellRow', 'overhead', 'lateral', 'reverseFly'] }
const dumbbellB: Template = { name: 'Inferiores com halteres', focus: 'Pernas e glúteos', moves: ['stiff', 'lunge', 'stepUp', 'bridge', 'calf'] }

interface PlanSeed {
  id: string
  name: string
  level: Level
  place: Location
  goal: Goal
  description: string
  classic?: boolean
  templates: Template[]
}

const SEEDS: PlanSeed[] = [
  { id: 'full-body-2', name: 'Full Body', level: 'Iniciante', place: 'Academia', goal: 'Condicionamento', classic: true, description: 'Duas sessões de corpo inteiro para começar com espaço entre os treinos.', templates: [fullA, fullB] },
  { id: 'upper-lower-2', name: 'AB Superior e Inferior', level: 'Iniciante', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Uma sessão para superiores e outra para pernas, com exercícios fáceis de registrar.', templates: [upper, lower] },
  { id: 'abc', name: 'ABC', level: 'Intermediário', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Peito e tríceps, costas e bíceps, e pernas com ombros em três sessões.', templates: [chest, back, { ...legs, name: 'Pernas e ombros', focus: 'Pernas e ombros', moves: [...legs.moves, 'lateral'] }] },
  { id: 'abcd', name: 'ABCD', level: 'Intermediário', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Quatro sessões com um dia próprio para ombros e abdômen.', templates: [chest, back, legs, shoulders] },
  { id: 'upper-lower-4', name: 'Upper / Lower', level: 'Intermediário', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Alterne superiores e inferiores e treine cada região duas vezes na semana.', templates: [upper, lower, { ...upper, name: 'Superiores B', moves: ['incline', 'lat', 'dumbbellRow', 'reverseFly', 'triceps'] }, legs] },
  { id: 'ppl-3', name: 'Push / Pull / Legs', level: 'Intermediário', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Divida a semana por padrões de empurrar, puxar e treinar pernas.', templates: [push, pull, legs] },
  { id: 'ppl-6', name: 'PPL duas vezes', level: 'Avançado', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Seis sessões alternando padrões de movimento. Ajuste as cargas à sua recuperação.', templates: [push, pull, legs, { ...push, name: 'Empurrar B', moves: ['incline', 'dumbbellBench', 'lateral', 'triceps'] }, { ...pull, name: 'Puxar B', moves: ['pullUp', 'dumbbellRow', 'reverseFly', 'curl'] }, lower] },
  { id: 'upper-lower-ppl', name: 'Upper / Lower + PPL', level: 'Avançado', place: 'Academia', goal: 'Hipertrofia', classic: true, description: 'Dois dias gerais e três dias por padrão de movimento.', templates: [upper, lower, push, pull, legs] },
  { id: 'base-forca-2', name: 'Força de base', level: 'Iniciante', place: 'Academia', goal: 'Força', description: 'Pratique agachamento, puxadas e presses com séries curtas e descansos maiores.', templates: [strengthA, strengthB] },
  { id: 'forca-3', name: 'Força em três dias', level: 'Intermediário', place: 'Academia', goal: 'Força', description: 'Use três sessões com ênfases diferentes nos movimentos principais.', templates: [strengthA, strengthB, { ...strengthA, name: 'Agachamento e supino inclinado', moves: ['squat', 'incline', 'dumbbellRow', 'calf'] }] },
  { id: 'forca-upper-lower', name: 'Força Superior e Inferior', level: 'Avançado', place: 'Academia', goal: 'Força', description: 'Separe os movimentos de força dos quatro dias e distribua os acessórios.', templates: [upper, lower, { ...upper, name: 'Superiores B', moves: ['incline', 'lat', 'overhead', 'reverseFly'] }, { ...lower, name: 'Inferiores B', moves: ['deadlift', 'press', 'lunge', 'calf'] }] },
  { id: 'casa-2', name: 'Comece em casa', level: 'Iniciante', place: 'Em casa', goal: 'Condicionamento', description: 'Dois treinos com peso corporal, com flexões inclinadas e exercícios de pernas e tronco.', templates: [homeA, { ...homeB, moves: ['reachSquat', 'inclinePushUp', 'bridgeMarch', 'crunch'] }] },
  { id: 'casa-3', name: 'Circuitos em casa', level: 'Intermediário', place: 'Em casa', goal: 'Condicionamento', description: 'Alterne três combinações de exercícios com o espaço que você tem em casa.', templates: [homeA, homeB, homeC] },
  { id: 'halteres-2', name: 'AB com halteres', level: 'Iniciante', place: 'Em casa', goal: 'Hipertrofia', description: 'Uma sessão de superiores e uma de inferiores para quem tem halteres em casa.', templates: [dumbbellA, dumbbellB] },
  { id: 'halteres-forca', name: 'Força com halteres', level: 'Intermediário', place: 'Em casa', goal: 'Força', description: 'Treine com halteres em três sessões, alternando membros superiores e inferiores.', templates: [dumbbellA, dumbbellB, { name: 'Corpo inteiro', focus: 'Corpo inteiro', moves: ['lunge', 'dumbbellBench', 'dumbbellRow', 'stiff', 'deadBug'] }] },
  { id: 'casa-4', name: 'Condicionamento em quatro dias', level: 'Avançado', place: 'Em casa', goal: 'Condicionamento', description: 'Distribua sessões de peso corporal e exercícios com halteres ao longo da semana.', templates: [homeA, dumbbellA, homeC, dumbbellB] },
]

const schedules: Record<number, Day[]> = {
  2: ['Terça', 'Sexta'],
  3: ['Segunda', 'Quarta', 'Sexta'],
  4: ['Segunda', 'Terça', 'Quinta', 'Sábado'],
  5: ['Segunda', 'Terça', 'Quarta', 'Sexta', 'Sábado'],
  6: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
}

export const LIBRARY_DAYS: Day[] = schedules[6]
export const LIBRARY_GOALS: Goal[] = ['Força', 'Hipertrofia', 'Condicionamento']
export const LIBRARY_LEVELS: Level[] = ['Iniciante', 'Intermediário', 'Avançado']
export const LIBRARY_PLACES: Location[] = ['Academia', 'Em casa']

export const TRAINING_PLANS = SEEDS.map(({ templates, ...plan }) => {
  const sessions = templates.map((template, index) => {
    const exercises = template.moves.map((move, order) => {
      const [externalId, name, muscle, equipment] = EXERCISES[move]
      const main = order < 2 && equipment !== 'Peso corporal'
      const sets = plan.goal === 'Força' ? (main ? 3 : 2) : plan.level === 'Iniciante' ? (order < 2 ? 3 : 2) : 3
      const reps = plan.goal === 'Força' && main ? (plan.level === 'Iniciante' ? 6 : 5)
        : plan.goal === 'Condicionamento' ? (move === 'jumpSquat' ? 8 : 12) : main ? 8 : 12
      const rest = plan.goal === 'Força' && main ? 180 : main ? 120 : plan.goal === 'Condicionamento' ? 45 : 75
      return { externalId, name, muscle, equipment, sets, reps, rest }
    })
    const minutes = Math.round((5 + exercises.reduce((time, entry) => time + entry.sets * (35 + entry.rest) / 60, 0)) / 5) * 5
    return { ...template, letter: 'ABCDEF'[index], day: schedules[templates.length][index], exercises, minutes }
  })
  return { ...plan, sessions }
})

export type TrainingPlan = typeof TRAINING_PLANS[number]
