import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, clearOfflineCache } from './supabase'
import { releaseDeviceOnLogout } from './notifications.js'
import { clearAllDrafts } from './useDraft.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = loading
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session?.user) {
      setProfile(null)
      return
    }
    let cancelled = false
    supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        if (cancelled) return
        // Fallback for the brief window right after signup where the
        // profiles row may not have replicated yet, or its full_name
        // wasn't set — use the name given at signup instead of blank.
        const fallbackName = session.user.user_metadata?.full_name
        setProfile(data ? { ...data, full_name: data.full_name || fallbackName } : { full_name: fallbackName })
      })
    return () => {
      cancelled = true
    }
  }, [session?.user?.id])

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    loading: session === undefined,
    signOut: async () => {
      await releaseDeviceOnLogout() // best effort, never blocks logout for long
      clearAllDrafts()
      clearOfflineCache() // saved read-only screens belong to this person only
      return supabase.auth.signOut()
    }
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
