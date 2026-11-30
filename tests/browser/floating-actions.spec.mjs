import { test, expect } from '@playwright/test'

const userId = '11111111-1111-4111-8111-111111111111'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ userId }) => {
    localStorage.setItem('sb-psjuvnsgelfreckmmtky-auth-token', JSON.stringify({
      access_token: 'test-session', refresh_token: 'test-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer', user: { id: userId, email: 'test@example.test' },
    }))
  }, { userId })

  const rules = []
  const transactions = []
  await page.route('https://*.supabase.co/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const name = url.pathname.split('/').at(-1)
    const method = req.method()
    let body = []
    if (name === 'profiles') body = { id: userId, onboarding_completed: true, enabled_modules: ['workouts', 'assistant', 'tasks', 'habits', 'finance', 'calendar'] }
    if (name === 'user_settings') body = { monthly_income: 2000 }
    if (name === 'workout_routines') body = [{ id: 'routine', name: 'Minhas séries', focus: '', tags: [], routine_exercises: [] }]
    if (name === 'workouts' && url.searchParams.getAll('ended_at').some((value) => value.startsWith('gte.'))) {
      const date = new Date().toISOString()
      body = [{ id: 'ride', name: 'Pedal da manhã', activity_category: 'Ciclismo', started_at: date, ended_at: date, paused_seconds: 0, workout_sets: [] }]
    }
    if (name === 'finance_recurring') {
      if (method === 'POST') {
        rules.push(req.postDataJSON())
        return route.fulfill({ status: 201 })
      }
      body = rules
    }
    if (name === 'sync_finance_recurring') {
      for (const rule of rules) {
        if (!transactions.some(({ id }) => id === rule.id)) transactions.push({
          ...rule, title: rule.description, occurred_on: rule.starts_on, is_recurring: true, source: 'app',
        })
      }
    }
    if (name === 'cancel_finance_recurring') {
      rules.splice(rules.findIndex((rule) => rule.id === req.postDataJSON().rule_id), 1)
    }
    if (name === 'transactions') {
      if (method === 'POST') {
        const input = req.postDataJSON()
        transactions.push({ ...input, id: 'spent', title: input.description })
        return route.fulfill({ status: 201 })
      }
      body = transactions
    }
    await route.fulfill({ json: body })
  })
})

test('shows recorded workouts by day and opens both paths for creating a routine', async ({ page }) => {
  await page.goto('/workouts')
  await expect(page.getByRole('group', { name: 'Dias da semana' }).getByRole('button')).toHaveCount(7)
  await expect(page.getByRole('list', { name: 'Treinos registrados no dia' }).getByRole('link', { name: /Pedal da manhã/ })).toHaveAttribute('href', '/workouts/view/ride')
  await expect(page.getByRole('heading', { name: 'Treinos registrados' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Rotinas de treino' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Registrar passos do dia' }).click()
  const steps = page.getByRole('dialog', { name: 'Passos do dia' })
  await steps.getByRole('spinbutton', { name: 'Passos' }).fill('1400')
  await steps.getByRole('button', { name: 'Salvar passos' }).click()
  await expect(page.getByRole('button', { name: 'Registrar passos do dia' })).toContainText('1.400')
  await page.getByRole('button', { name: 'Registrar novo treino' }).click()
  const registration = page.getByRole('dialog', { name: 'Registrar novo treino' })
  await expect(registration.getByRole('button', { name: /Iniciar treino vazio/ })).toBeVisible()
  await expect(registration.getByRole('button', { name: /Minhas séries/ })).toBeVisible()
  await registration.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByLabel('Assistente de IA')).toHaveCount(0)
  const create = page.getByRole('button', { name: 'Adicionar treino' })
  expect(await create.evaluate((button) => getComputedStyle(button.parentElement).position)).toBe('fixed')
  await create.click()
  await expect(page.getByRole('dialog', { name: 'Adicionar treino' }).getByRole('button', { name: /Iniciar treino vazio/ })).toBeVisible()
  await page.getByRole('link', { name: /Montar minha rotina/ }).click()
  await expect(page).toHaveURL('/workouts/routines/new')
  await page.goto('/workouts')
  await page.getByRole('button', { name: 'Adicionar treino' }).click()
  await page.getByRole('link', { name: /Montar com o Neural/ }).click()
  await expect(page.getByRole('textbox', { name: 'Mensagem para o Neural' })).toHaveValue(/montar uma rotina/)
})

