'use client'

import { useEffect, useState } from 'react'

export type Me = { id: number; username: string; robux: number; tickets: number; isAdmin: boolean }

export type Game = {
  PlaceID: number
  Name: string
  CreatorID: number
  CreatorName: string
  Plays: number
  PlayerCount: number
  TotalUpVotes: number
  TotalDownVotes: number
}

export async function api<T = any>(path: string, body?: object, method?: string): Promise<{ ok: boolean; status: number; data: T }> {
  try {
    const res = await fetch(path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    })
    if (res.status === 429) return { ok: false, status: 429, data: { error: 'Too many tries. Wait a minute and try again.' } as T }
    const text = await res.text()
    let data: any = {}
    try { data = text ? JSON.parse(text) : {} } catch { data = { error: text } }
    return { ok: res.ok, status: res.status, data }
  } catch {
    return { ok: false, status: 0, data: { error: 'Could not reach the server.' } as T }
  }
}

const AUTH_EVENT = 'optum-auth'
let current: Me | null | undefined

export function setMe(me: Me | null) {
  current = me
  window.dispatchEvent(new CustomEvent(AUTH_EVENT))
}

export function useMe(): { me: Me | null; loading: boolean } {
  const [me, setLocal] = useState<Me | null | undefined>(undefined)

  useEffect(() => {
    const update = () => setLocal(current)
    window.addEventListener(AUTH_EVENT, update)
    if (current !== undefined) {
      setLocal(current)
    } else {
      api<Me>('/api/auth/me').then(({ ok, data }) => setMe(ok ? data : null))
    }
    return () => window.removeEventListener(AUTH_EVENT, update)
  }, [])

  return { me: me ?? null, loading: me === undefined }
}

export async function logIn(username: string, password: string, signUp = false) {
  const res = await api<Me & { error?: string }>(signUp ? '/api/auth/signup' : '/api/auth/login', { username: username.trim(), password })
  if (res.ok) setMe(res.data)
  return res
}

export async function logOut() {
  await api('/api/auth/logout', {})
  setMe(null)
}

export function plays(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K` : String(n)
}
