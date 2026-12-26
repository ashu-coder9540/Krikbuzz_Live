import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function GuestRoute() {
  const location = useLocation()
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-24">
        <p role="status" className="text-sm text-slate-300">
          Restoring your session…
        </p>
      </div>
    )
  }

  if (!isAuthenticated) return <Outlet />
  // The guard owns the redirect so auth state and an imperative navigation cannot race.
  const path = location.state?.from?.pathname
  const destination = typeof path === 'string' &&
    /^\/(?:matches\/(?:demo|[a-f\d]{24})|my-predictions|admin|profile)$/i.test(path) ? path : '/profile'
  const search = location.state?.from?.search === '?tab=chat' && destination.startsWith('/matches/') ? '?tab=chat' : ''
  return <Navigate to={destination + search} replace />
}

export default GuestRoute
