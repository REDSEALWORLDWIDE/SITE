'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import './error.css'

export default function NotFound() {
  useEffect(() => {
    document.title = 'ROBLOX — Page Not Found'
  }, [])

  const handleBack = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    window.history.back()
  }

  return (
    <div className="request-error-page-content">
      <div className="default-error-page">
        <div className="message-container">
          <h3 className="error-title">Page cannot be found or no longer exists</h3>
          <h4 className="error-message">
            404 <span>|</span> Page Not found
          </h4>
        </div>

        <img src="/error.png" className="error-image" alt=""
          onError={(e) => { e.currentTarget.style.display = 'none' }}
        />

        <div className="action-buttons">
          <a
            className="btn-primary-md btn-fixed-width"
            title="Go to Previous Page"
            onClick={handleBack}
            href="#"
          >
            Back
          </a>
          <Link
            className="btn-control-md btn-fixed-width"
            title="Return Home"
            href="/"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  )
}