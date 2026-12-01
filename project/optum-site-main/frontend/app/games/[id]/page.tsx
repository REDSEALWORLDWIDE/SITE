'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { api, plays, useMe } from '../../api'

type Details = {
  AssetId: number
  Name: string
  Description: string
  Created: string
  Updated: string
  FavoritedCount: number
  IsFavoritedByUser: boolean
  VisitedCount: number
  MaxPlayers: number
  Builder: string
  BuilderId: number
  OnlineCount: number
  TotalUpVotes: number
  TotalDownVotes: number
  UserVote: boolean | null
}

type Server = { Guid: string; Capacity: number; CurrentPlayers: { Id: number }[] }

function GameDetails() {
  const { id } = useParams<{ id: string }>()
  const { me } = useMe()
  const [game, setGame] = useState<Details | null>(null)
  const [missing, setMissing] = useState<boolean>(false)
  const [servers, setServers] = useState<Server[]>([])
  const [busy, setBusy] = useState<boolean>(false)

  const load = useCallback(async () => {
    const { ok, data } = await api<Details>(`/places/api-get-details?assetId=${encodeURIComponent(id)}`)
    if (!ok) {
      setMissing(true)
      return
    }
    setGame(data)
    const instances = await api<{ Collection: Server[] }>(`/Games/GetGameInstancesJson?placeId=${data.AssetId}&startIndex=0`)
    if (instances.ok) setServers(instances.data.Collection)
  }, [id])

  useEffect(() => { load() }, [load, me])

  const vote = async (up: boolean) => {
    if (!game || busy) return
    setBusy(true)
    const value = game.UserVote === up ? 'null' : String(up)
    await api(`/voting/vote?assetId=${game.AssetId}&vote=${value}`, {})
    await load()
    setBusy(false)
  }

  const favorite = async () => {
    if (!game || busy) return
    setBusy(true)
    await api(`/favorite/toggle?assetID=${game.AssetId}`, {})
    await load()
    setBusy(false)
  }

  if (missing) {
    return (
      <div className="page"><div className="page-inner">
        <h1>Game not found</h1>
        <Link href="/games">Back to Games</Link>
      </div></div>
    )
  }
  if (!game) return <div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>

  return (
    <div className="page">
      <div className="page-inner">
        <div className="game-header">
          <div className="game-thumb" aria-hidden="true" />
          <div className="panel game-side">
            <h1>{game.Name}</h1>
            <p className="page-muted">By <Link href={`/users/${game.BuilderId}`}>{game.Builder}</Link></p>
            <p style={{ margin: '12px 0' }}>
              Play it on your Xbox 360 in Optium: it is under Games there.
            </p>
            <Link href="/download" className="btn btn-primary btn-wide">Get Optium</Link>
            <div className="vote-row">
              <button
                type="button"
                className={`btn btn-secondary${game.UserVote === true ? ' on' : ''}`}
                onClick={() => vote(true)}
                disabled={!me || busy}
                aria-pressed={game.UserVote === true}
              >
                tuff {game.TotalUpVotes}
              </button>
              <button
                type="button"
                className={`btn btn-secondary${game.UserVote === false ? ' on' : ''}`}
                onClick={() => vote(false)}
                disabled={!me || busy}
                aria-pressed={game.UserVote === false}
              >
                slop {game.TotalDownVotes}
              </button>
              <button
                type="button"
                className={`btn btn-secondary${game.IsFavoritedByUser ? ' on' : ''}`}
                onClick={favorite}
                disabled={!me || busy}
                aria-pressed={game.IsFavoritedByUser}
              >
                ★ {game.FavoritedCount}
              </button>
            </div>
            {!me && <p className="page-muted" style={{ marginTop: 8 }}>Log in to vote and favorite.</p>}
          </div>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="game-stats">
            <div><div className="game-stat-value">{game.OnlineCount}</div><div className="game-stat-label">Playing</div></div>
            <div><div className="game-stat-value">{plays(game.VisitedCount)}</div><div className="game-stat-label">Visits</div></div>
            <div><div className="game-stat-value">{game.MaxPlayers}</div><div className="game-stat-label">Server size</div></div>
            <div><div className="game-stat-value">{game.Updated}</div><div className="game-stat-label">Updated</div></div>
          </div>
        </div>

        <h2>Description</h2>
        <div className="panel">
          <p style={{ whiteSpace: 'pre-wrap' }}>{game.Description || 'No description.'}</p>
        </div>

        <h2>Servers</h2>
        <div className="panel">
          {servers.length === 0 ? (
            <div className="game-empty">No servers running. One starts when someone joins.</div>
          ) : (
            servers.map((s) => (
              <p key={s.Guid}>{s.CurrentPlayers.length} of {s.Capacity} players</p>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default function GamePage() {
  return (
    <Suspense fallback={<div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>}>
      <GameDetails />
    </Suspense>
  )
}
