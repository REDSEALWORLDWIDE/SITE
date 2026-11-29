'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { api, useMe } from '../api'

type Tab = 'creations' | 'group' | 'library' | 'devex'
type Category = 'places' | 'models' | 'decals' | 'audio' | 'animations' | 'meshes'

type MyGame = {
  PlaceID: number
  Name: string
  Description: string
  Visits: number
  Thumbnail: string
  CreatorID: number
  CreatorName: string
  PlayerCount: number
}

type MyGames = { Games: MyGame[]; TotalCount: number }

type LibraryGame = {
  PlaceID: number
  Name: string
  CreatorID: number
  CreatorName: string
  Plays: number
  PlayerCount: number
}

type RowGame = {
  PlaceID: number
  Name: string
  Description: string
  CreatorName: string
  Visits: number
  PlayerCount: number
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'creations', label: 'My Creations' },
  { key: 'group', label: 'Group Creations' },
  { key: 'library', label: 'Library' },
  { key: 'devex', label: 'Developer Exchange' },
]

const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'places', label: 'Places' },
  { key: 'models', label: 'Models' },
  { key: 'decals', label: 'Decals' },
  { key: 'audio', label: 'Audio' },
  { key: 'animations', label: 'Animations' },
  { key: 'meshes', label: 'Meshes' },
]

function mineRow(g: MyGame): RowGame {
  return {
    PlaceID: g.PlaceID,
    Name: g.Name,
    Description: g.Description ?? '',
    CreatorName: g.CreatorName,
    Visits: g.Visits,
    PlayerCount: g.PlayerCount,
  }
}

function libraryRow(g: LibraryGame): RowGame {
  return {
    PlaceID: g.PlaceID,
    Name: g.Name,
    Description: '',
    CreatorName: g.CreatorName,
    Visits: g.Plays,
    PlayerCount: g.PlayerCount,
  }
}

function number(n: number) {
  return n.toLocaleString('en-US')
}

function plural(n: number, word: string) {
  return `${number(n)} ${word}${n === 1 ? '' : 's'}`
}

function PlaceList({ games, empty }: { games: RowGame[] | null; empty: string }) {
  if (games === null) return <div className="develop-loading">Loading…</div>
  if (games.length === 0) return <p className="develop-empty">{empty}</p>

  return (
    <div className="develop-items">
      {games.map((game) => (
        <div key={game.PlaceID}>
          <table className="develop-item">
            <tbody>
              <tr>
                <td className="develop-item-image">
                  <Link href={`/games/${game.PlaceID}`} className="develop-image" aria-hidden="true" />
                </td>
                <td className="develop-item-name">
                  <Link className="develop-item-title" href={`/games/${game.PlaceID}`}>{game.Name}</Link>
                  <div className="develop-item-details">
                    <span><span className="develop-label">By:</span>{game.CreatorName || 'Unknown'}</span>
                    <span><span className="develop-label">Visits:</span>{number(game.Visits)}</span>
                  </div>
                </td>
                <td className="develop-item-stats">
                  <div className="develop-stat">Total Visitors:<span>{number(game.Visits)}</span></div>
                  <div className="develop-stat">Playing now:<span>{number(game.PlayerCount)}</span></div>
                </td>
                <td className="develop-item-action">
                  <Link className="develop-button" href={`/games/${game.PlaceID}`}>Play</Link>
                </td>
              </tr>
            </tbody>
          </table>
          <div className="develop-separator" />
        </div>
      ))}
    </div>
  )
}

function SignInPanel() {
  return (
    <div className="develop-signin">
      <div className="develop-signin-mark">O</div>
      <h2>Sign in to develop</h2>
      <p>You need an Optum account to create places and see your creations. Use the Log In button at the top of the page.</p>
    </div>
  )
}

