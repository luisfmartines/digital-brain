import { test, expect } from '@playwright/test'

const userId = '11111111-1111-4111-8111-111111111111'
const hostId = '22222222-2222-4222-8222-222222222222'
const groupId = '33333333-3333-4333-8333-333333333333'
const challengeId = '44444444-4444-4444-8444-444444444444'
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')
const me = { id: userId, display_name: 'Alex', username: 'alex', onboarding_completed: true, enabled_modules: ['workouts', 'assistant', 'habits', 'calendar'] }
const host = { id: hostId, display_name: 'Marina', username: 'marina' }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ userId }) => {
    localStorage.setItem('sb-psjuvnsgelfreckmmtky-auth-token', JSON.stringify({
      access_token: 'test-session', refresh_token: 'test-refresh',
      expires_at: 1893456000,
      token_type: 'bearer', user: { id: userId, email: 'test@example.test' },
    }))
  }, { userId })

  const posts = []
  const waterHabit = { id: 'water-habit', user_id: userId, name: 'Beber 2,5 L de água', icon: 'water', weekdays: [0, 1, 2, 3, 4, 5, 6], category: 'health', reminder_time: '08:00' }
  const invitationId = '99999999-9999-4999-8999-999999999991'
  const notificationId = '99999999-9999-4999-8999-999999999992'
  let invited = false
  const invitationTime = new Date().toISOString()
  const teammates = [
    host,
    { id: '55555555-5555-4555-8555-555555555555', display_name: 'João', username: 'joao' },
    { id: '66666666-6666-4666-8666-666666666666', display_name: 'Bia', username: 'bia' },
  ]
  const groups = [{ id: groupId, owner_id: hostId, name: 'Corrida de bairro', bio: 'Treinos no parque aos sábados.', category: 'Corrida', photo_url: null, host, members: [{ count: 0 }] }]
  const joined = new Set()
  const now = Date.now()
  const challengeDate = (offset) => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(now + offset * 86_400_000))
  const challenges = [{
    id: challengeId, name: 'Treine durante 7 dias', description: 'Registre um treino por dia.',
    starts_on: challengeDate(-2), ends_on: challengeDate(5), duration_days: 7,
    participant_count: 1, active_days: 0, workout_photo_goal: 2, joined: false, is_creator: false, closed: false,
  }]
  await page.route('https://*.supabase.co/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const name = url.pathname.split('/').at(-1)
    const method = req.method()
    let body = []
    if (name === 'profiles') body = url.searchParams.get('id')?.startsWith('in.') ? [me, ...teammates] : url.searchParams.get('id') === 'eq.' + hostId ? host : me
    if (name === 'public-profile' && req.postDataJSON()?.action === 'activity') body = { followers: 12, following: 8, posts: [] }
    if (name === 'habits') {
      if (method === 'PATCH') return route.fulfill({ status: 204 })
      body = /water/.test(url.searchParams.get('icon') ?? '') ? waterHabit : [waterHabit]
    }
    if (name === 'app_notifications') body = [{ id: notificationId, kind: 'invite', title: 'Convite para treinar: Corrida',
      invitation_id: invitationId, created_at: invitationTime, read_at: invited ? new Date().toISOString() : null,
      actor: host, invitation: { status: invited ? 'accepted' : 'pending', guest_workout: invited ? 'dupla' : null } }]
    if (name === 'workouts' && url.searchParams.get('id') === 'eq.dupla') body = {
      id: 'dupla', name: 'Corrida em dupla', started_at: new Date().toISOString(), ended_at: null,
      paused_seconds: 0, workout_sets: [], routine_id: null,
    }
    if (name === 'workouts' && url.searchParams.get('id') && url.searchParams.get('id') !== 'eq.dupla') {
      const post = posts.find((row) => 'eq.' + row.workout?.id === url.searchParams.get('id'))
      body = post ? [{ ...post.workout, user_id: post.user_id, photo_urls: post.photo_urls }] : []
    }
    if (name === 'remove_finished_workout') {
      const id = req.postDataJSON().session_id
      const index = posts.findIndex((row) => row.workout?.id === id)
      if (index >= 0) posts.splice(index, 1)
      return route.fulfill({ status: 204 })
    }
    if (name === 'respond_workout_invite') { invited = true; body = 'dupla' }
    if (name === 'send_workout_invite') return route.fulfill({ status: 204 })
    if (name === 'feed_workout_xp') body = req.postDataJSON().post_ids.map((post_id) => ({ post_id, amount: 72 }))
    if (name === 'post_collaborators') body = posts.flatMap((post) => teammates.map((person) => ({ post_id: post.id, user_id: person.id })))
    if (name === 'monthly_activity_summary') body = { workouts: 2, seconds: 4800, habits: 4, tasks: 3, volume: 1234, reps: 67 }
    if (name === 'posts') body = posts.filter((post) => url.searchParams.get('discoverable') !== 'eq.true' || post.discoverable)
    if (name === 'remove_activity_post') {
      const { target } = req.postDataJSON()
      const index = posts.findIndex((post) => post.id === target && post.user_id === userId)
      if (index >= 0) posts.splice(index, 1)
      return route.fulfill({ status: 204 })
    }
    if (name === 'publish_post_with_audience' || name === 'publish_meal_post' || name === 'publish_activity_post') {
      const data = req.postDataJSON()
      const at = new Date()
      posts.unshift({
        id: data.draft_id, user_id: userId, created_at: at.toISOString(),
        caption: data.post_caption, post_kind: name === 'publish_meal_post' ? 'meal' : data.activity_kind ?? null, activity_name: data.activity_name, activity_value: data.activity_value, photo_urls: data.selected_photos, discoverable: data.post_audience === 'everyone',
        workout: data.activity_category ? {
          id: data.draft_id, name: data.activity_name ?? data.activity_category, activity_category: data.activity_category, distance_km: data.activity_distance,
          started_at: new Date(at.getTime() - (data.activity_minutes ?? 0) * 60_000).toISOString(), ended_at: at.toISOString(), paused_seconds: 0, workout_sets: [],
        } : null,
      })
      body = data.selected_photos
    }
    if (name === 'leaderboard_week') body = [{ user_id: userId, workouts: 1, minutes: 38, volume_kg: 0 }]
    if (name === 'list_workout_challenges_with_photos') body = challenges
    if (name === 'community_streak_ranking' || name === 'community_streak_ranking_page') body = [{ user_id: hostId, display_name: 'Marina', streak: 3, active_days: 6, position: 1 }]
    if (name === 'challenge_photo_ranking' || name === 'challenge_photo_ranking_page') {
      const challenge = challenges.find(({ id }) => id === req.postDataJSON().target)
      body = [{ user_id: hostId, display_name: 'Marina', streak: 2, active_days: 3, position: 1 }]
      if (challenge?.joined) body.push({ user_id: userId, display_name: 'Alex', streak: 0, active_days: 0, today_photos: 1, position: 2 })
      if (name.endsWith('_page') && challenge?.id === challengeId && !challenge.joined) {
        const positions = [...body, ...Array.from({ length: 30 }, (_, index) => ({
          user_id: 'rank-' + (index + 2), display_name: 'Atleta ' + (index + 2), streak: 0, active_days: 0, position: index + 2,
        }))]
        const { page_offset } = req.postDataJSON()
        body = positions.slice(page_offset, page_offset + 30)
      }
    }
    if (name === 'workout_challenges' && method === 'POST') {
      const input = req.postDataJSON()
      challenges.unshift({
        ...input, ends_on: new Date(Date.parse(input.starts_on) + input.duration_days * 86_400_000).toISOString().slice(0, 10),
        participant_count: 1, active_days: 0, joined: true, is_creator: true, closed: false,
      })
      return route.fulfill({ status: 201, json: [{ photo_urls: input.photo_urls }] })
    }
    if (name === 'workout_challenges' && (method === 'PATCH' || method === 'DELETE')) {
      const index = challenges.findIndex(({ id }) => id === url.searchParams.get('id')?.slice(3))
      if (method === 'PATCH') Object.assign(challenges[index], req.postDataJSON())
      const challenge = method === 'PATCH' ? challenges[index] : challenges.splice(index, 1)[0]
      return route.fulfill({ json: { photo_urls: challenge.photo_urls } })
    }
    if (name === 'workout_challenge_members') {
      const challenge = challenges.find(({ id }) => id === (method === 'POST' ? req.postDataJSON().challenge_id : url.searchParams.get('challenge_id')?.slice(3)))
      challenge.joined = method === 'POST'
      challenge.participant_count = challenge.joined ? 2 : 1
      challenge.active_days = challenge.joined ? 1 : 0
      return route.fulfill({ status: method === 'POST' ? 201 : 204 })
    }
    if (name === 'create_community_with_categories') {
      const input = req.postDataJSON()
      groups.push({ id: input.draft_id, owner_id: userId, name: input.community_name, bio: input.community_bio,
        category: input.community_category, additional_categories: input.additional_categories, photo_url: input.cover_url, host: me, members: [{ count: 0 }] })
      body = input.cover_url
    }
    if (name === 'communities') {
      const id = url.searchParams.get('id')?.slice(3)
      if (method === 'DELETE') {
        const index = groups.findIndex((community) => community.id === id && community.owner_id === userId)
        if (index === -1) return route.fulfill({ json: null })
        const [group] = groups.splice(index, 1)
        joined.delete(group.id)
        return route.fulfill({ json: { id: group.id, photo_url: group.photo_url } })
      }
      if (method === 'PATCH') {
        const group = groups.find((community) => community.id === id && community.owner_id === userId)
        Object.assign(group, req.postDataJSON())
        return route.fulfill({ json: { photo_url: group.photo_url } })
      }
      body = id ? groups.find((group) => group.id === id) ?? null
        : groups.filter((group) => !url.searchParams.has('owner_id') || group.owner_id === userId)
    }
    if (name === 'list_community_cards_with_categories') {
      const { mine_only, search_term, category_filter } = req.postDataJSON()
      body = groups
        .filter((group) => (group.owner_id === userId || joined.has(group.id)) === mine_only)
        .filter((group) => (!search_term || group.name.includes(search_term)) && (!category_filter || [group.category, ...(group.additional_categories ?? [])].includes(category_filter)))
        .map((group) => ({ ...group, member_total: 1 + group.members[0].count }))
    }
    if (name === 'community_members') {
      if (method === 'POST') {
        const { community_id } = req.postDataJSON()
        joined.add(community_id)
        groups.find(({ id }) => id === community_id).members[0].count = 1
        return route.fulfill({ status: 201 })
      }
      const group = url.searchParams.get('community_id')?.slice(3)
      if (method === 'HEAD') {
        return route.fulfill({ status: 200, headers: {
          'Content-Range': joined.has(group) ? '0-0/1' : '*/0',
          'Access-Control-Expose-Headers': 'Content-Range',
        } })
      }
      if (method === 'DELETE') {
        joined.delete(group)
        groups.find(({ id }) => id === group).members[0].count = 0
        return route.fulfill({ status: 204 })
      }
      const select = url.searchParams.get('select')
      if (select === 'user_id') body = joined.has(group) ? { user_id: userId } : null
      else if (select?.startsWith('person:')) body = joined.has(group) ? [{ person: me }] : []
      else body = groups.filter(({ id }) => joined.has(id)).map((community) => ({ community }))
    }
    if (url.pathname.includes('/storage/v1/object/')) {
      if (method === 'POST') return route.fulfill({ json: { Key: url.pathname } })
      if (method === 'DELETE') return route.fulfill({ json: [] })
      return route.fulfill({ contentType: 'image/gif', body: gif })
    }
    return route.fulfill({ json: body })
  })
  await page.goto('/?tab=feed')
})

