import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/useAuth'
import { useProfile } from '../features/profile/useProfile'
import { isCalendarPending, pendingConversation } from '../features/onboarding/conversation'

import Splash from '../components/layout/Splash'
import WorkoutInviteBanner from '../components/layout/WorkoutInviteBanner'

export function PublicOnly() {
  const { session, loading } = useAuth()
  if (loading) return <Splash />
  return session ? <Navigate to="/" replace /> : <Outlet />
}

export function RequireAuth() {
  const { session, loading } = useAuth()
  if (loading) return <Splash />
  return session ? <Outlet /> : <Navigate to="/welcome" replace />
}

export function RequireOnboarded() {
  const { user } = useAuth()
  const { data: profile, isLoading } = useProfile()
  if (isLoading) return <Splash />
  return isCalendarPending(user?.id) || (profile && !profile.onboarding_completed && pendingConversation(user?.email)) ? <Navigate to="/onboarding/finish" replace />
    : <><Outlet /><WorkoutInviteBanner /></>
}