export default function Develop() {
  const { me, loading } = useMe()

  const [tab, setTab] = useState<Tab>('creations')
  const [category, setCategory] = useState<Category>('places')

  const [myGames, setMyGames] = useState<RowGame[] | null>(null)
  const [libraryGames, setLibraryGames] = useState<RowGame[] | null>(null)

  const [query, setQuery] = useState<string>('')
  const [applied, setApplied] = useState<string>('')

  const [createOpen, setCreateOpen] = useState<boolean>(false)
  const [name, setName] = useState<string>('')
  const [description, setDescription] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [busy, setBusy] = useState<boolean>(false)
  const [created, setCreated] = useState<{ id: number; name: string } | null>(null)

  const loadMine = useCallback(async () => {
    if (!me) return
    const { ok, data } = await api<MyGames>(
      `/games/list-users-games-json?userid=${me.id}&startIndex=0&pageSize=50`)
    setMyGames(ok ? data.Games.map(mineRow) : [])
  }, [me])

  useEffect(() => {
    if (!me) return
    let cancelled = false
    api<MyGames>(`/games/list-users-games-json?userid=${me.id}&startIndex=0&pageSize=50`)
      .then(({ ok, data }) => {
        if (!cancelled) setMyGames(ok ? data.Games.map(mineRow) : [])
      })
    return () => { cancelled = true }
  }, [me])

  useEffect(() => {
    if (tab !== 'library' || category !== 'places') return
    let cancelled = false
    const params = new URLSearchParams({
      sortFilter: 'popular', StartRows: '0', MaxRows: '50', keyword: applied,
    })
    api<LibraryGame[]>(`/games/list-json?${params.toString()}`).then(({ ok, data }) => {
      if (!cancelled) setLibraryGames(ok ? data.map(libraryRow) : [])
    })
    return () => { cancelled = true }
  }, [tab, category, applied])

  const changeTab = (next: Tab) => {
    setTab(next)
    setQuery('')
    setApplied('')
    setCreated(null)
    setLibraryGames(null)
  }

  const changeCategory = (next: Category) => {
    setCategory(next)
    setQuery('')
    setApplied('')
    setLibraryGames(null)
  }

  const shownGames = useMemo(() => {
    if (tab === 'library') return libraryGames
    if (!myGames) return null
    const q = applied.trim().toLowerCase()
    if (!q) return myGames
    return myGames.filter((g) =>
      g.Name.toLowerCase().includes(q) || g.Description.toLowerCase().includes(q))
  }, [tab, libraryGames, myGames, applied])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const { ok, data } = await api<{ id: number; name: string; error?: string }>(
      '/api/games', { name, description })
    setBusy(false)
    if (!ok) {
      setError(data.error ?? 'The place could not be made.')
      return
    }
    setName('')
    setDescription('')
    setCreateOpen(false)
    setCreated({ id: data.id, name: data.name })
    loadMine()
  }

  if (loading) return <div className="page develop-page" />

  const signedOut = !me && tab !== 'library'
  const isPlaces = category === 'places'

  const emptyMine = isPlaces
    ? "You haven't created any places yet."
    : `You haven't created any ${category} yet. Uploading ${category} isn't available on this site yet.`
  const emptyLibrary = isPlaces
    ? 'No places were found.'
    : `The ${category} library isn't available on this site yet.`

  const aside = tab === 'library'
    ? plural(shownGames?.length ?? 0, 'place')
    : `${plural(shownGames?.length ?? 0, 'active slot')} used`

  return (
    <div className="page develop-page">
      <div className="page-inner">
        <div className="develop-tabs" role="tablist" aria-label="Develop">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? 'develop-tab develop-tab-active' : 'develop-tab'}
              onClick={() => changeTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="develop-panel" role="tabpanel">
          {signedOut ? (
            <SignInPanel />
          ) : tab === 'devex' ? (
            <div className="develop-devex">
              <div className="develop-section-header">
                <div className="develop-title">
                  <h2 className="develop-header-text">Developer Exchange</h2>
                  <span className="develop-aside">Cash out the Robux you earn</span>
                </div>
              </div>

              <div className="develop-columns">
                <div className="develop-devex-main">
                  <h2 className="develop-items-header">Turn Robux into real money.</h2>
                  <p>
                    The Developer Exchange lets eligible creators cash out Robux earned from
                    their games and items. Build an audience, meet the requirements, and
                    request a payout through the Developer Exchange program.
                  </p>
                  <h3>Eligibility</h3>
                  <ul>
                    <li>Be at least 13 years old.</li>
                    <li>Have a verified email address.</li>
                    <li>Have a Roblox Premium membership.</li>
                    <li>Meet the minimum Robux balance for the current period.</li>
                    <li>Follow the Developer Exchange terms.</li>
                  </ul>
                  <h3>How it works</h3>
                  <ol>
                    <li>Earn Robux from your creations.</li>
                    <li>Check that your account meets the requirements.</li>
                    <li>Submit a cash out request when the program is available.</li>
                    <li>Receive your payout through the approved payment method.</li>
                  </ol>
                  <p className="develop-devex-note">
                    Developer Exchange availability and rates are controlled by the site operator.
                    Check the help article for the current program details.
                  </p>
                </div>
                <div className="develop-devex-side">
                  <div className="develop-side-box">
                    <h3>Ready to cash out?</h3>
                    <p>Read the official Developer Exchange requirements before submitting a request.</p>
                    <a
                      className="develop-button develop-button-primary"
                      href="https://en.help.roblox.com/hc/en-us/articles/203314100"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Learn about DevEx
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="develop-build">
              <nav className="develop-sidebar" aria-label="Categories">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={category === c.key ? 'develop-category develop-category-selected' : 'develop-category'}
                    aria-current={category === c.key ? 'page' : undefined}
                    onClick={() => changeCategory(c.key)}
                  >
                    {c.label}
                  </button>
                ))}
              </nav>

              <div className="develop-content">
                {tab === 'group' ? (
                  <>
                    <div className="develop-section-header">
                      <div className="develop-title">
                        <h2 className="develop-header-text">Group Creations</h2>
                        <span className="develop-aside">Group items will appear here</span>
                      </div>
                    </div>
                    <p className="develop-empty">Group creations aren&apos;t available on this site yet.</p>
                  </>
                ) : isPlaces ? (
                  <>
                    {tab === 'creations' && (
                      <button
                        type="button"
                        className="develop-button develop-button-primary develop-create-new"
                        onClick={() => { setCreateOpen(true); setError('') }}
                      >
                        Create New Place
                      </button>
                    )}

                    {created && (
                      <div className="develop-notice">
                        <span>&ldquo;{created.name}&rdquo; was created.</span>
                        <Link href={`/games/${created.id}`}>Open place</Link>
                      </div>
                    )}

                    <div className="develop-section-header">
                      <div className="develop-title">
                        <h2 className="develop-header-text">Places</h2>
                        <span className="develop-aside">{aside}</span>
                      </div>
                    </div>

                    {createOpen && (
                      <div className="develop-create-panel">
                        <form onSubmit={create}>
                          {error && <div className="develop-status-error">{error}</div>}
                          <div className="develop-field">
                            <span>Place Name:</span>
                            <input
                              maxLength={50}
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              required
                            />
                          </div>
                          <div className="develop-field develop-field-top">
                            <span>Description:</span>
                            <textarea
                              rows={2}
                              maxLength={1000}
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                            />
                          </div>
                          <div className="develop-create-actions">
                            <button
                              type="submit"
                              className="develop-button develop-button-primary"
                              disabled={busy || !name.trim()}
                            >
                              Create Place
                            </button>
                            <button
                              type="button"
                              className="develop-cancel"
                              onClick={() => { setCreateOpen(false); setError('') }}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      </div>
                    )}

                    <form
                      className="develop-search-row"
                      onSubmit={(e) => { e.preventDefault(); setApplied(query.trim()) }}
                    >
                      <input
                        type="text"
                        className="develop-search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={tab === 'library' ? 'Search the library' : 'Search your places'}
                      />
                      <button type="submit" className="develop-button develop-button-primary">Search</button>
                      {applied && (
                        <button
                          type="button"
                          className="develop-search-clear"
                          onClick={() => { setQuery(''); setApplied('') }}
                        >
                          Clear
                        </button>
                      )}
                    </form>

                    <PlaceList
                      games={shownGames}
                      empty={tab === 'library' ? emptyLibrary : emptyMine}
                    />
                  </>
                ) : (
                  <>
                    <div className="develop-section-header">
                      <div className="develop-title">
                        <h2 className="develop-header-text">
                          {CATEGORIES.find((c) => c.key === category)?.label}
                        </h2>
                        <span className="develop-aside">
                          {tab === 'library'
                            ? plural(0, 'item')
                            : `${plural(0, 'active slot')} used`}
                        </span>
                      </div>
                    </div>
                    <p className="develop-empty">
                      {tab === 'library' ? emptyLibrary : emptyMine}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
