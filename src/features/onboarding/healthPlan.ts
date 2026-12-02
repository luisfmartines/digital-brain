export type Gender = 'male' | 'female' | 'unspecified'
export type Activity = 'sedentary' | 'moderate' | 'active'
export type TrainingGoal = 'lose' | 'maintain' | 'gain' | 'unknown'

export const DEFAULT_WATER_ML = 2500
export const POUNDS_PER_KG = 2.2046226218
export const CM_PER_INCH = 2.54

export function ageInYears(date: string, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const [year, month, day] = date.split('-').map(Number)
  const birth = new Date(year, month - 1, day)
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return null
  const birthdayPending = today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)
  const age = today.getFullYear() - year - Number(birthdayPending)
  return age >= 1 && age <= 120 ? age : null
}

const factorByActivity: Record<Activity, number> = { sedentary: 1.2, moderate: 1.55, active: 1.725 }
const genderOffset: Record<Gender, number> = { male: 5, female: -161, unspecified: -78 }

export function dailyHealthPlan(input: {
  weight?: number; height?: number; date?: string; gender?: Gender; activity?: Activity;
  days?: number; goal?: TrainingGoal; weeklyChange?: number; waterMl?: number
}, today = new Date()) {
  const { weight, height, date, gender = 'unspecified', activity = 'sedentary', days = 0, goal = 'unknown', weeklyChange = .5 } = input
  const age = date ? ageInYears(date, today) : null
  const minor = age !== null && age < 18
  const bmi = weight && height ? Math.round(weight / (height / 100) ** 2 * 10) / 10 : null
  const waterMl = input.waterMl ?? (weight ? Math.round(weight * 35 / 250) * 250 : DEFAULT_WATER_ML)
  const basics = { age, minor, bmi, waterMl }
  if (!weight || !height || age === null) return { ...basics, bmr: null, tdee: null, nutrition: null }

  const bmr = 10 * weight + 6.25 * height - 5 * age + genderOffset[gender]
  const factor = Math.min(1.9, factorByActivity[activity] + (days >= 3 ? .1 + Math.max(0, days - 3) * .025 : 0))
  const tdee = bmr * factor
  const rate = Math.min(1, Math.max(0, (weeklyChange - .25) / .75))
  const multiplier = minor ? 1 : goal === 'lose' ? 1 - (.15 + .05 * rate) : goal === 'gain' ? 1 + (.10 + .05 * rate) : 1
  const calories = Math.max(Math.ceil(bmr), Math.round(tdee * multiplier))
  const protein = Math.round(weight * (goal === 'lose' && !minor ? 2.2 : 1.8))
  const fat = Math.round(weight * (goal === 'gain' && !minor ? 1 : .8))
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return { ...basics, bmr, tdee, nutrition: { calories, protein, fat, carbs } }
}

export function weightProjection(weight: number, weeklyChange: number, goal: 'lose' | 'gain') {
  const direction = goal === 'lose' ? -1 : 1
  return Array.from({ length: 9 }, (_, week) => Math.round((weight + direction * weeklyChange * week) * 10) / 10)
}