async function attachPhoto(page, dialog) {
  await dialog.getByRole('button', { name: 'Adicionar foto' }).click()
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Escolher da galeria' }).click()
  await (await choosing).setFiles({ name: 'treino.gif', mimeType: 'image/gif', buffer: gif })
}

test('publishes a workout with its modality in the header from the fixed feed action', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Seções do feed' })
  await expect(nav.getByRole('link', { name: 'Amigos' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Conversar com a Tally' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nova publicação' })).toHaveCount(0)
  const button = page.getByRole('button', { name: 'Adicionar treino' })
  await expect(button).toBeVisible()
  expect(await button.evaluate((el) => getComputedStyle(el.parentElement).position)).toBe('fixed')
  await expect(button).not.toHaveAttribute('draggable', 'true')
  await button.click()
  const workout = page.getByRole('dialog', { name: 'Adicionar treino' })
  await workout.getByRole('button', { name: 'Modalidade' }).click()
  const picker = page.getByRole('dialog', { name: 'Modalidades' })
  await picker.getByRole('searchbox', { name: 'Buscar modalidade' }).fill('Cicli')
  await picker.getByRole('button', { name: 'Ciclismo' }).click()
  await expect(workout.getByLabel('Nome do treino')).toHaveCount(0)
  await expect(workout.getByLabel('Duração (min)')).toHaveCount(0)
  await expect(workout.getByLabel('Distância (km)')).toHaveCount(0)
  await workout.getByLabel('Legenda do treino').fill('Pedal da manhã')
  await attachPhoto(page, workout)
  await expect(workout.getByText('1/3 fotos')).toBeVisible()
  await attachPhoto(page, workout)
  await expect(workout.getByText('2/3 fotos')).toBeVisible()
  await attachPhoto(page, workout)
  await expect(workout.getByText('3/3 fotos')).toBeVisible()
  await expect(workout.getByRole('button', { name: 'Adicionar foto' })).toHaveCount(0)
  await workout.getByRole('button', { name: /Quem pode ver/ }).click()
  await page.getByRole('dialog', { name: 'Quem pode ver?' }).getByRole('button', { name: 'Postar para todos' }).click()
  const publishing = page.waitForRequest((request) => request.url().includes('/rpc/publish_post_with_audience'))
  await workout.getByRole('button', { name: 'Publicar treino' }).click()
  expect((await publishing).postDataJSON()).toMatchObject({ activity_category: 'Ciclismo', activity_minutes: null, activity_distance: null, post_audience: 'everyone' })
  const activity = page.getByRole('listitem').filter({ hasText: 'Pedal da manhã' })
  await expect(activity).toContainText('Ciclismo')
  await expect(activity).toHaveCSS('border-radius', '20px')
  await expect(activity.getByText('+72 XP')).toHaveCSS('color', 'rgb(203, 252, 85)')
  await expect(activity.getByRole('heading', { name: 'Ciclismo' })).not.toHaveCSS('color', 'rgb(236, 236, 241)')
  await expect(page.getByRole('button', { name: 'Adicionar treino' })).toHaveCSS('background-color', 'color(srgb 0.796078 0.988235 0.333333 / 0.9)')
  await expect(activity.getByRole('img', { name: 'Foto 1 da publicação' })).toBeVisible()
  await activity.getByRole('button', { name: 'Alex e mais 3 pessoas' }).click()
  const participants = page.getByRole('dialog', { name: 'Participantes do treino' })
  await expect(participants.getByRole('link')).toHaveCount(4)
  await expect(participants.getByRole('link', { name: /Marina/ })).toBeVisible()
  await participants.getByRole('button', { name: 'Fechar' }).click()
  expect(await activity.getByRole('heading', { name: 'Ciclismo', exact: true }).evaluate((el) => el.getBoundingClientRect().top))
    .toBeLessThan(await activity.getByText('Pedal da manhã').evaluate((el) => el.getBoundingClientRect().top))
  await nav.getByRole('link', { name: 'Explorar' }).click()
  await expect(page.getByText('Pedal da manhã')).toBeVisible()
  await activity.getByRole('link', { name: 'Ver treino completo: Ciclismo' }).click()
  await expect(page).toHaveURL(/\/workouts\/view\//)
  await page.getByRole('button', { name: 'Remover treino', exact: true }).click()
  const removal = page.getByRole('dialog', { name: 'Remover este treino?' })
  const request = page.waitForRequest('**/rpc/remove_finished_workout')
  await removal.getByRole('button', { name: 'Remover treino' }).click()
  expect((await request).postDataJSON()).toHaveProperty('session_id')
  await expect(page).toHaveURL(/section=explore/)
  await expect(activity).toHaveCount(0)
})

