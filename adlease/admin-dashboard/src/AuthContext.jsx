import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { auth, isConfigured } from './firebase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    return onIdTokenChanged(auth, async (u) => {
      if (!u) {
        setUser(null)
        setIsAdmin(false)
        setLoading(false)
        return
      }
      // The admin claim must be present on a FRESH token — force refresh so a
      // role granted or revoked after sign-in takes effect on next reload.
      const token = await u.getIdTokenResult(true)
      setUser(u)
      setIsAdmin(token.claims.admin === true)
      setLoading(false)
    })
  }, [])

  const value = {
    user,
    isAdmin,
    loading,
    isConfigured,
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => firebaseSignOut(auth),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
