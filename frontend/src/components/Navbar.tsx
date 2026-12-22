import { Activity, ArrowUpRight, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

function Navbar() {
  const { isAuthenticated, logout, user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  function handleLogout() {
    setMenuOpen(false)
    logout()
  }

  const linkClass =
    'text-sm font-medium text-slate-300 transition hover:text-white'

  return (
    <header className="border-b border-white/10 bg-navy-950/90">
      <nav
        aria-label="Main navigation"
        className="relative mx-auto flex max-w-7xl items-center justify-between px-6 py-4"
      >
        <Link to="/" className="inline-flex items-center gap-3 no-underline">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent-500/10 text-accent-400">
            <Activity aria-hidden="true" size={22} />
          </span>
          <span>
            <span className="block text-base font-bold tracking-tight text-white">
              Krikbuzz <span className="text-accent-400">Live</span>
            </span>
            <span className="block text-xs text-slate-400">Cricket match centre</span>
          </span>
        </Link>

        <div className="hidden items-center gap-6 md:flex">
          <Link to="/#match-centre" className={linkClass}>
            Match centre
          </Link>
          {isAuthenticated ? (
            <>
              {user?.role === 'admin' && (
                <Link to="/admin" className={linkClass}>
                  Admin
                </Link>
              )}
              <Link to="/profile" className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 hover:text-accent-400">
                <UserRound aria-hidden="true" size={17} />
                {user?.name}
              </Link>
              <button
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-red-300/30 hover:text-red-200"
                onClick={handleLogout}
                type="button"
              >
                <LogOut aria-hidden="true" size={16} />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={linkClass}>
                Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-lg bg-accent-500 px-4 py-2.5 text-sm font-semibold text-navy-950 transition hover:bg-accent-400"
              >
                Register <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </>
          )}
        </div>

        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex size-10 items-center justify-center rounded-lg border border-white/10 text-slate-200 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400 md:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          {menuOpen ? <X aria-hidden="true" size={20} /> : <Menu aria-hidden="true" size={20} />}
        </button>

        {menuOpen && (
          <div className="absolute inset-x-0 top-full z-20 flex flex-col gap-4 border-b border-white/10 bg-navy-950 px-6 py-5 shadow-xl md:hidden">
            <Link className={linkClass} onClick={() => setMenuOpen(false)} to="/#match-centre">
              Match centre
            </Link>
            {isAuthenticated ? (
              <>
                {user?.role === 'admin' && (
                  <Link className={linkClass} onClick={() => setMenuOpen(false)} to="/admin">
                    Admin
                  </Link>
                )}
                <Link className={linkClass} onClick={() => setMenuOpen(false)} to="/profile">
                  Profile · {user?.name}
                </Link>
                <button className={`${linkClass} text-left`} onClick={handleLogout} type="button">
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link className={linkClass} onClick={() => setMenuOpen(false)} to="/login">
                  Login
                </Link>
                <Link className={linkClass} onClick={() => setMenuOpen(false)} to="/register">
                  Register
                </Link>
              </>
            )}
          </div>
        )}
      </nav>
    </header>
  )
}

export default Navbar
