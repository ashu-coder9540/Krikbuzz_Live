import { Activity, ArrowRight, Radio } from 'lucide-react'
import { Link } from 'react-router-dom'

function HomePage() {
  return (
    <main className="flex-1">
      <section className="mx-auto grid max-w-7xl gap-14 px-6 py-20 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-28">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent-400/20 bg-accent-500/10 px-3 py-1.5 text-sm font-medium text-accent-400">
            <Activity aria-hidden="true" size={16} />
            Your cricket match centre
          </div>
          <h1 className="max-w-2xl text-5xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
            Every moment of the game, <span className="text-accent-400">closer.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">
            Follow scores, ball-by-ball updates, and match insights in one focused
            place. Your real match data will appear here once connected.
          </p>
          <Link
            to="/#match-centre"
            className="mt-9 inline-flex items-center gap-2 rounded-lg bg-accent-500 px-5 py-3 font-semibold text-navy-950 transition hover:bg-accent-400"
          >
            Go to match centre <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>

        <section
          id="match-centre"
          aria-labelledby="match-centre-title"
          className="rounded-2xl border border-white/10 bg-navy-900 p-7 shadow-2xl shadow-black/20 sm:p-9"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-accent-500/10 text-accent-400">
              <Radio aria-hidden="true" size={22} />
            </span>
            <div>
              <p className="text-sm font-medium text-slate-400">Match centre</p>
              <h2 id="match-centre-title" className="text-lg font-semibold text-white">
                Ready when you are
              </h2>
            </div>
          </div>
          <div className="mt-8 rounded-xl border border-dashed border-white/15 bg-navy-950/60 px-5 py-8 text-center">
            <p className="font-medium text-slate-200">No match data to show yet</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Once the match service is connected, live and upcoming matches will
              show up here.
            </p>
          </div>
        </section>
      </section>
    </main>
  )
}

export default HomePage