test('starts another session from a completed workout and keeps the routine choice', async ({ page }) => {
  await page.route('**/rest/v1/workouts?*', (route) => {
    const request = route.request()
    if (request.method() === 'POST') return route.fulfill({ status: 201, json: { id: 'new-session' } })
    if (new URL(request.url()).searchParams.get('id') === 'eq.new-session') {
      return route.fulfill({ json: [{ id: 'new-session', name: 'Minhas séries', started_at: new Date().toISOString(),
        paused_seconds: 0, ended_at: null, workout_sets: [] }] })
    }
    return route.fallback()
  })
  await page.goto('/workouts')
  await page.getByRole('button', { name: 'Registrar novo treino' }).click()
  const created = page.waitForRequest((req) => req.method() === 'POST' && req.url().includes('/rest/v1/workouts'))
  await page.getByRole('dialog', { name: 'Registrar novo treino' }).getByRole('button', { name: /Minhas séries/ }).click()
  expect((await created).postDataJSON()).toMatchObject({ name: 'Minhas séries', routine_id: 'routine' })
  await expect(page).toHaveURL('/workouts/active/new-session')
})

test('opens the drawer with a right swipe and advances with a left swipe', async ({ page }) => {
  await page.goto('/workouts')
  await expect(page.getByRole('button', { name: 'Abrir menu lateral' })).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  const drag = async (x, y, endX, endY) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (x + endX) / 2, y: (y + endY) / 2 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: endX, y: endY }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const drawer = page.getByRole('dialog', { name: 'Menu', exact: true })
  await drag(344, 505, 318, 365)
  await expect(drawer).toHaveCount(0)
  await drag(80, 55, 216, 57)
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Estatísticas de treino' })).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Neural' })).toHaveAttribute('href', '/assistant')
  await drag(200, 170, 82, 170)
  await expect(drawer).toHaveCount(0)
  await drag(344, 55, 210, 57)
  await expect(page).toHaveURL('/finance')
})

