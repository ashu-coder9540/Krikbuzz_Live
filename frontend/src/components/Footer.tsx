import { Activity } from 'lucide-react'
import { Link } from 'react-router-dom'

function Footer() {
  return (
    <footer className="mt-auto border-t border-white/10">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-7 text-sm text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold text-slate-200">
          <Activity aria-hidden="true" className="text-accent-400" size={17} />
          Krikbuzz Live
        </Link>
        <p>Simulated cricket matches · No real-world scores</p>
      </div>
    </footer>
  )
}

export default Footer
