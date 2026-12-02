import { lazy } from 'react'

export const primaryPages = {
  '/': () => import('../pages/home/HomePage'),
  '/routine': () => import('../pages/routine/RoutinePage'),
  '/workouts': () => import('../pages/workouts/WorkoutsPage'),
  '/finance': () => import('../pages/finance/FinancePage'),
  '/calendar': () => import('../pages/calendar/CalendarPage'),
}

export type PrimaryPagePath = keyof typeof primaryPages

export const primaryPreviews = {
  '/': lazy(primaryPages['/']),
  '/routine': lazy(primaryPages['/routine']),
  '/workouts': lazy(primaryPages['/workouts']),
  '/finance': lazy(primaryPages['/finance']),
  '/calendar': lazy(primaryPages['/calendar']),
}
