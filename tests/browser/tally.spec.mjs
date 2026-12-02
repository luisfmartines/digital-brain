import { test, expect } from '@playwright/test'

const userId = '90000000-0000-4000-8000-000000000001'
const user = { id: userId, email: 'bia@example.test', aud: 'authenticated', user_metadata: {} }
const token = {
  access_token: 'test-session', refresh_token: 'test-refresh', expires_in: 3600,
  expires_at: 1893456000, token_type: 'bearer', user,
}

async function mockApi(page, existing) {
  let profile = { id: userId, display_name: 'Bia', onboarding_completed: existing, enabled_modules: ['calendar'] }
  const saved = []
  await page.route('https://*.supabase.co/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const name = path.split('/').at(-1)
    if (path.endsWith('/auth/v1/signup') || path.endsWith('/auth/v1/token')) return route.fulfill({ json: token })
    if (name === 'profiles') return route.fulfill({ json: profile })
    if (name === 'is_username_available') return route.fulfill({ json: true })
    if (name === 'finish_tally_onboarding') {
      const body = route.request().postDataJSON()
      saved.push(body)
      profile = { ...profile, onboarding_completed: true, enabled_modules: body.answers.modules }
      return route.fulfill({ status: 204 })
    }
    if (name === 'user_settings') {
      return route.fulfill({ json: { water_goal_ml: saved.at(-1)?.health_plan.waterMl ?? 2500,
        tally_onboarding: saved.length ? { answers: saved.at(-1).answers, healthPlan: saved.at(-1).health_plan } : null } })
    }
    if (name === 'neural') return route.fulfill({ json: { reply: 'Seu compromisso está anotado.', actions: [] } })
    return route.fulfill({ json: [] })
  })
  return saved
}

test('resumes onboarding, branches by modules and saves after creating the account', async ({ page }) => {
  const saved = await mockApi(page, false)
  const habitPosts = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/habits')) habitPosts.push(request.postDataJSON())
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await expect(page).toHaveURL('/welcome')
  await page.getByRole('link', { name: 'Começar' }).click()
  await page.getByLabel('Seu nome').fill('Bia')
  await button('Continuar').click()
  await button('Falta de tempo').click()
  await page.reload()
  await expect(page.getByRole('log')).toContainText('Falta de tempo')
  await button('Voltar').click()
  await button('Treinar melhor').click()
  await button('Treino').click()
  await button('Finanças').click()
  await button('Continuar').click()
  await button('Prefiro não dizer').click()
  await page.getByLabel('Data de nascimento').fill('1996-07-10')
  await button('Continuar').click()
  const heightWheel = page.getByRole('slider', { name: 'Ajuste em cm' })
  const heightInput = page.getByRole('spinbutton', { name: 'Altura (cm)' })
  await expect(heightWheel).toHaveAttribute('aria-valuenow', '170')
  await heightWheel.press('ArrowUp')
  await expect(heightInput).toHaveValue('171')
  await heightInput.fill('175')
  await expect(heightWheel).toHaveAttribute('aria-valuenow', '175')
  await button('Continuar').click()
  await page.getByRole('spinbutton', { name: 'Peso (kg)' }).fill('80')
  await button('Continuar').click()
  await button('Moderado').click()
  await expect(page.getByText('2,75 L')).toBeVisible()
  await button('Ajustar').click()
  const waterGoal = page.getByRole('spinbutton', { name: 'Água (L)' })
  await expect(waterGoal).toHaveValue('2.75')
  await expect(button('Usar ajuste')).toBeInViewport()
  await button('Aumentar 250 ml').click()
  await expect(waterGoal).toHaveValue('3')
  await button('Diminuir 250 ml').click()
  await expect(waterGoal).toHaveValue('2.75')
  await waterGoal.fill('3.5')
  await button('Restaurar sugestão').click()
  await expect(waterGoal).toHaveValue('2.75')
  await button('Usar ajuste').click()
  await button('Outros').click()
  await button('Iniciante').click()
  await button('3 dias').click()
  await button('Perder gordura').click()
  await expect(page.getByRole('img', { name: /Projeção do peso/ })).toBeVisible()
  await page.getByRole('slider', { name: 'Variação semanal em kg' }).fill('0.75')
  await expect(page.getByText('8 semanas · 74 kg')).toBeVisible()
  await button('Continuar').click()
  await button('Usar este plano').click()
  await page.getByRole('textbox', { name: 'Salário mensal em R$' }).fill('5.500,50')
  await button('Continuar').click()
  await button('Conectar banco').click()
  await expect(page.getByText(/Em breve/)).toBeVisible()
  await button('Continuar').click()
  await expect(page.getByRole('log')).not.toContainText('Quer começar com algum destes hábitos?')
  await button('Agora não').click()
  await expect(page.getByText('+100 XP')).toBeVisible()
  await page.getByRole('link', { name: 'Entrar no Hebbian' }).click()
  await expect(page.getByLabel('Nome completo')).toHaveValue('Bia')
  await page.getByLabel('Usuário', { exact: true }).fill('bia_onboarding')
  await page.getByLabel('Endereço de e-mail').fill(user.email)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByRole('button', { name: 'Criar conta', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'Olá, Bia' })).toBeVisible()
  expect(saved).toHaveLength(1)
  expect(saved[0].answers).toMatchObject({ name: 'Bia', challenge: 'Treinar melhor', modules: ['workouts', 'finance'],
    days: 3, goal: 'lose', weeklyChange: .75, salary: 5500.50, bank: 'connect' })
  expect(saved[0].health_plan).toMatchObject({ waterMl: 2750, bmi: 26.1 })
  await page.getByRole('link', { name: 'Água' }).click()
  await expect(page.getByRole('dialog', { name: 'Meta de água' })).toBeVisible()
  expect(habitPosts).toHaveLength(0)
  await page.goto('/diet')
  await expect(page.getByText('O diário de dieta chega em breve.')).toBeVisible()
  await expect(page.getByText('2,75 L')).toBeVisible()
})

