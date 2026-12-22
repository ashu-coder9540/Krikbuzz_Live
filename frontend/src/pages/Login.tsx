import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useAuth } from '../hooks/useAuth'
import type { ApiErrorResponse } from '../types/auth.types'

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const response = error.response?.data
    const details = response?.errors
      ?.map((item) => item.message)
      .filter(Boolean)
      .join(' ')

    return details || response?.message || 'Unable to sign in. Please try again.'
  }

  return 'Unable to sign in. Please try again.'
}

function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const destination = location.state?.from?.pathname ?? '/'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    if (!email.trim() || !password) {
      setErrorMessage('Enter your email and password.')
      return
    }

    setIsSubmitting(true)
    try {
      await login({ email: email.trim(), password })
      navigate(destination, { replace: true })
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-14">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-navy-900 p-7 shadow-2xl shadow-black/20 sm:p-9">
        <p className="text-sm font-semibold text-accent-400">Welcome back</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Sign in</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Sign in to continue to your Krikbuzz Live account.
        </p>

        <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-200">
              Email address
            </label>
            <div className="relative">
              <Mail aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                autoComplete="email"
                className="w-full rounded-lg border border-white/10 bg-navy-950 py-3 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-accent-400"
                id="login-email"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-2 block text-sm font-medium text-slate-200">
              Password
            </label>
            <div className="relative">
              <LockKeyhole aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                autoComplete="current-password"
                className="w-full rounded-lg border border-white/10 bg-navy-950 py-3 pl-10 pr-12 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-accent-400"
                id="login-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
              />
              <button
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </div>
          </div>

          {errorMessage && (
            <p aria-live="polite" className="rounded-lg border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
              {errorMessage}
            </p>
          )}

          <button
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent-500 px-4 py-3 font-semibold text-navy-950 transition hover:bg-accent-400 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting && <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />}
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          New to Krikbuzz Live?{' '}
          <Link className="font-semibold text-accent-400 hover:text-accent-300" to="/register">
            Create an account
          </Link>
        </p>
      </section>
    </main>
  )
}

export default Login
