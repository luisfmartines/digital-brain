import { supabase } from '../../lib/supabase'

const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
export type GoogleAttempt = { secret: string; expires: number }

export async function startExpoGoogleLogin(open: (url: string) => Promise<void>): Promise<GoogleAttempt> {
  const secret = hex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  const ticket = hex(new Uint8Array(digest))
  const redirectTo = new URL('/functions/v1/google-login-return/' + ticket, process.env.EXPO_PUBLIC_SUPABASE_URL).href
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  })
  if (error || !data.url) throw new Error('Não foi possível abrir o login do Google.')
  await open(data.url)
  return { secret, expires: Date.now() + 10 * 60_000 }
}

export async function readExpoGoogleLogin(attempt: GoogleAttempt) {
  const { data, error } = await supabase.functions.invoke<{ code: string | null }>('google-login-return', {
    body: { secret: attempt.secret },
  })
  if (error) throw error
  return data?.code ?? null
}

