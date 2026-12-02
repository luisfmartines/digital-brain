import test from 'node:test'
import assert from 'node:assert/strict'
import { ageInYears, dailyHealthPlan, weightProjection } from '../src/features/onboarding/healthPlan.ts'
import { answersForSave, conversationSteps, healthPlanFor } from '../src/features/onboarding/conversation.ts'

const today = new Date(2026, 11, 2)
const inputs = { weight: 80, height: 180, date: '1996-12-02', activity: 'moderate' }

test('calculates Mifflin-St Jeor and rounds 35 ml/kg to a quarter liter', () => {
  const male = dailyHealthPlan({ ...inputs, gender: 'male' }, today)
  const female = dailyHealthPlan({ ...inputs, gender: 'female' }, today)
  const average = dailyHealthPlan(inputs, today)
  assert.equal(male.bmr, 1780)
  assert.equal(female.bmr, 1614)
  assert.equal(average.bmr, 1697)
  assert.equal(average.tdee, 1697 * 1.55)
  assert.equal(average.bmi, 24.7)
  assert.equal(average.waterMl, 2750)
  assert.equal(dailyHealthPlan({ weight: 90, waterMl: 2500 }, today).waterMl, 2500)
})

test('caps the activity factor and calculates bounded calories, macros and projections', () => {
  const maintain = dailyHealthPlan({ ...inputs, activity: 'active', days: 7, goal: 'maintain' }, today)
  const cut = dailyHealthPlan({ ...inputs, activity: 'active', days: 7, goal: 'lose', weeklyChange: 1 }, today)
  const gain = dailyHealthPlan({ ...inputs, activity: 'active', days: 7, goal: 'gain', weeklyChange: .25 }, today)
  assert.equal(maintain.tdee, 1697 * 1.9)
  assert.equal(cut.nutrition.calories, Math.round(cut.tdee * .8))
  assert.equal(gain.nutrition.calories, Math.round(gain.tdee * 1.1))
  assert.equal(cut.nutrition.protein, 176)
  assert.equal(gain.nutrition.fat, 80)
  assert.equal(cut.nutrition.carbs, Math.round((cut.nutrition.calories - 176 * 4 - 64 * 9) / 4))
  assert.deepEqual([weightProjection(80, .5, 'lose').at(-1), weightProjection(80, .25, 'gain').at(-1)], [76, 82])
  const sedentaryCut = dailyHealthPlan({ ...inputs, activity: 'sedentary', goal: 'lose', weeklyChange: 1 }, today)
  assert.ok(sedentaryCut.nutrition.calories >= sedentaryCut.bmr)
})

test('validates birth dates and gives minors maintenance calories for any goal', () => {
  assert.equal(ageInYears('2008-12-03', today), 17)
  assert.equal(ageInYears('2008-12-02', today), 18)
  assert.equal(ageInYears('2024-02-29', today), 2)
  for (const invalid of ['2025-02-29', '2003-02-31', '2026-12-03', '1900-01-01']) {
    assert.equal(ageInYears(invalid, today), null)
  }
  const input = { ...inputs, date: '2008-12-03', days: 4 }
  const loss = dailyHealthPlan({ ...input, goal: 'lose' }, today)
  const gain = dailyHealthPlan({ ...input, goal: 'gain' }, today)
  assert.equal(loss.minor, true)
  assert.equal(loss.nutrition.calories, Math.round(loss.tdee))
  assert.deepEqual(loss.nutrition, gain.nutrition)
  assert.equal(dailyHealthPlan({ ...inputs, date: undefined }, today).nutrition, null)
})

test('only saves selected module answers and drops workout effects when deselected', () => {
  const answers = { modules: ['calendar'], days: 7, goal: 'lose', salary: 2000, calendar: 'connect' }
  assert.deepEqual(answersForSave(answers), { modules: ['calendar'], calendar: 'connect' })
  assert.ok(conversationSteps(answers).includes('calendar'))
  assert.ok(!conversationSteps(answers).includes('salary'))
  const withProfile = { ...answers, weight: 80, height: 180, date: '1996-12-02', activity: 'active' }
  assert.deepEqual(healthPlanFor(withProfile), healthPlanFor({ ...withProfile, days: undefined, goal: undefined }))
  assert.ok(conversationSteps({ ...withProfile, modules: ['workouts'] }).includes('weeklyChange'))
})
