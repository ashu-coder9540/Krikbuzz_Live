import { Activity, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

function Navbar() {
  return (
    <header className="border-b border-white/10 bg-navy-950/90">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5"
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

        <div className="flex items-center gap-6">
          <Link
            to="/#match-centre"
            className="hidden text-sm font-medium text-slate-300 transition hover:text-white sm:inline"
          >
            Match centre
          </Link>
          <Link
            to="/#match-centre"
            className="inline-flex items-center gap-2 rounded-lg bg-accent-500 px-4 py-2.5 text-sm font-semibold text-navy-950 transition hover:bg-accent-400"
          >
            Explore <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
        </div>
      </nav>
    </header>
  )
}

export default Navbar
