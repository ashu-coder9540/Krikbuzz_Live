import { LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

function Profile() {
  const { user, logout } = useAuth()

  function handleLogout() {
    logout()
  }

  if (!user) {
    return null
  }

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-14">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-navy-900 p-7 shadow-2xl shadow-black/20 sm:p-9">
        <p className="text-sm font-semibold text-accent-400">Your account</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Profile</h1>
        <div className="mt-8 space-y-5">
          <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-navy-950/60 p-4">
            <UserRound aria-hidden="true" className="mt-0.5 text-accent-400" size={20} />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Name</p>
              <p className="mt-1 text-slate-100">{user.name}</p>
            </div>
          </div>
          <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-navy-950/60 p-4">
            <Mail aria-hidden="true" className="mt-0.5 text-accent-400" size={20} />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Email</p>
              <p className="mt-1 break-all text-slate-100">{user.email}</p>
            </div>
          </div>
          <div className="flex items-start gap-4 rounded-xl border border-white/10 bg-navy-950/60 p-4">
            <ShieldCheck aria-hidden="true" className="mt-0.5 text-accent-400" size={20} />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Role</p>
              <p className="mt-1 capitalize text-slate-100">{user.role}</p>
            </div>
          </div>
        </div>
        <button
          className="mt-8 inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-3 font-semibold text-slate-100 transition hover:border-red-300/30 hover:bg-red-400/10 hover:text-red-200"
          onClick={handleLogout}
          type="button"
        >
          <LogOut aria-hidden="true" size={18} />
          Sign out
        </button>
      </section>
    </main>
  )
}

export default Profile
