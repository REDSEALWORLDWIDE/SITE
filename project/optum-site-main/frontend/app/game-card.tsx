'use client'

import Link from 'next/link'
import { Game, plays } from './api'

export function GameCard({ game }: { game: Game }) {
  return (
    <Link href={`/games/${game.PlaceID}`} className="game-card">
      <div className="game-card-image" aria-hidden="true" />
      <div className="game-card-body">
        <div className="game-card-name" title={game.Name}>{game.Name}</div>
        <div className="game-card-meta">
          {game.PlayerCount > 0 ? `${game.PlayerCount} playing` : `${plays(game.PlayerCount)} Online`}
        </div>
        <div className="game-card-meta">by {game.CreatorName}</div>
      </div>
    </Link>
  )
}

export function GameRow({ games, empty }: { games: Game[] | null; empty: string }) {
  if (games === null) return <div className="game-empty">Loading…</div>
  if (games.length === 0) return <div className="game-empty">{empty}</div>
  return (
    <div className="game-row">
      {games.map((g) => <GameCard key={g.PlaceID} game={g} />)}
    </div>
  )
}
