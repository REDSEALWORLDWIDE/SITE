'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { api, Game, plays, useMe } from '../../api'
import { GameRow } from '../../game-card'
import { joined, lastSeen, PlayerTile } from '../../player'

type Friendship = 'self' | 'friends' | 'sent' | 'received' | 'none'

type Profile = {
  id: number
  username: string
  blurb: string
  createdAt: string
  lastOnline: string
  online: boolean
  playing: { placeId: number; name: string } | null
  isAdmin: boolean
  friendCount: number
  placeVisits: number
  friendship: Friendship | null
  avatar: string
}

type FriendEntry = { id: number; username: string; online: boolean }

function FriendButton({ profile, onChange }: { profile: Profile; onChange: (f: Friendship) => void }) {
  const [busy, setBusy] = useState<boolean>(false)
  const [error, setError] = useState<string>('')

  const act = async (method: 'POST' | 'DELETE') => {
    setBusy(true)
    setError('')
    const { ok, data } = await api<{ friendship: Friendship; error?: string }>(`/api/users/${profile.id}/friend`, method === 'POST' ? {} : undefined, method)
    setBusy(false)
    if (!ok) return setError(data.error ?? 'That did not work.')
    onChange(data.friendship)
  }

  switch (profile.friendship) {
    case 'self':
      return (
        <>
          <Link href="/settings" className="btn btn-secondary">Edit profile</Link>
          <Link href="/avatar" className="btn btn-secondary">Edit avatar</Link>
        </>
      )
    case 'friends':
      return <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act('DELETE')}>Unfriend</button>
    case 'sent':
      return <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act('DELETE')}>Cancel request</button>
    case 'received':
      return (
        <div className="profile-actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('POST')}>Accept friend request</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => act('DELETE')}>Decline</button>
        </div>
      )
    case 'none':
      return (
        <>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('POST')}>Add friend</button>
          {error && <p className="form-error">{error}</p>}
        </>
      )
    default:
      return <p className="page-muted">Log in to add {profile.username} as a friend.</p>
  }
}

function ProfilePage() {
  const { id } = useParams<{ id: string }>()
  const { me } = useMe()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [missing, setMissing] = useState<boolean>(false)
  const [friends, setFriends] = useState<FriendEntry[] | null>(null)
  const [requests, setRequests] = useState<FriendEntry[]>([])
  const [games, setGames] = useState<Game[] | null>(null)

  const load = useCallback(async () => {
    const { ok, data } = await api<Profile>(`/api/users/${encodeURIComponent(id)}`)
    if (!ok) return setMissing(true)
    setProfile(data)
    api<FriendEntry[]>(`/api/users/${data.id}/friends`).then((r) => setFriends(r.ok ? r.data : []))
    api<Game[]>(`/api/users/${data.id}/games`).then((r) => setGames(r.ok ? r.data : []))
    if (data.friendship === 'self') api<FriendEntry[]>('/api/friends/requests').then((r) => setRequests(r.ok ? r.data : []))
  }, [id])

  useEffect(() => { load() }, [load, me])

  if (missing) {
    return (
      <div className="page"><div className="page-inner">
        <h1>Player not found</h1>
        <Link href="/home">Back home</Link>
      </div></div>
    )
  }
  if (!profile) return <div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>

  const status = profile.playing
    ? <>Playing <Link href={`/games/${profile.playing.placeId}`}>{profile.playing.name}</Link></>
    : profile.online ? 'Online' : `Last online ${lastSeen(profile.lastOnline)}`

  return (
    <div className="page">
      <div className="page-inner">
        <div className="profile-header panel">
          <img src={profile.avatar} alt={`${profile.username}'s avatar`} className="profile-avatar" width={420} height={420} />
          <div className="profile-side">
            <h1>
              {profile.username}
              {profile.isAdmin && <span className="profile-badge">Admin</span>}
            </h1>
            <p className={`profile-status${profile.online ? ' profile-status-online' : ''}`}>{status}</p>
            <div className="game-stats profile-stats">
              <div><div className="game-stat-value">{profile.friendCount}</div><div className="game-stat-label">Friends</div></div>
              <div><div className="game-stat-value">{plays(profile.placeVisits)}</div><div className="game-stat-label">Place visits</div></div>
              <div><div className="game-stat-value">{joined(profile.createdAt)}</div><div className="game-stat-label">Joined</div></div>
            </div>
            <div className="profile-actions">
              <FriendButton profile={profile} onChange={() => load()} />
            </div>
          </div>
        </div>

        <h2>About</h2>
        <div className="panel">
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
            {profile.blurb || (profile.friendship === 'self' ? 'Nothing here yet. Write something in Settings.' : 'Nothing here yet.')}
          </p>
        </div>

        {requests.length > 0 && (
          <>
            <h2>Friend requests ({requests.length})</h2>
            <div className="panel">
              <div className="friend-row">
                {requests.map((r) => <PlayerTile key={r.id} id={r.id} username={r.username} />)}
              </div>
            </div>
          </>
        )}

        <h2>Friends ({friends?.length ?? 0})</h2>
        <div className="panel">
          {friends === null ? (
            <div className="game-empty">Loading…</div>
          ) : friends.length === 0 ? (
            <div className="game-empty">No friends yet.</div>
          ) : (
            <div className="friend-row">
              {friends.map((f) => <PlayerTile key={f.id} id={f.id} username={f.username} online={f.online} />)}
            </div>
          )}
        </div>

        <h2>Games</h2>
        <GameRow games={games} empty={`${profile.username} has not made any games yet.`} />
      </div>
    </div>
  )
}

export default function UserPage() {
  return (
    <Suspense fallback={<div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>}>
      <ProfilePage />
    </Suspense>
  )
}
