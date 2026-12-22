import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function GuestRoute() {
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

  return isAuthenticated ? <Navigate to="/profile" replace /> : <Outlet />
}

export default GuestRoute
