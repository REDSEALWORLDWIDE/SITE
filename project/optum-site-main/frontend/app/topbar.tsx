'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { logIn, logOut, useMe } from './api'
import { Headshot } from './player'
import './topbar.css'

const NAV_ITEMS = [
  { href: '/home', label: 'Home' },
  { href: '/games', label: 'Games' },
  { href: '/catalog', label: 'Catalog' },
  { href: '/develop', label: 'Develop' },
  { href: '/download', label: 'Download' },
]

function Topbar() {
  const [showLogin, setShowLogin] = useState<boolean>(false)
  const [mobileOpen, setMobileOpen] = useState<boolean>(false)
  const [username, setUsername] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [search, setSearch] = useState<string>('')
  const { me, loading } = useMe()
  const pathname = usePathname()
  const router = useRouter()

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const { ok, data } = await logIn(username, password)
    if (!ok) {
      setError((data as any).error ?? 'Could not log in.')
      return
    }
    setPassword('')
    setShowLogin(false)
  }

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    router.push(search.trim() ? `/games?keyword=${encodeURIComponent(search.trim())}` : '/games')
  }

  return (
    <header className="rbx-header-2016">
      <div className="header-inner">
        <button
          type="button"
          className="header-menu-toggle"
          aria-label="Menu"
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span className="icon-nav-menu"></span>
        </button>

        <Link href={me ? '/home' : '/'} className="header-logo" aria-label="Optum home">
          <img src="/Logo.svg" alt="Optum" />
        </Link>

        <nav className={`header-nav${mobileOpen ? ' open' : ''}`}>
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`header-nav-link${pathname?.startsWith(item.href) ? ' active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="header-right">
          <form className="header-search" onSubmit={submitSearch}>
            <input
              type="search"
              name="search"
              placeholder="Search"
              aria-label="Search games"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="header-search-btn" aria-label="Search">
              <span className="icon-nav-search-white"></span>
            </button>
          </form>

          {!loading && (
            <div className="header-account">
              {me ? (
                <>
                  <Link href={`/users/${me.id}`} className="header-signup header-me">
                    <Headshot id={me.id} size={24} alt="" />
                    {me.username}
                  </Link>
                  <span className="header-or">
                 <img src="/optonium_symbol.svg" alt={`${me.robux} Robux`} style={{ height: '15px', verticalAlign: 'middle', marginRight: '2px' }} /> {me.robux}
            
                </span>
                  <button type="button" className="header-login-btn" onClick={() => logOut().then(() => router.push('/'))}>
                    Log Out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/" className="header-signup">Sign Up</Link>
                  <span className="header-or">or</span>
                  <button type="button" className="header-login-btn" onClick={() => setShowLogin(!showLogin)}>
                    Log In
                  </button>
                  {showLogin && (
                    <form className="header-login-dropdown" onSubmit={submitLogin}>
                      <label htmlFor="header-username">Username</label>
                      <input
                        id="header-username"
                        autoComplete="username"
                        maxLength={20}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                      />
                      <label htmlFor="header-password">Password</label>
                      <input
                        id="header-password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      {error && <p className="header-login-error" role="alert">{error}</p>}
                      <button type="submit" className="header-login-submit">Log In</button>
                      <div className="header-login-links">
                        <Link href="/" onClick={() => setShowLogin(false)}>Sign up</Link>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default Topbar
