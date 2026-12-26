import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { api } from '../../services/api'
import { useSocket } from '../../hooks/useSocket'
import { useAuth } from '../../hooks/useAuth'
import type { ChatMessage } from '../../types/socket.types'

const questions = ['Who is the top scorer?', 'What is the current run rate?', 'Who has taken the most wickets?',
  'What happened in the last over?', 'How many runs are needed to win?']
const field = 'min-h-12 min-w-0 flex-1 rounded-xl border border-white/20 bg-navy-950 px-3 text-base'
const action = 'min-h-12 rounded-xl bg-accent-400 px-5 font-bold text-navy-950 disabled:opacity-50'

function failure(error: unknown) {
  const code = isAxiosError(error) ? error.response?.status : undefined
  if (code === 422) return 'Message blocked. Keep the conversation respectful.'
  if (code === 429) return 'Too many requests. Please wait before trying again.'
  if (code === 503) return 'Moderation unavailable. Your message was not sent.'
  if (code === 401) return 'Sign in again to post.'
  return 'Could not confirm your request. Check your connection and try again.'
}

function useSubmission() {
  const active = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  async function send<T>(url: string, body: object, success: (data: T) => void) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<T>(url, body, { signal: controller.signal })
      if (!controller.signal.aborted) success(data)
    } catch (e) {
      if (!controller.signal.aborted) setError(failure(e))
    } finally {
      active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return { busy, error, send }
}

export function AskPanel({ id }: { id: string }) {
  const [question, edit] = useState('')
  const [reply, setReply] = useState<{ question: string; answer: string }>()
  const { busy, error, send } = useSubmission()
  function ask(value: string) {
    const question = value.trim()
    if (!question || busy) return
    edit(question)
    setReply(undefined)
    void send<{ answer: string }>('/matches/' + id + '/ask', { question },
      data => setReply({ question, answer: data.answer }))
  }
  return <section className="report space-y-5 p-4 sm:p-6">
    <h2 className="text-xl font-bold">Ask the Match</h2>
    <p className="text-sm text-slate-300">Answers use recorded match data at the time you ask.</p>
    <div className="flex flex-wrap gap-2">{questions.map(q =>
      <button key={q} className="report-choice min-h-11 text-left" disabled={busy} onClick={() => ask(q)}>{q}</button>)}</div>
    <form onSubmit={e => { e.preventDefault(); ask(question) }} className="flex gap-2">
      <input aria-label="Match question" placeholder="Ask about this match" maxLength={240} disabled={busy}
        value={question} onChange={e => edit(e.target.value)} className={field} />
      <button disabled={busy || !question.trim()} className={action}>Ask</button>
    </form>
    <div role="status" className="break-words">{busy ? 'Checking the scorecard...' : error ||
      (reply && <><p className="caption mb-2">{reply.question}</p><p>{reply.answer}</p></>)}</div>
  </section>
}

export function Highlights({ id, innings }: { id: string; innings: number }) {
  const [result, setResult] = useState<{ source: string; highlights: string[] }>()
  const [state, setState] = useState<'ready' | 'loading' | 'error'>('ready')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function load() {
    if (state === 'loading') return
    const controller = new AbortController()
    active.current = controller
    setState('loading')
    try {
      const { data } = await api.get('/matches/' + id + '/highlights', { params: { innings }, signal: controller.signal })
      if (!controller.signal.aborted) setResult(data)
    } catch {
      if (!controller.signal.aborted) setState('error')
    }
  }
  if (!result) return <button className="report-choice" disabled={state === 'loading'} onClick={load}>
    {state === 'loading' ? 'Loading highlights...' : state === 'error' ? 'Retry highlights' : 'Show innings highlights'}
  </button>
  return <section className="report p-4" role="status">
    <h3 className="font-bold text-accent-400">{result.source === 'AI' ? 'AI-selected highlights' : 'Innings highlights'}</h3>
    <ul className="mt-2 list-inside list-disc text-slate-200">{result.highlights.map(item => <li key={item}>{item}</li>)}</ul>
  </section>
}

