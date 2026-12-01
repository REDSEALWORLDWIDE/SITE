'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, useMe } from '../api'
import { joined } from '../player'

type Settings = {
  id: number
  username: string
  createdAt: string
  blurb: string
  maxBlurb: number
}

function Notice({ text, error }: { text: string; error?: boolean }) {
  if (!text) return null
  return <p className={error ? 'form-error' : 'form-ok'} role={error ? 'alert' : 'status'}>{text}</p>
}

export default function SettingsPage() {
  const { me, loading } = useMe()
  const router = useRouter()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string>('')

  const [blurb, setBlurb] = useState<string>('')
  const [blurbNote, setBlurbNote] = useState<{ text: string; error?: boolean }>({ text: '' })

  const [current, setCurrent] = useState<string>('')
  const [next, setNext] = useState<string>('')
  const [repeat, setRepeat] = useState<string>('')
  const [passwordNote, setPasswordNote] = useState<{ text: string; error?: boolean }>({ text: '' })

  const [busy, setBusy] = useState<boolean>(false)

  useEffect(() => {
    if (!loading && !me) router.replace('/')
  }, [loading, me, router])

  useEffect(() => {
    if (!me) return
    api<Settings>('/api/settings').then(({ ok, data }) => {
      if (!ok) return
      setSettings(data)
      setBlurb(data.blurb)
      setAvatarUrl(`/api/users/${data.id}/avatar?t=${Date.now()}`)
    })
  }, [me])

  if (!me || !settings) return <div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>

  const saveBlurb = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { ok, data } = await api<{ blurb: string; error?: string }>('/api/settings/blurb', { blurb }, 'PUT')
    setBusy(false)
    if (!ok) return setBlurbNote({ text: data.error ?? 'Could not save.', error: true })
    setBlurb(data.blurb)
    setSettings({ ...settings, blurb: data.blurb })
    setBlurbNote({ text: 'Saved.' })
  }

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== repeat) return setPasswordNote({ text: 'The new passwords do not match.', error: true })
    setBusy(true)
    const { ok, data } = await api<{ error?: string }>('/api/settings/password', { current, next })
    setBusy(false)
    if (!ok) return setPasswordNote({ text: data.error ?? 'Could not change it.', error: true })
    setCurrent(''); setNext(''); setRepeat('')
    setPasswordNote({ text: 'Password changed. Other devices were signed out.' })
  }

  return (
    <div className="page">
      <div className="page-inner">
        <h1>Settings</h1>
        <p className="page-muted">
          Signed in as <Link href={`/users/${settings.id}`}>{settings.username}</Link>, joined {joined(settings.createdAt)}.
        </p>

        <h2>Avatar</h2>
        <div className="panel settings-avatar">
          <div className="settings-avatar-preview">
            <img
              src={avatarUrl}
              alt="Your avatar"
              width={300}
              height={300}
              className="profile-avatar"
            />
          </div>
          <div className="settings-avatar-editor">
            <p className="page-muted">
              Your avatar is drawn from the six body colours you choose. Open the avatar editor to change them.
            </p>
            <div className="profile-actions">
              <Link href="/avatar" className="btn btn-primary">Edit avatar</Link>
              <Link href={`/users/${settings.id}`} className="btn btn-secondary">View profile</Link>
            </div>
          </div>
        </div>

        <h2>About</h2>
        <form className="panel" onSubmit={saveBlurb}>
          <label className="field">
            <span>Shown on your profile ({blurb.length}/{settings.maxBlurb})</span>
            <textarea rows={5} maxLength={settings.maxBlurb} value={blurb} onChange={(e) => { setBlurb(e.target.value); setBlurbNote({ text: '' }) }} />
          </label>
          <Notice {...blurbNote} />
          <button type="submit" className="btn btn-primary" disabled={busy || blurb === settings.blurb}>Save</button>
        </form>

        <h2>Password</h2>
        <form className="panel settings-password" onSubmit={savePassword}>
          <label className="field">
            <span>Current password</span>
            <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </label>
          <label className="field">
            <span>New password (at least 8 characters, not your username)</span>
            <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
          </label>
          <label className="field">
            <span>New password again</span>
            <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required minLength={8} />
          </label>
          <Notice {...passwordNote} />
          <button type="submit" className="btn btn-primary" disabled={busy}>Change password</button>
        </form>
      </div>
    </div>
  )
}