test('lists user-created challenges, supports joining and leaving, and creates one with a fixed action', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Seções do feed' }).getByRole('link', { name: 'Desafios' }).click()
  await expect(page.getByRole('navigation', { name: 'Seções do feed' }).getByRole('link', { name: 'Desafios' })).toHaveCSS('color', 'rgb(255, 255, 255)')
  await page.getByRole('link', { name: /Treine durante 7 dias/ }).click()
  await expect(page).toHaveURL('/feed/challenges/' + challengeId)
  await expect(page.getByRole('heading', { name: 'Treine durante 7 dias' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Pódio' })).toContainText('Marina')
  await expect(page.getByRole('button', { name: 'Enviar foto de treino' })).toHaveCount(0)
  const join = page.getByRole('button', { name: 'Participar do desafio' })
  const [cover, joinBox] = await Promise.all([
    page.getByRole('article').boundingBox(),
    join.boundingBox(),
  ])
  expect(joinBox.width).toBeCloseTo(cover.width, 0)
  expect(joinBox.y + joinBox.height).toBeGreaterThan(830)
  await page.getByRole('link', { name: 'Ver ranking' }).click()
  await expect(page).toHaveURL('/feed/challenges/' + challengeId + '/ranking')
  await expect(page.getByRole('heading', { name: 'Ranking do desafio' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Posições' }).getByRole('listitem')).toHaveCount(30)
  await page.getByRole('button', { name: 'Ver mais posições' }).click()
  await expect(page.getByRole('list', { name: 'Posições' }).getByRole('listitem')).toHaveCount(31)
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await page.getByRole('button', { name: 'Participar do desafio' }).click()
  await expect(page.getByRole('progressbar', { name: 'Progresso de Treino' })).toHaveAttribute('value', '1')
  await expect(page.getByRole('progressbar', { name: 'Progresso de Treino' })).toHaveAttribute('max', '2')
  await expect(page.getByRole('list', { name: 'Pódio' })).toContainText('Alex')
  await expect(page.getByText('2 participantes')).toBeVisible()
  await page.getByRole('button', { name: 'Sair do desafio' }).click()
  await page.getByRole('dialog', { name: 'Sair do desafio?' }).getByRole('button', { name: 'Sair do desafio' }).click()
  await expect(page.getByRole('button', { name: 'Participar do desafio' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enviar foto de treino' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Voltar' }).click()

  const create = page.getByRole('button', { name: 'Criar desafio' })
  expect(await create.evaluate((el) => getComputedStyle(el.parentElement).position)).toBe('fixed')
  await create.click()
  const dialog = page.getByRole('dialog', { name: 'Criar desafio' })
  await dialog.getByLabel('Nome do desafio').fill('30 dias em movimento')
  await dialog.getByLabel('Descrição').fill('Um treino por dia, em qualquer modalidade.')
  const workoutGoal = dialog.getByRole('group', { name: 'Treino', exact: true })
  const mealGoal = dialog.getByRole('group', { name: 'Dieta / refeição', exact: true })
  const [workoutBox, mealBox] = await Promise.all([workoutGoal.boundingBox(), mealGoal.boundingBox()])
  expect(mealBox.x).toBeCloseTo(workoutBox.x)
  expect(mealBox.y).toBeGreaterThan(workoutBox.y)
  await dialog.getByText('Por semana', { exact: true }).click()
  await workoutGoal.getByRole('spinbutton', { name: 'Fotos de treino', exact: true }).fill('5')
  await dialog.getByRole('group', { name: 'Leitura', exact: true }).getByRole('radio', { name: 'Posts' }).check()
  await dialog.getByRole('spinbutton', { name: 'Posts de leitura' }).fill('12')
  await dialog.getByRole('group', { name: 'Estudo', exact: true }).getByRole('radio', { name: 'Fotos' }).check()
  await dialog.getByRole('spinbutton', { name: 'Fotos de estudo' }).fill('0')
  await expect(dialog.getByRole('group', { name: 'Passos', exact: true })).toHaveCount(0)
  await dialog.getByRole('group', { name: 'Passos por dia' }).getByRole('spinbutton').fill('5000')
  await expect(dialog.getByRole('radio', { name: 'Por semana' })).toBeChecked()
  await attachPhoto(page, dialog)
  const saveRequest = page.waitForRequest((request) => new URL(request.url()).pathname.endsWith('/workout_challenges') && request.method() === 'POST')
  await dialog.getByRole('button', { name: 'Criar desafio' }).click()
  const saved = (await saveRequest).postDataJSON()
  expect(saved.steps_per_day).toBe(5000)
  expect(saved.requirements).toEqual({
    workout: { mode: 'photo', goal: 5 }, reading: { mode: 'post', goal: 12 },
  })
  await expect(page.getByRole('heading', { name: '30 dias em movimento' })).toBeVisible()
  const own = page.getByRole('listitem').filter({ hasText: '30 dias em movimento' })
  await expect(own.getByRole('img', { name: 'Capa do desafio' })).toBeVisible()
  await expect(own.getByRole('heading', { name: 'Esta semana' })).toBeVisible()
  await expect(own.getByText('Post de leitura')).toBeVisible()
  await expect(own.getByRole('progressbar', { name: 'Progresso de passos' })).toHaveAttribute('aria-valuetext', '0 / 5.000')
  await own.getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Metas de hoje' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Conecte o app Saúde' })).toBeVisible()
  const manage = page.getByRole('region', { name: 'Gerenciar desafio' })
  const [manageBox, editButton, deleteButton] = await Promise.all([
    manage.boundingBox(),
    manage.getByRole('button', { name: 'Editar desafio' }).boundingBox(),
    manage.getByRole('button', { name: 'Excluir desafio' }).boundingBox(),
  ])
  expect(editButton.width).toBeCloseTo(deleteButton.width, 0)
  expect(deleteButton.x + deleteButton.width).toBeCloseTo(manageBox.x + manageBox.width, 0)
  await manage.getByRole('button', { name: 'Editar desafio' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar desafio' })
  await edit.getByLabel('Nome do desafio').fill('Consistência à prova')
  await edit.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('heading', { name: 'Consistência à prova' })).toBeVisible()
  await page.getByRole('button', { name: 'Excluir desafio' }).click()
  await page.getByRole('dialog', { name: 'Excluir este desafio?' }).getByRole('button', { name: 'Excluir desafio' }).click()
  await expect(page.getByRole('link', { name: /Consistência à prova/ })).toHaveCount(0)
})

test('lists invitations and accepts from the bottom banner', async ({ page }) => {
  await page.getByRole('button', { name: 'Notificações (1 nova)' }).click()
  const notifications = page.getByRole('dialog', { name: 'Notificações' })
  await notifications.getByRole('button', { name: 'Convites' }).click()
  await expect(notifications.getByText(/convidou você para treinar junto/)).toBeVisible()
  const banner = page.getByRole('region', { name: 'Convite para treino em conjunto' })
  await expect(banner).toBeVisible()
  const request = page.waitForRequest('**/rpc/respond_workout_invite')
  await banner.getByRole('button', { name: 'Aceitar convite' }).click()
  expect((await request).postDataJSON()).toMatchObject({ accept: true })
  await expect(page).toHaveURL('/workouts/active/dupla')
  await page.setViewportSize({ width: 320, height: 620 })
  await page.route('**/rest/v1/follows?*', (route) => route.fulfill({ json: [{ following_id: hostId, follower_id: hostId }] }))
  await page.route('**/rest/v1/workout_collaborations?*', (route) => route.fulfill({ status: 201 }))
  await page.getByRole('button', { name: 'Convidar para treinar' }).click()
  const invite = page.getByRole('dialog', { name: 'Convidar para treinar' })
  await invite.getByRole('searchbox').fill('Marina')
  const send = invite.getByRole('button', { name: 'Convidar', exact: true })
  await expect(send).toBeVisible()
  expect(await invite.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await send.click()
  await expect(invite.getByRole('button', { name: 'Enviado' })).toBeDisabled()
})

test('expires a workout invitation while the app is open', async ({ page }) => {
  const banner = page.getByRole('region', { name: 'Convite para treino em conjunto' })
  await expect(banner).toBeVisible()
  await page.clock.install()
  await page.clock.fastForward(10_100)
  await expect(banner).toHaveCount(0)
  await page.getByRole('button', { name: 'Notificações (1 nova)' }).click()
  await expect(page.getByText('Convite expirado')).toBeVisible()
})

test('shows the previous monthly summary on days one through three in São Paulo', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T03:00:00Z'))
  const summaryRequest = page.waitForRequest('**/rpc/monthly_activity_summary')
  await page.goto('/')
  expect((await summaryRequest).postDataJSON()).toEqual({ month_start: '2026-12-01' })
  const summary = page.getByRole('dialog', { name: 'Resumo mensal' })
  await expect(summary).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Resumo mensal' })).toHaveCount(0)
  await expect(page.getByText('1 h 20 min', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Compartilhar resumo' }).click()
  const preview = page.getByRole('dialog', { name: 'Compartilhar resumo' })
  await expect(preview.getByRole('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect(preview.getByRole('link', { name: 'Baixar PNG' })).toHaveAttribute('download', 'hebbian-month.png')
  await preview.getByRole('button', { name: 'Fechar' }).click()
  await summary.getByRole('button', { name: 'Fechar' }).click()
  await page.reload()
  await expect(summary).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2027-01-04T02:59:00Z'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Seu resumo mensal chegou' })).toBeVisible()
  await page.clock.setFixedTime(new Date('2027-01-04T03:00:00Z'))
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Início' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Seu resumo mensal chegou' })).toHaveCount(0)
})

test('opens the side menu and creates, joins, and leaves communities', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir menu lateral' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  const navigation = menu.getByRole('navigation', { name: 'Funcionalidades do Hebbian' })
  await expect(navigation.getByRole('listitem')).toHaveCount(7)
  await expect(navigation.getByRole('button', { name: 'Hebbian Pro' })).toBeDisabled()
  await expect(menu.getByRole('link', { name: '8 Seguindo' })).toHaveAttribute('href', '/profile/following')
  await expect(menu.getByRole('link', { name: '12 Seguidores' })).toHaveAttribute('href', '/profile/followers')
  await navigation.getByRole('button', { name: 'Notificações' }).click()
  await expect(page.getByRole('dialog', { name: 'Notificações' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Notificações' }).getByRole('button', { name: 'Voltar' }).click()
  await page.getByRole('button', { name: 'Abrir menu lateral' }).click()
  await menu.getByRole('link', { name: 'Comunidade', exact: true }).click()
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Seções do feed' }).getByRole('link', { name: 'Comunidades' })).toHaveCSS('color', 'rgb(255, 255, 255)')
  await page.getByRole('button', { name: 'Filtrar por modalidade' }).click()
  const directoryFilter = page.getByRole('dialog', { name: 'Categorias de comunidade' })
  await directoryFilter.getByRole('searchbox').fill('corrida')
  await directoryFilter.getByRole('button', { name: 'Corrida', exact: true }).click()
  await page.getByRole('link', { name: /Corrida de bairro/ }).click()
  await expect(page.getByText('Treinos no parque aos sábados.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Marina/ })).toHaveAttribute('href', '/profiles/' + hostId)
  await expect(page.getByRole('link', { name: 'Editar comunidade' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Excluir comunidade' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Entrar na comunidade' }).click()
  await expect(page.getByText('Você faz parte')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Pódio' })).toContainText('3 dias seguidos')
  await page.getByRole('link', { name: 'Ver ranking' }).click()
  await expect(page).toHaveURL('/feed/communities/' + groupId + '/ranking')
  await expect(page.getByRole('heading', { name: 'Ranking da comunidade' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Posições' })).toContainText('Marina')
  await page.getByRole('link', { name: 'Voltar', exact: true }).click()
  await expect(page.getByText('2 membros · Pública')).toBeVisible()
  await page.getByRole('button', { name: 'Sair da comunidade' }).click()
  await page.getByRole('dialog', { name: 'Sair da comunidade?' }).getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Entrar na comunidade' })).toBeVisible()

  await page.getByRole('link', { name: 'Voltar às comunidades' }).click()
  await page.getByRole('link', { name: 'Criar comunidade' }).click()
  await page.getByLabel('Nome da comunidade').fill('Equipe do tatame')
  await page.getByLabel('Bio').fill('Treinos de terça e quinta.')
  await page.getByRole('button', { name: 'Categorias da comunidade' }).click()
  await page.getByRole('searchbox', { name: 'Buscar modalidade' }).fill('Jiu')
  await page.getByRole('button', { name: 'Jiu-jitsu' }).click()
  await page.getByRole('searchbox', { name: 'Buscar modalidade' }).fill('')
  await page.getByRole('button', { name: 'Musculação', exact: true }).click()
  const categoryDialog = page.getByRole('dialog', { name: 'Categorias da comunidade' })
  await expect(categoryDialog.getByRole('button', { pressed: true })).toHaveCount(1)
  const unselectedBorder = await categoryDialog.getByRole('button', { name: 'Boxe', exact: true }).evaluate((el) => getComputedStyle(el).borderTopColor)
  await expect(categoryDialog.getByRole('button', { name: 'Musculação', exact: true })).toHaveCSS('border-top-color', unselectedBorder)
  await expect(categoryDialog.getByRole('button', { name: 'Confirmar categorias (1)' })).toBeVisible()
  await categoryDialog.getByRole('button', { name: 'Musculação', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Buscar modalidade' }).fill('Corrida')
  await page.getByRole('button', { name: 'Corrida' }).click()
  await page.getByRole('button', { name: 'Confirmar categorias (3)' }).click()
  await page.evaluate(() => { window.createImageBitmap = () => Promise.reject(new Error('Bitmap decoder unavailable')) })
  await attachPhoto(page, page.getByRole('main'))
  const crop = page.getByRole('dialog', { name: 'Ajustar foto da comunidade' })
  await expect(crop.getByLabel('Enquadramento da foto da comunidade')).toBeVisible()
  await crop.getByLabel('Zoom').fill('2')
  await crop.getByRole('button', { name: 'Usar esta foto' }).click()
  await expect(page.getByRole('img', { name: 'Foto da comunidade' })).toBeVisible()
  await page.getByRole('button', { name: 'Criar comunidade' }).click()
  await expect(page.getByRole('heading', { name: 'Equipe do tatame' })).toBeVisible()
  await expect(page.getByText('Você criou esta comunidade')).toBeVisible()
  for (const category of ['Musculação', 'Jiu-jitsu', 'Corrida']) await expect(page.getByText(category, { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Editar comunidade' }).click()
  await expect(page.getByLabel('Nome da comunidade')).toHaveValue('Equipe do tatame')
  await page.getByLabel('Nome da comunidade').fill('Equipe do tatame BJJ')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(page.getByRole('heading', { name: 'Equipe do tatame BJJ' })).toBeVisible()
  await page.getByRole('link', { name: 'Voltar às comunidades' }).click()
  await expect(page.getByRole('link', { name: /Equipe do tatame BJJ/ })).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading').first()).toHaveText('Minhas comunidades')

  await page.getByRole('link', { name: /Equipe do tatame BJJ/ }).click()
  const remove = page.getByRole('button', { name: 'Excluir comunidade' })
  const editCommunity = page.getByRole('link', { name: 'Editar comunidade' })
  const [removeBox, editBox] = await Promise.all([remove.boundingBox(), editCommunity.boundingBox()])
  expect(removeBox.width).toBeCloseTo(editBox.width, 0)
  await remove.click()
  const confirmation = page.getByRole('dialog', { name: 'Excluir comunidade?' })
  await expect(confirmation).toContainText('Equipe do tatame BJJ')
  await confirmation.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('heading', { name: 'Equipe do tatame BJJ' })).toBeVisible()
  await remove.click()
  await confirmation.getByRole('button', { name: 'Excluir comunidade' }).click()
  await expect(page).toHaveURL('/?tab=feed&section=communities')
  await expect(page.getByRole('link', { name: /Equipe do tatame BJJ/ })).toHaveCount(0)
})

test('publishes a saved routine as Musculação and expands the feed preview', async ({ page }) => {
  const routine = { id: 'plan-a', name: 'Treino ABC', tags: [], routine_exercises: [] }
  const exercises = ['Supino', 'Remada', 'Agachamento', 'Rosca', 'Leg press'].map((name) => ({ name, sets: 3, rest: 90 }))
  let post
  await page.route('**/rest/v1/workout_routines?*', (route) => route.fulfill({ json: [routine] }))
  await page.route('**/rest/v1/rpc/publish_routine_post', (route) => {
    const payload = route.request().postDataJSON()
    expect(payload).toMatchObject({ source_routine: routine.id, post_audience: 'friends' })
    post = { id: payload.draft_id, user_id: userId, caption: payload.post_caption, created_at: new Date().toISOString(),
      workout: null, shared_routine: { name: routine.name, exercises } }
    return route.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/posts?*', (route) => route.fulfill({ json: post ? [post] : [] }))
  await page.goto('/workouts')
  await page.getByRole('button', { name: 'Opções de Treino ABC' }).click()
  await page.getByRole('button', { name: 'Publicar rotina' }).click()
  await page.getByRole('dialog', { name: 'Publicar rotina' }).getByRole('button', { name: 'Publicar no feed' }).click()
  await expect(page).toHaveURL('/?tab=feed&section=friends')
  const list = page.getByRole('list', { name: 'Publicações de Amigos' })
  await expect(list.getByText('Musculação')).toBeVisible()
  const preview = list.getByRole('region', { name: 'Exercícios do treino' })
  await expect(preview.getByRole('listitem')).toHaveCount(3)
  await preview.getByRole('button', { name: 'Ver mais 2 exercícios' }).click()
  await expect(preview.getByRole('listitem')).toHaveCount(5)
  await page.getByRole('tab', { name: 'Início', exact: true }).click()
  const homeFeed = page.getByRole('region', { name: 'Feed', exact: true })
  await expect(homeFeed.getByText(routine.name, { exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Feed', exact: true })).toBeVisible()
})

test('lets the community owner block and unblock a member', async ({ page }) => {
  let present = true
  let blocked = false
  await page.route('**/rest/v1/communities?*', (route) => route.fulfill({
    json: { id: groupId, owner_id: userId, name: 'Meu clube', bio: '', category: 'Musculação' },
  }))
  await page.route('**/rest/v1/community_members?*', (route) => {
    const select = new URL(route.request().url()).searchParams.get('select')
    if (select.includes('person:')) return route.fulfill({ json: present ? [{ person: host }] : [] })
    return route.fulfill({ json: null, headers: { 'content-range': present ? '0-0/1' : '*/0' } })
  })
  await page.route('**/rest/v1/community_blocks?*', (route) => {
    const select = new URL(route.request().url()).searchParams.get('select')
    return route.fulfill({ json: select.includes('person:') ? (blocked ? [{ person: host }] : []) : null })
  })
  await page.route('**/rest/v1/rpc/moderate_community_member', (route) => {
    const { target_member, moderation } = route.request().postDataJSON()
    expect(target_member).toBe(hostId)
    if (moderation === 'block') { blocked = true; present = false }
    if (moderation === 'unblock') blocked = false
    return route.fulfill({ status: 204 })
  })
  await page.goto('/feed/communities/' + groupId)
  await page.getByRole('button', { name: 'Gerenciar Marina' }).click()
  await page.getByRole('dialog', { name: 'Marina' }).getByRole('button', { name: 'Bloquear membro' }).click()
  await page.getByRole('dialog', { name: 'Bloquear membro?' }).getByRole('button', { name: 'Bloquear membro' }).click()
  await expect(page.getByRole('heading', { name: 'Membros bloqueados' })).toBeVisible()
  await page.getByRole('button', { name: 'Desbloquear' }).click()
  await expect(page.getByRole('heading', { name: 'Membros bloqueados' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Gerenciar Marina' })).toHaveCount(0)
})


test('publishes a meal and preserves its audience and colored like action', async ({ page }) => {
  await page.getByRole('button', { name: 'Adicionar treino', exact: true }).click()
  await page.getByRole('button', { name: 'Refeição', exact: true }).click()
  const composer = page.getByRole('dialog', { name: 'Adicionar refeição' })
  await composer.getByRole('textbox', { name: 'Legenda da refeição' }).fill('Arroz, feijão e legumes')
  await composer.getByRole('button', { name: /Quem pode ver/ }).click()
  const audience = page.getByRole('dialog', { name: 'Quem pode ver?' })
  await audience.getByRole('button', { name: /Só eu/ }).click()
  const request = page.waitForRequest('**/rpc/publish_meal_post')
  await composer.getByRole('button', { name: 'Publicar refeição' }).click()
  expect((await request).postDataJSON()).toMatchObject({ post_caption: 'Arroz, feijão e legumes', post_audience: 'self' })
  const post = page.getByRole('listitem').filter({ hasText: 'Arroz, feijão e legumes' })
  await expect(post.getByText('Refeição', { exact: true })).toBeVisible()
  await expect(post.getByRole('button', { name: 'Curtir' }).locator('svg')).toHaveCSS('color', 'rgb(242, 85, 103)')
})

test('allows optional durations, shows color and deletes study and reading posts', async ({ page }) => {
  for (const [button, title, field, name, kind] of [
    ['Estudo', 'Adicionar estudo', 'Tópico do estudo', 'Equações diferenciais', 'study'],
    ['Leitura', 'Adicionar leitura', 'Nome do livro', 'A hora da estrela', 'reading'],
  ]) {
    await page.getByRole('button', { name: 'Adicionar treino' }).click()
    await expect(page.getByRole('group', { name: 'Tipo de publicação' }).getByRole('button', { name: 'Passos' })).toHaveCount(0)
    await page.getByRole('button', { name: button, exact: true }).click()
    const composer = page.getByRole('dialog', { name: title })
    const publish = composer.getByRole('button', { name: 'Publicar ' + button.toLowerCase() })
    if (kind === 'reading') await composer.getByLabel('Duração em minutos (opcional)').fill('25')
    await composer.getByLabel(field).fill('   ')
    await expect(publish).toBeDisabled()
    await composer.getByLabel(field).fill(name)
    const pending = page.waitForRequest((request) => request.url().endsWith('/publish_activity_post'))
    await publish.click()
    expect((await pending).postDataJSON()).toMatchObject({ activity_kind: kind, activity_name: name, activity_value: kind === 'reading' ? 25 : null })
    const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) })
    await expect(card.getByText(button, { exact: true })).toHaveCSS('color', kind === 'reading' ? 'rgb(113, 223, 196)' : 'rgb(200, 165, 255)')
    await card.getByRole('button', { name: 'Opções de ' + button.toLowerCase() }).click()
    await page.getByRole('button', { name: 'Excluir ' + button.toLowerCase(), exact: true }).click()
    await page.getByRole('button', { name: 'Excluir publicação', exact: true }).click()
    await expect(card).toHaveCount(0)
  }
})

test('slides the glass selection with the page and commits the destination only once', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(nav).toBeVisible()
  const main = page.getByRole('main')
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
  const touch = (type, x) => client.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 370 }] })
  const before = await nav.boundingBox()
  const beforeMain = await main.boundingBox()
  const indicator = nav.locator('[data-nav-indicator]')
  await expect(indicator).toHaveCount(1)
  const indicatorOffset = async () => (await indicator.boundingBox()).x - (await nav.boundingBox()).x
  const initialIndicator = await indicatorOffset()
  const tabWidth = (await nav.getByRole('link', { name: 'Rotina' }).boundingBox()).width
  await touch('touchStart', 290)
  await touch('touchMove', 235)
  await expect.poll(async () => Math.round((await nav.boundingBox()).x - before.x)).toBe(-55)
  await expect.poll(async () => Math.round((await main.boundingBox()).x - beforeMain.x)).toBe(-55)
  const preview = page.locator('[data-swipe-preview="/routine"]')
  await expect(preview.locator('button[aria-label="Novo hábito"]')).toBeVisible()
  expect(Math.round((await preview.boundingBox()).x)).toBe(335)
  expect(await indicatorOffset()).toBeCloseTo(initialIndicator + tabWidth * 55 / beforeMain.width, 0)
  await touch('touchMove', 185)
  await expect.poll(indicatorOffset).toBeGreaterThan(initialIndicator + tabWidth * .2)
  expect(await indicatorOffset()).toBeLessThan(initialIndicator + tabWidth)
  await touch('touchCancel')
  await expect.poll(async () => Math.round((await nav.boundingBox()).x - before.x)).toBe(0)
  await expect(page).toHaveURL(/tab=feed/)
  await expect(preview).toHaveCount(0)
  await expect.poll(async () => Math.round(await indicatorOffset())).toBe(Math.round(initialIndicator))

  await touch('touchStart', 290)
  await touch('touchMove', 155)
  await touch('touchEnd')
  await expect(page).toHaveURL('/routine')
  expect((await main.boundingBox()).x).toBeCloseTo(beforeMain.x, 0)
  await expect(nav).toBeVisible()
  await expect.poll(async () => Math.round(await indicatorOffset())).toBe(Math.round(initialIndicator + tabWidth))
  await touch('touchStart', 124)
  await touch('touchMove', 208)
  await expect(page.locator('dialog:not([open])').getByText('Hebbian Pro')).toBeVisible()
  await expect.poll(async () => Math.round((await nav.boundingBox()).x - before.x)).toBe(84)
  await touch('touchEnd')
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu).toBeVisible()
  await expect(page).toHaveURL('/routine')
  await menu.getByRole('button', { name: 'Fechar' }).click()
  let resumeLoading
  const loadingGate = new Promise((resolve) => { resumeLoading = resolve })
  await page.route('**/CalendarPage-*.js', async (route) => {
    await loadingGate
    await route.continue()
  })
  try {
    await nav.getByRole('link', { name: 'Calendário' }).click()
    await expect(page).toHaveURL('/routine')
    await expect(main).toBeVisible()
  } finally {
    resumeLoading()
  }
  await expect(page).toHaveURL('/calendar')
  await expect(nav).toBeVisible()
  const calendarX = (await nav.getByRole('link', { name: 'Calendário' }).boundingBox()).x
  await expect.poll(async () => Math.round((await indicator.boundingBox()).x)).toBe(Math.round(calendarX))
})

test('keeps the navigation glass clear of the water habit save action', async ({ page }) => {
  await page.goto('/routine?tab=habits&edit=water')
  const dialog = page.getByRole('dialog', { name: 'Editar hábito' })
  await expect(dialog.getByText('Meta de água')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeHidden()
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
})