interface History { messages: ChatMessage[]; next: string | null }

function merge(rows: ChatMessage[], incoming: ChatMessage[]) {
  return [...new Map([...rows, ...incoming].map(m => [m.id, m])).values()]
    .sort((a, b) => a.id.localeCompare(b.id)).slice(-150)
}

export function ChatPanel({ id }: { id: string }) {
  const { user } = useAuth()
  return <Thread key={user?.id ?? 'guest'} id={id} role={user?.role} />
}

function Thread({ id, role }: { id: string; role?: string }) {
  const { socket, status } = useSocket()
  const location = useLocation()
  const [rows, setRows] = useState<ChatMessage[]>([])
  const [before, setBefore] = useState('')
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [text, edit] = useState('')
  const { busy, error, send } = useSubmission()
  const list = useRef<HTMLOListElement>(null)
  const follow = useRef(true)
  const url = '/matches/' + id + '/chat'

  useEffect(() => {
    function receive(message: ChatMessage) {
      if (message.cycleId === id) setRows(old => merge(old, [message]))
    }
    function reconnect() { setBefore(''); retry(n => n + 1) }
    socket.on('match:chat:message', receive)
    socket.on('connect', reconnect)
    return () => {
      socket.off('match:chat:message', receive)
      socket.off('connect', reconnect)
    }
  }, [socket, id])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void api.get<History>(url, { params: before ? { before } : {}, signal }).then(({ data }) => {
      if (signal.aborted) return
      setRows(old => merge(old, data.messages.filter(m => m.cycleId === id)))
      setNext(data.next)
      setFailed(false)
    }).catch(() => { if (!signal.aborted) setFailed(true) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, url, before, attempt])

  useEffect(() => {
    if (list.current && follow.current) list.current.scrollTop = list.current.scrollHeight
  }, [rows])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim() || busy) return
    void send<{ message: ChatMessage }>(url, { text: text.trim() }, ({ message }) => {
      if (message.cycleId === id) {
        setRows(old => merge(old, [message]))
        edit('')
      }
    })
  }
  return <section className="report space-y-4 p-4 sm:p-6">
    <div className="flex flex-wrap justify-between gap-3"><h2 className="text-xl font-bold">Fan chat</h2>
      <span className="caption">{status === 'connected' ? 'Connected' : status + ' / history may be stale'}</span></div>
    {failed && <button className="report-choice" onClick={() => retry(n => n + 1)}>History unavailable. Retry</button>}
    {next && rows.length < 150 && <button className="report-choice" disabled={loading}
      onClick={() => { follow.current = false; setLoading(true); setBefore(next) }}>Older messages</button>}
    {loading ? <p role="status">Loading messages...</p> : !rows.length && !failed && <p>No messages yet. Start the discussion.</p>}
    <ol ref={list} aria-label="Approved messages" tabIndex={0} className="max-h-96 space-y-3 overflow-auto"
      onScroll={({ currentTarget: el }) => { follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32 }}>
      {rows.map(m => <li key={m.id} className="rounded-xl bg-navy-950/60 p-3 [overflow-wrap:anywhere]">
        <strong className="text-accent-400">{m.name}</strong>
        <time className="ml-3 text-xs text-slate-400" dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleTimeString()}</time>
        <p className="mt-1">{m.text}</p></li>)}
    </ol>
    {!role ? <Link className="inline-block py-3 font-bold text-accent-400" to="/login"
      state={{ from: location }}>Sign in to join the chat</Link> :
      role === 'user' ? <form onSubmit={submit}>
        <div className="flex gap-2"><input aria-label="Chat message" placeholder="Share a thought" value={text}
          maxLength={300} disabled={busy} onChange={e => edit(e.target.value)} className={field} />
          <button className={action} disabled={busy || !text.trim()}>Send</button></div>
        <div className="mt-2 flex justify-between gap-3 text-sm text-slate-300">
          <span role="status">{busy ? 'Checking message...' : error || 'Moderated chat'}</span>
          <span>{text.length}/300</span>
        </div></form> : <p>Posting is available to fan accounts.</p>}
  </section>
}
