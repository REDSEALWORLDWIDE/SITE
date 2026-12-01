'use client'

import { useEffect, useState } from 'react'
import { api } from '../api'

type Download = { name: string; size: number; updated: string; url: string }

function size(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}

export default function DownloadPage() {
  const [files, setFiles] = useState<Download[] | null>(null)

  useEffect(() => {
    api<Download[]>('/api/downloads').then(({ ok, data }) => setFiles(ok ? data : []))
  }, [])

  return (
    <div className="page">
      <div className="page-inner">
        <h1>Download Optium</h1>
        <p className="page-muted">Optium is Optum for the Xbox 360.</p>

        <h2>Files</h2>
        <div className="panel">
          {files === null ? (
            <div className="game-empty">Loading…</div>
          ) : files.length === 0 ? (
            <div className="game-empty">No downloads yet. Check back soon.</div>
          ) : (
            <ul className="download-list">
              {files.map((f) => (
                <li key={f.name}>
                  <span>{f.name} <span className="page-muted">({size(f.size)})</span></span>
                  <a className="btn btn-primary" href={f.url} download>Download</a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <h2>Installing on the Xbox 360</h2>
        <div className="panel">
          <ol className="steps">
            <li>You need a console that runs unsigned code (RGH or JTAG) with Aurora, FreeStyle Dash or XeXMenu.</li>
            <li>Unzip the download and copy the Optium folder to the console&apos;s hard drive or a USB stick.</li>
            <li>Start <code>default.xex</code> from the dashboard.</li>
            <li>Sign in with your Optum username and password. No account yet? Sign up on this site first.</li>
          </ol>
          <p className="page-muted" style={{ marginTop: 8 }}>
            Heavy games run better at 480p: set <code>&lt;Resolution&gt;480p&lt;/Resolution&gt;</code> in
            <code> AppSettings.xml</code> next to <code>default.xex</code>.
          </p>
        </div>
      </div>
    </div>
  )
}
