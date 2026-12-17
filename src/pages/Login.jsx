import { useState } from 'react'
import { supabase } from '../lib/supabase.js'

export default function Login() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        })
        if (error) throw error
        if (data.user && !data.session) {
          setInfo('Account created. Check your email to confirm, then sign in.')
          setMode('signin')
        }
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-6">
      <div className="max-w-sm mx-auto w-full">
        <div className="text-center mb-10">
          <img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="True Homes" className="h-24 w-24 rounded-full mx-auto mb-4 shadow-card" />
          <h1 className="text-[1.75rem] font-medium tracking-tight">True Homes</h1>
          <p className="text-muted text-sm mt-1">Your dream home comes true.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
              autoComplete="name"
              required
              className="w-full rounded-full border border-line px-5 py-3.5"
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            required
            className="w-full rounded-full border border-line px-5 py-3.5"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            className="w-full rounded-full border border-line px-5 py-3.5"
          />

          {error && <p className="text-sm text-danger font-medium">{error}</p>}
          {info && <p className="text-sm text-success font-medium">{info}</p>}

          <button
            type="submit"
            disabled={loading}
            className="press w-full py-4 rounded-full bg-accent text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <button
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin')
            setError('')
            setInfo('')
          }}
          className="press w-full text-center mt-5 text-sm text-accent font-medium"
        >
          {mode === 'signin' ? "New agent? Create an account" : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  )
}
