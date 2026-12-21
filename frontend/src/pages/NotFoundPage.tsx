import { Link } from 'react-router-dom'

function NotFoundPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="max-w-lg text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent-400">
          404 - Page not found
        </p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-white">
          That page is out of play.
        </h1>
        <p className="mt-4 leading-7 text-slate-300">
          The page you are looking for does not exist or may have moved.
        </p>
        <Link
          to="/"
          className="mt-8 inline-flex rounded-lg bg-accent-500 px-5 py-3 font-semibold text-navy-950 transition hover:bg-accent-400"
        >
          Back to home
        </Link>
      </div>
    </main>
  )
}

export default NotFoundPage
