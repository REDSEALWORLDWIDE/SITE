'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, useMe } from '../api'
import { brickColor } from '../player'

type AvatarSettings = {
  id: number
  username: string
  bodyColors: number[]
  palette: number[]
}

type Tab = 'wardrobe' | 'outfits'

const PARTS = ['Head', 'Torso', 'Left arm', 'Right arm', 'Left leg', 'Right leg']

const PART_BOXES = [
  { left: 76, top: 11, width: 44, height: 44 },
  { left: 52, top: 63, width: 88, height: 88 },
  { left: 148, top: 63, width: 40, height: 88 },
  { left: 4, top: 63, width: 40, height: 88 },
  { left: 100, top: 157, width: 40, height: 88 },
  { left: 52, top: 157, width: 40, height: 88 },
]

function Notice({ text, error }: { text: string; error?: boolean }) {
  if (!text) return null
  return <p className={error ? 'form-error' : 'form-ok'} role={error ? 'alert' : 'status'}>{text}</p>
}

export default function AvatarPage() {
  const { me, loading } = useMe()
  const router = useRouter()
  const [settings, setSettings] = useState<AvatarSettings | null>(null)

  const [colors, setColors] = useState<number[]>([])
  const [part, setPart] = useState<number>(0)
  const [pickerOpen, setPickerOpen] = useState<boolean>(false)
  const [tab, setTab] = useState<Tab>('wardrobe')
  const [avatarUrl, setAvatarUrl] = useState<string>('')
  const [note, setNote] = useState<{ text: string; error?: boolean }>({ text: '' })
  const [rendering, setRendering] = useState<boolean>(false)
  const [busy, setBusy] = useState<boolean>(false)

  useEffect(() => {
    if (!loading && !me) router.replace('/')
  }, [loading, me, router])

  useEffect(() => {
    if (!me) return
    api<AvatarSettings>('/api/settings').then(({ ok, data }) => {
      if (!ok) return
      setSettings(data)
      setColors(data.bodyColors)
      setAvatarUrl(`/api/users/${data.id}/avatar?t=${Date.now()}`)
    })
  }, [me])

  useEffect(() => {
    if (!pickerOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPickerOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pickerOpen])

  if (!me || !settings) return <div className="page"><div className="page-inner"><p className="page-muted">Loading…</p></div></div>

  const changed = colors.some((c, i) => c !== settings.bodyColors[i])

  const choosePart = (index: number) => {
    setPart(index)
    setPickerOpen(true)
  }

  const pick = (color: number) => {
    setColors(colors.map((c, i) => (i === part ? color : c)))
    setPickerOpen(false)
    setNote({ text: '' })
  }

  const redraw = () => {
    setRendering(true)
    setNote({ text: 'Re-drawing your avatar…' })
    setAvatarUrl(`/api/users/${settings.id}/avatar?t=${Date.now()}`)
  }

  const save = async () => {
    setBusy(true)
    const { ok, data } = await api<{ bodyColors: number[]; avatar: string; error?: string }>('/api/settings/body-colors', { colors }, 'PUT')
    setBusy(false)
    if (!ok) return setNote({ text: data.error ?? 'Could not save.', error: true })
    setSettings({ ...settings, bodyColors: data.bodyColors })
    setRendering(true)
    setAvatarUrl(data.avatar)
    setNote({ text: 'Saved. Your avatar is being drawn…' })
  }

  return (
    <div className="page avatar-page">
      <div className="page-inner">
        <h1>Character Customizer</h1>
        <p className="avatar-account">
          Signed in as <Link href={`/users/${settings.id}`}>{settings.username}</Link>
          {' · '}
          <Link href="/settings">Settings</Link>
        </p>

        <div className="avatar-layout">
          <div className="avatar-left">
            <h2>Avatar</h2>
            <div className="avatar-thumbnail">
              <img
                src={avatarUrl}
                alt="Your avatar"
                width={352}
                height={352}
                onLoad={() => {
                  if (!rendering) return
                  setRendering(false)
                  setNote((prev) => prev.text === 'Re-drawing your avatar…' ? { text: 'Avatar updated.' } : { text: 'Saved.' })
                }}
              />
            </div>
            <div className="avatar-redraw">
              <span>Something wrong with your Avatar?</span><br />
              <button type="button" className="avatar-link" onClick={redraw}>Click here to re-draw it!</button>
            </div>

            <h2 className="avatar-colors-title">Avatar Colors</h2>
            <div className="avatar-mannequin">
              <p>Click a body part to change its color:</p>
              <div className="avatar-mannequin-frame">
                {PART_BOXES.map((box, i) => (
                  <button
                    key={PARTS[i]}
                    type="button"
                    className={`avatar-part${part === i ? ' avatar-part-on' : ''}`}
                    style={{
                      left: box.left,
                      top: box.top,
                      width: box.width,
                      height: box.height,
                      background: brickColor(colors[i]).rgb,
                    }}
                    title={PARTS[i]}
                    aria-label={`Change ${PARTS[i].toLowerCase()} colour`}
                    onClick={() => choosePart(i)}
                  />
                ))}
              </div>
            </div>

            <div className="avatar-actions">
              <button type="button" className="btn btn-primary" disabled={busy || !changed} onClick={save}>Save colors</button>
              <button type="button" className="btn btn-secondary" disabled={busy || !changed} onClick={() => { setColors(settings.bodyColors); setNote({ text: '' }) }}>Undo</button>
            </div>
            <Notice {...note} />
          </div>

          <div className="avatar-right">
            <div className="avatar-tabs" role="tablist" aria-label="Avatar sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'wardrobe'}
                className={`avatar-tab${tab === 'wardrobe' ? ' avatar-tab-on' : ''}`}
                onClick={() => setTab('wardrobe')}
              >
                Wardrobe
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'outfits'}
                className={`avatar-tab${tab === 'outfits' ? ' avatar-tab-on' : ''}`}
                onClick={() => setTab('outfits')}
              >
                Outfits
              </button>
            </div>

            {tab === 'wardrobe' ? (
              <div className="avatar-empty">
                <p className="avatar-empty-title">Your wardrobe is empty.</p>
                <p>You don&apos;t own any hats, clothing or gear yet. Items you get from the Catalog will show up here.</p>
                <Link href="/catalog" className="btn btn-secondary">Visit the Catalog</Link>
              </div>
            ) : (
              <div className="avatar-empty">
                <p className="avatar-empty-title">No outfits yet.</p>
                <p>Outfits let you save a look and switch back to it later. They&apos;re on the way.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {pickerOpen && (
        <div className="avatar-modal-overlay" role="presentation" onClick={() => setPickerOpen(false)}>
          <div
            className="avatar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-color-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="avatar-modal-header">
              <span id="avatar-color-title">Choose a Body Color</span>
              <button type="button" className="avatar-modal-close" aria-label="Close" onClick={() => setPickerOpen(false)}>×</button>
            </div>
            <div className="avatar-modal-body">
              <p className="avatar-modal-part">{PARTS[part]}</p>
              <div className="avatar-palette" role="radiogroup" aria-label={`${PARTS[part]} colour`}>
                {settings.palette.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={colors[part] === c}
                    title={brickColor(c).name}
                    aria-label={brickColor(c).name}
                    className={`avatar-color${colors[part] === c ? ' avatar-color-on' : ''}`}
                    style={{ background: brickColor(c).rgb }}
                    onClick={() => pick(c)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