test('highlights every trained day even when a different day is selected', async ({ page }) => {
  const monday = new Date()
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7)
  monday.setHours(12, 0, 0, 0)
  const wednesday = new Date(monday)
  wednesday.setDate(monday.getDate() + 2)
  await page.route('**/rest/v1/workouts?*', async (route) => {
    const url = new URL(route.request().url())
    const filter = url.searchParams.getAll('ended_at')
    if (!filter.some((value) => value.startsWith('gte.'))) return route.fallback()
    const rows = [
      { id: 'walk', name: 'Caminhada no parque', activity_category: 'Caminhada', ended_at: monday.toISOString() },
      { id: 'run', name: 'Corrida curta', activity_category: 'Corrida', ended_at: wednesday.toISOString() },
    ].filter((row) => filter.every((bound) => bound.startsWith('gte.') ? row.ended_at >= bound.slice(4)
      : !bound.startsWith('lt.') || row.ended_at < bound.slice(3)))
      .map((row) => ({ ...row, started_at: row.ended_at, paused_seconds: 0, workout_sets: [] }))
    return route.fulfill({ json: rows })
  })
  await page.goto('/workouts')
  const days = page.getByRole('group', { name: 'Dias da semana' })
  const trained = days.getByRole('button', { name: /, com treino$/ })
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await expect(trained).toHaveCount(2)
  await expect(page.getByText('2 dias com treino na semana')).toHaveCount(0)
  await trained.first().click()
  await expect(trained.last()).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('list', { name: 'Treinos registrados no dia' }).getByRole('link')).toHaveText(/Caminhada no parque/)
  await days.getByRole('button', { name: /, sem treino registrado$/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Meus treinos' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Pré-visualizar Minhas séries' })).toHaveCSS('text-decoration-line', 'none')
  await expect(page.getByRole('list', { name: 'Treinos registrados no dia' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Registrar novo treino' })).toHaveCount(0)
  const selected = new URL(page.url()).searchParams.get('day')
  await page.reload()
  expect(new URL(page.url()).searchParams.get('day')).toBe(selected)
  await expect(page.getByRole('heading', { name: 'Meus treinos' })).toBeVisible()
  await expect(trained).toHaveCount(2)
  await page.getByRole('button', { name: 'Semana anterior' }).click()
  await expect(trained).toHaveCount(0)
  await expect(page.getByText('0 dias com treino na semana')).toHaveCount(0)
})

test('records a new expense without cutting off the dialog on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 })
  await page.goto('/finance')
  await page.getByRole('button', { name: 'Adicionar em Finanças' }).click()
  await page.getByRole('button', { name: /Novo lançamento/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Novo lançamento' })
  await dialog.getByRole('combobox', { name: 'Categoria' }).selectOption('transport')
  await dialog.getByRole('textbox', { name: 'Valor' }).fill('2540')
  await dialog.getByRole('textbox', { name: 'Descrição' }).fill('Ônibus')
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  const saving = page.waitForRequest((request) => request.url().includes('/rest/v1/transactions') && request.method() === 'POST')
  await dialog.getByRole('button', { name: 'Salvar despesa' }).click()
  expect((await saving).postDataJSON()).toMatchObject({ type: 'expense', amount: 25.4, description: 'Ônibus', category: 'transport' })
  await expect(dialog).toHaveCount(0)
})

test('adds and cancels a subscription from the Finance floating button', async ({ page }) => {
  await page.goto('/finance')
  await page.getByRole('button', { name: 'Adicionar em Finanças' }).click()
  await page.getByRole('button', { name: /Nova recorrência/ }).click()
  const form = page.getByRole('dialog', { name: 'Nova recorrência' })
  await form.getByLabel('Descrição').fill('Música mensal')
  await form.getByLabel('Valor da recorrência').fill('2590')
  await form.getByRole('button', { name: 'Salvar recorrência' }).click()
  await expect(page.getByRole('heading', { name: 'Recorrências' })).toBeVisible()
  await expect(page.getByText('Música mensal', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar recorrência de Música mensal' }).click()
  await page.getByRole('dialog', { name: 'Cancelar recorrência?' }).getByRole('button', { name: 'Cancelar recorrência', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Recorrências' })).toHaveCount(0)
  await expect(page.getByText('Música mensal', { exact: true })).toBeVisible()
})

test('opens task, habit and calendar creation from fixed buttons', async ({ page }) => {
  await page.goto('/routine?tab=tasks')
  const task = page.getByRole('link', { name: 'Nova tarefa' })
  expect(await task.evaluate((button) => getComputedStyle(button.parentElement).position)).toBe('fixed')
  await task.click()
  await expect(page).toHaveURL('/tasks/new')

  await page.goto('/routine?tab=habits')
  await page.getByRole('button', { name: 'Novo hábito' }).click()
  await expect(page.getByRole('dialog', { name: 'Novo hábito' }).getByLabel('Nome do hábito')).toBeVisible()

  await page.goto('/calendar?date=2026-11-28')
  await page.getByRole('link', { name: 'Novo evento' }).click()
  await expect(page).toHaveURL(/\/calendar\/new\?date=2026-11-28/)
})

test('completes a task from the expanded home summary', async ({ page }) => {
  const tasks = [
    { id: 'first', title: 'Comprar frutas', notes: null, due_at: null, completed_at: null },
    { id: 'second', title: 'Ligar para Marina', notes: null, due_at: null, completed_at: null },
  ]
  await page.route('**/rest/v1/tasks?*', async (route) => {
    const request = route.request()
    const params = new URL(request.url()).searchParams
    if (request.method() === 'PATCH') {
      const task = tasks.find(({ id }) => params.get('id') === 'eq.' + id)
      Object.assign(task, request.postDataJSON())
      return route.fulfill({ status: 204 })
    }
    const pending = params.get('completed_at') === 'is.null'
    const rows = tasks.filter((task) => pending === !task.completed_at)
    return route.fulfill({ json: params.get('limit') === '1' ? rows.slice(0, 1) : rows,
      headers: { 'content-range': '0-1/' + rows.length } })
  })
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Resumo do dia' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Próximo treino' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Concluir Ligar para Marina' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver todas', exact: true }).click()
  await page.getByRole('button', { name: 'Concluir Ligar para Marina' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir Ligar para Marina' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Recolher' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir Ligar para Marina' })).toHaveCount(0)
})

test('keeps the salary sheet on top and can remove a past transaction', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 520 })
  let removed = false
  await page.route('**/rest/v1/transactions?*', (route) => {
    if (route.request().method() === 'PATCH') {
      removed = true
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: removed ? [] : [
      { id: 'expense', occurred_on: '2026-11-20', title: 'Almoço com amigos', amount: 30, type: 'expense', category: 'Alimentação' },
    ] })
  })
  await page.goto('/finance')
  await page.getByRole('button', { name: 'Editar renda mensal' }).click()
  const salary = page.getByRole('dialog', { name: 'Renda mensal' })
  await salary.getByRole('textbox', { name: 'Renda mensal' }).fill('280000')
  const save = page.waitForRequest((request) => request.method() === 'POST' && request.url().includes('/rest/v1/user_settings'))
  await salary.getByRole('button', { name: 'Salvar renda' }).click()
  expect((await save).postDataJSON()).toMatchObject({ monthly_income: 2800 })
  await expect(salary).toHaveCount(0)
  await page.getByRole('button', { name: /Almoço com amigos/ }).click()
  const transaction = page.getByRole('dialog', { name: 'Almoço com amigos' })
  await transaction.getByRole('button', { name: 'Excluir lançamento' }).click()
  await transaction.getByRole('button', { name: 'Sim, excluir' }).click()
  await expect(page.getByRole('button', { name: /Almoço com amigos/ })).toHaveCount(0)
})

test('swipes away a read notification and preserves unread notifications', async ({ page }) => {
  const date = new Date().toISOString()
  const notifications = [
    { id: 'read', kind: 'app', title: 'Mensagem lida', created_at: date, read_at: date },
    { id: 'unread', kind: 'app', title: 'Mensagem nova', created_at: date, read_at: null },
  ]
  await page.route('**/rest/v1/app_notifications?*', (route) => {
    if (route.request().method() === 'DELETE') {
      const id = new URL(route.request().url()).searchParams.get('id')
      expect(id).toBe('eq.read')
      notifications.shift()
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: notifications })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Notificações/ }).click()
  const inbox = page.getByRole('dialog', { name: 'Notificações' })
  const read = inbox.getByRole('listitem').filter({ hasText: 'Mensagem lida' })
  await expect(read).toBeVisible()
  const { x, y, width, height } = await read.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  const mid = y + height / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width - 58, y: mid }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + width - 118, y: mid }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + width - 176, y: mid }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(read).toHaveCount(0)
  await expect(inbox.getByText('Mensagem nova')).toBeVisible()
  await expect(inbox.getByRole('button', { name: /Excluir notificação/ })).toHaveCount(0)
})

