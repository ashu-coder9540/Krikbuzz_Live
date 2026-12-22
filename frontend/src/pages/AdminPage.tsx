import { ShieldCheck } from 'lucide-react'

function AdminPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-14">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-navy-900 p-8 text-center shadow-2xl shadow-black/20">
        <ShieldCheck aria-hidden="true" className="mx-auto text-accent-400" size={36} />
        <h1 className="mt-4 text-2xl font-bold text-white">Admin access verified</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          The protected admin area is ready for future administration tools.
        </p>
      </section>
    </main>
  )
}

export default AdminPage
