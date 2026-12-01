'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { api, Game } from '../api'
import { GameRow } from '../game-card'

type Sort = { Id: number; Name: string }

function GamesList() {
  const keyword = useSearchParams().get('keyword') ?? ''
  const [sorts, setSorts] = useState<Sort[]>([])
  const [games, setGames] = useState<Record<number, Game[] | null>>({})
  const [results, setResults] = useState<Game[] | null>(null)

  useEffect(() => {
    if (keyword) {
      setResults(null)
      api<Game[]>(`/games/list-json?keyword=${encodeURIComponent(keyword)}&StartRows=0&MaxRows=60`)
        .then(({ ok, data }) => setResults(ok ? data : []))
      return
    }
    api<Sort[]>('/games/default-sorts').then(({ ok, data }) => {
      if (!ok) return
      setSorts(data)
      for (const sort of data) {
        api<Game[]>(`/games/list-json?sortFilter=${sort.Id}&StartRows=0&MaxRows=12`)
          .then((r) => setGames((g) => ({ ...g, [sort.Id]: r.ok ? r.data : [] })))
      }
    })
  }, [keyword])

  if (keyword) {
    return (
      <>
        <h1>Results for “{keyword}”</h1>
        <GameRow games={results} empty="No games found." />
      </>
    )
  }

  return (
    <>
      <h1>Games</h1>
      {sorts.map((sort) => (
        <section key={sort.Id}>
          <h2>{sort.Name}</h2>
          <GameRow games={games[sort.Id] ?? null} empty="No games here yet." />
        </section>
      ))}
    </>
  )
}

export default function Games() {
  return (
    <div className="page">
      <div className="page-inner">
        <Suspense fallback={<h1>Games</h1>}>
          <GamesList />
        </Suspense>
      </div>
    </div>
  )
}