test('returning users skip the conversation and can drag and open Tally only on Home', async ({ page }) => {
  const saved = await mockApi(page, true)
  await page.goto('/')
  await page.getByRole('link', { name: 'Já tenho conta' }).click()
  await page.getByLabel('Endereço de e-mail').fill(user.email)
  await page.getByLabel('Senha', { exact: true }).fill('Senha1234')
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  expect(saved).toHaveLength(0)
  const tally = page.getByRole('button', { name: 'Conversar com a Tally' })
  const original = await tally.boundingBox()
  await page.mouse.move(original.x + original.width / 2, original.y + original.height / 2)
  await page.mouse.down()
  await page.mouse.move(300, 390, { steps: 4 })
  await expect(tally.locator('[style*="--gaze-x: 3px"]')).toHaveCount(1)
  await page.mouse.up()
  await expect(tally).toHaveAttribute('data-side', 'right')
  await expect(page.getByRole('dialog', { name: 'Tally' })).toHaveCount(0)
  const snapped = await tally.boundingBox()
  await page.reload()
  await expect(tally).toHaveAttribute('data-side', 'right')
  expect((await tally.boundingBox()).y).toBeCloseTo(snapped.y, 0)
  await tally.click()
  const chat = page.getByRole('dialog', { name: 'Tally' })
  await expect(chat).toBeVisible()
  expect((await chat.boundingBox()).height).toBeCloseTo(422, 0)
  let reply
  const inProgress = new Promise((resolve) => { reply = resolve })
  await page.route('**/functions/v1/neural', async (route) => {
    await inProgress
    await route.fulfill({ json: { reply: 'Seu compromisso está anotado.', actions: [] } })
  })
  await chat.getByRole('textbox', { name: 'Mensagem para a Tally' }).fill('Anote meu compromisso')
  await chat.getByRole('button', { name: 'Enviar' }).click()
  await expect(chat.locator('header [data-state]')).toHaveAttribute('data-state', 'working')
  reply()
  await expect(chat.getByText('Seu compromisso está anotado.')).toBeVisible()
  await chat.getByRole('button', { name: 'Fechar' }).click()
  await page.getByRole('tab', { name: 'Feed' }).click()
  await expect(tally).toHaveCount(0)
})
