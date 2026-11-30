import { Activity, Bike, Dumbbell, Flame, Footprints, Gauge, Goal, Music, PersonStanding, Repeat2, Swords, Timer, Trophy, Volleyball, Waves, Zap, type LucideIcon } from 'lucide-react'
import type { ActivityCategory } from '../../features/workouts/activities'

const appearance: Record<ActivityCategory, [LucideIcon, string]> = {
  CrossFit: [Flame, '#ec7542'], Hyrox: [Gauge, '#e86676'], 'Treino funcional': [Activity, '#40cabb'],
  HIIT: [Zap, '#f29e57'], Circuito: [Repeat2, '#e4508a'], Calistenia: [PersonStanding, '#e8bf56'],
  Musculação: [Dumbbell, '#b181f0'], Powerlifting: [Dumbbell, '#6798ee'], Strongman: [Trophy, '#3fbe92'],
  'Levantamento olímpico': [Dumbbell, '#ddad43'], Resistência: [Timer, '#47bdd2'], MetCon: [Timer, '#56a6d8'],
  Boxe: [Swords, '#eb729b'], 'Muay thai': [Swords, '#f4bf64'], MMA: [Swords, '#45c1a2'], 'Jiu-jitsu': [Swords, '#def374'],
  Corrida: [Footprints, '#d6ec66'], Caminhada: [Footprints, '#6cc075'], Ciclismo: [Bike, '#5fbade'],
  Natação: [Waves, '#6e9bfa'], Remo: [Waves, '#62c9b8'], Yoga: [PersonStanding, '#cf87df'],
  Pilates: [PersonStanding, '#ea9cb3'], Dança: [Music, '#e6a657'], Futebol: [Goal, '#9dcf78'],
  Vôlei: [Volleyball, '#82aaf2'], Outro: [Activity, '#a4bc75'],
}

export function activityAppearance(category: string): [LucideIcon, string] {
  return Object.hasOwn(appearance, category) ? appearance[category as ActivityCategory] : appearance.Outro
}