test('confirms the Neural expense selection before making a bulk update', async ({ page }) => {
  const removal = [
    { id: 'one', description: 'Manga', amount: 3, occurred_on: '2026-11-29' },
    { id: 'two', description: 'Mangá', amount: 6, occurred_on: '2026-11-29' },
  ]
  let writes = 0
  await page.route('**/functions/v1/neural', (route) =>
    route.fulfill({ json: { reply: 'Confira os lançamentos antes de confirmar a exclusão.', actions: [], removal } }))
  await page.route('**/rest/v1/transactions?*', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    writes++
    expect(new URL(route.request().url()).searchParams.get('id')).toBe('in.(one,two)')
    return route.fulfill({ json: removal.map(({ id }) => ({ id })) })
  })
  await page.goto('/assistant')
  await page.getByRole('textbox', { name: 'Mensagem para o Neural' }).fill('Remova os dois gastos em manga e mangá')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await expect(page.getByText('Mangá', { exact: true })).toBeVisible()
  expect(writes).toBe(0)
  await page.getByRole('button', { name: 'Excluir 2 despesas' }).click()
  await expect(page.getByText('2 despesas excluídas.')).toBeVisible()
  expect(writes).toBe(1)
})

test('filters the workout library and imports every session of a plan', async ({ page }) => {
  let saved
  await page.route('**/rest/v1/rpc/import_library_plan', (route) => {
    saved = route.request().postDataJSON()
    return route.fulfill({ json: 2 })
  })
  await page.goto('/workouts')
  await page.getByRole('button', { name: 'Adicionar treino', exact: true }).click()
  await page.getByRole('link', { name: 'Biblioteca de treinos' }).click()
  await page.getByRole('button', { name: 'Filtros' }).click()
  const filter = page.getByRole('dialog', { name: 'Filtros da biblioteca' })
  await filter.getByRole('button', { name: '2 dias', exact: true }).click()
  await filter.getByRole('button', { name: 'Em casa', exact: true }).click()
  await filter.getByRole('button', { name: 'Hipertrofia', exact: true }).click()
  await expect(filter.getByRole('button', { pressed: true })).toHaveCount(3)
  await filter.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByText('1 plano disponível')).toBeVisible()
  await page.getByRole('link', { name: /AB com halteres/ }).click()
  await expect(page.getByRole('heading', { name: 'AB com halteres', exact: true })).toBeVisible()
  await expect(page.getByText(/s de descanso/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar aos meus treinos' }).click()
  await expect(page.getByText('Plano adicionado às suas rotinas.')).toBeVisible()
  expect(saved.plan_key).toBe('halteres-2')
  expect(saved.sessions).toHaveLength(2)
  expect(saved.sessions[0].exercises[0]).toMatchObject({ externalId: 'SpYC0Kp', sets: 3, reps: 8, rest: 120 })
})
