'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, Game, useMe } from '../api'
import { GameRow } from '../game-card'
import { Headshot, PlayerTile } from '../player'

type Friend = { UserId: number; Username: string; OnlineStatus: { LocationOrLastSeen: string } }

export default function Home() {
  const { me, loading } = useMe()
  const router = useRouter()
  const [recent, setRecent] = useState<Game[] | null>(null)
  const [favorites, setFavorites] = useState<Game[] | null>(null)
  const [friends, setFriends] = useState<Friend[] | null>(null)

  useEffect(() => {
    if (!loading && !me) router.replace('/')
  }, [loading, me, router])

  useEffect(() => {
    if (!me) return
    api<Game[]>('/games/moreresultsuncached-json?sortFilter=MyRecent&StartRows=0&MaxRows=12')
      .then(({ ok, data }) => setRecent(ok ? data : []))
    api<Game[]>('/games/moreresultsuncached-json?sortFilter=MyFavorite&StartRows=0&MaxRows=12')
      .then(({ ok, data }) => setFavorites(ok ? data : []))
    api<{ Friends: Friend[] }>(`/friends/json?userId=${me.id}&currentPage=0&pageSize=24&friendsType=1`)
      .then(({ ok, data }) => setFriends(ok ? data.Friends : []))
  }, [me])

  if (!me) return <div className="page" />

  return (
    <div className="page">
      <div className="page-inner">
         <div className="header-row"> 
          {/* The player's own head, drawn by the backend's renderer (/api/users/{id}/headshot). */}
          <Link href={`/users/${me.id}`} aria-label="Your profile" className="plr-icon">
            <Headshot id={me.id} size={100} alt={`${me.username}'s avatar`} />
          </Link>
          <h1>Welcome, {me.username}!</h1>
        </div>
        <h2>Friends ({friends?.length ?? 0})</h2>
        <div className="panel">
          {friends === null ? (
            <div className="game-empty">Loading…</div>
          ) : friends.length === 0 ? (
            <div className="game-empty">No friends yet. Friend people you meet in games.</div>
          ) : (
            <div className="friend-row">
              {friends.map((f) => (
                <PlayerTile key={f.UserId} id={f.UserId} username={f.Username} online={f.OnlineStatus.LocationOrLastSeen === 'Online'} />
              ))}
            </div>
          )}
        </div>

        <h2>Recently Played</h2>
        <GameRow games={recent} empty="Nothing yet. Pick something from Games." />

        <h2>Favorites</h2>
        <GameRow games={favorites} empty="No favorites yet." />
      </div>
    </div>
  )
}
