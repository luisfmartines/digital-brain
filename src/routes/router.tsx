import { createBrowserRouter, createHashRouter, Navigate } from 'react-router-dom'
import AppShell from '../components/layout/AppShell'
import Splash from '../components/layout/Splash'
import { PublicOnly, RequireAuth, RequireOnboarded } from './guards'
import * as Pages from './lazyPages'
import { primaryPages } from './primaryPages'
import { isNative } from '../expo/device'

const createRouter = isNative ? createHashRouter : createBrowserRouter

export const router = createRouter([
  ...(__DEV__ ? [{
    path: '/dev/tally',
    lazy: { Component: async () => (await import('../pages/assistant/AiAvatarReviewPage')).default },
  }] : []),
  { path: '/privacidade', element: <Pages.LegalPage type="privacy" /> },
  { path: '/termos-de-uso', element: <Pages.LegalPage type="terms" /> },
  { path: '/reset-password', element: <Pages.ResetPasswordPage /> },
  {
    element: <PublicOnly />,
    children: [
      { path: '/welcome', lazy: { Component: async () => (await import('../pages/onboarding/ConversationPage')).WelcomePage } },
      { path: '/onboarding', lazy: { Component: async () => (await import('../pages/onboarding/ConversationPage')).default } },
      { path: '/onboarding/:legacyStep', element: <Navigate to="/onboarding" replace /> },
      { path: '/login', element: <Pages.LoginPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    HydrateFallback: Splash,
    children: [
      { path: '/onboarding/finish', lazy: { Component: async () => (await import('../pages/onboarding/FinishConversationPage')).default } },
      {
        element: <RequireOnboarded />,
        children: [
          // Telas cheias, sem barra inferior
          { path: '/tasks/new', element: <Pages.TaskFormPage /> },
          { path: '/tasks/:id/edit', element: <Pages.TaskFormPage /> },

          { path: '/calendar/google/edit', element: <Pages.CalendarEventPage google /> },
          { path: '/calendar/new', element: <Pages.CalendarEventPage /> },
          { path: '/calendar/:id/edit', element: <Pages.CalendarEventPage /> },

          // Amigos
          { path: '/profile/followers', element: <Pages.ProfileConnectionsPage direction="followers" /> },
          { path: '/profile/following', element: <Pages.ProfileConnectionsPage direction="following" /> },
          { path: '/profiles/:id/followers', element: <Pages.ProfileConnectionsPage direction="followers" /> },
          { path: '/profiles/:id/following', element: <Pages.ProfileConnectionsPage direction="following" /> },
          { path: '/profile/media', element: <Pages.ProfileMediaPage /> },
          { path: '/profiles/:id/media', element: <Pages.ProfileMediaPage /> },
          { path: '/feed/posts/:id/comments', element: <Pages.PostCommentsPage /> },
          { path: '/feed/posts/:id', element: <Pages.FeedPostPage /> },
          { path: '/feed/challenges/:id/ranking', element: <Pages.GroupRankingPage kind="challenge" /> },
          { path: '/feed/communities/:id/ranking', element: <Pages.GroupRankingPage kind="community" /> },
          { path: '/feed/challenges/:id', element: <Pages.ChallengePage /> },
          { path: '/feed/communities/new', element: <Pages.CommunityFormPage /> },
          { path: '/feed/communities/:id/edit', element: <Pages.CommunityFormPage /> },
          { path: '/feed/communities/:id', element: <Pages.CommunityPage /> },
          { path: '/friends/add', element: <Pages.AddFriendsPage /> },

          // Treino ativo
          { path: '/workouts/active/:id', element: <Pages.ActiveWorkoutPage /> },
          { path: '/workouts/summary/:id', element: <Pages.WorkoutSummaryPage /> },
          { path: '/workouts/view/:id', element: <Pages.WorkoutDetailPage /> },
          { path: '/workouts/exercises/:id', element: <Pages.ExerciseDetailPage /> },
          { path: '/workouts/library', element: <Pages.TrainingLibraryPage /> },
          { path: '/workouts/library/:planId', element: <Pages.TrainingLibraryPage /> },
          { path: '/workouts/routines/new', element: <Pages.RoutineFormPage /> },
          { path: '/workouts/routines/:id', element: <Pages.RoutinePreviewPage /> },
          { path: '/workouts/routines/:id/edit', element: <Pages.RoutineFormPage /> },

          {
            element: <AppShell />,
            children: [
              { path: '/', lazy: { Component: async () => (await primaryPages['/']()).default } },
              { path: '/routine', lazy: { Component: async () => (await primaryPages['/routine']()).default } },
              // Links antigos continuam funcionando
              { path: '/tasks', element: <Navigate to="/routine?tab=tasks" replace /> },
              { path: '/habits', element: <Navigate to="/routine?tab=habits" replace /> },
              { path: '/workouts', lazy: { Component: async () => (await primaryPages['/workouts']()).default } },
              { path: '/workouts/stats', lazy: { Component: async () => (await import('../pages/workouts/StatsPage')).default } },
              { path: '/finance', lazy: { Component: async () => (await primaryPages['/finance']()).default } },
              { path: '/calendar', lazy: { Component: async () => (await primaryPages['/calendar']()).default } },
              { path: '/assistant', element: <Navigate to="/?tally=open" replace /> },
              { path: '/diet', lazy: { Component: async () => (await import('../pages/onboarding/DietPage')).default } },
              { path: '/profile', lazy: { Component: async () => (await import('../pages/profile/ProfilePage')).default } },
              { path: '/profiles/:id', element: <Pages.SharedProfilePage /> },
            ],
          },
        ],
      },
    ],
  },
])
