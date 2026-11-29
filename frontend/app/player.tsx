'use client'

import Link from 'next/link'

export function Headshot({ id, size = 72, online, version, alt = '' }: { id: number; size?: number; online?: boolean; version?: string; alt?: string }) {
  return (
    <img
      src={`/api/users/${id}/headshot${version ? `?v=${version}` : ''}`}
      alt={alt}
      width={size}
      height={size}
      className={`headshot${online ? ' headshot-online' : ''}`}
      loading="lazy"
    />
  )
}

export function PlayerTile({ id, username, online }: { id: number; username: string; online?: boolean }) {
  return (
    <Link href={`/users/${id}`} className="friend">
      <Headshot id={id} online={online} />
      <span className="friend-name">{username}</span>
    </Link>
  )
}

export const BRICK_COLORS: Record<number, { name: string; rgb: string }> = {
  1: { name: 'White', rgb: '#f2f3f3' },
  208: { name: 'Light stone grey', rgb: '#e5e4df' },
  194: { name: 'Medium stone grey', rgb: '#a3a2a5' },
  199: { name: 'Dark stone grey', rgb: '#635f62' },
  26: { name: 'Black', rgb: '#1b2a35' },
  21: { name: 'Bright red', rgb: '#c4281c' },
  24: { name: 'Bright yellow', rgb: '#f5cd30' },
  226: { name: 'Cool yellow', rgb: '#fdea8d' },
  23: { name: 'Bright blue', rgb: '#0d69ac' },
  107: { name: 'Bright bluish green', rgb: '#008f9c' },
  102: { name: 'Medium blue', rgb: '#6e99ca' },
  11: { name: 'Pastel blue', rgb: '#80bbdb' },
  45: { name: 'Light blue', rgb: '#b4d2e4' },
  135: { name: 'Sand blue', rgb: '#74869d' },
  106: { name: 'Bright orange', rgb: '#da8541' },
  105: { name: 'Br. yellowish orange', rgb: '#e29b40' },
  141: { name: 'Earth green', rgb: '#27462d' },
  28: { name: 'Dark green', rgb: '#287f47' },
  37: { name: 'Bright green', rgb: '#4b974b' },
  119: { name: 'Br. yellowish green', rgb: '#a4bd47' },
  29: { name: 'Medium green', rgb: '#a1c48c' },
  151: { name: 'Sand green', rgb: '#789082' },
  38: { name: 'Dark orange', rgb: '#a05f35' },
  192: { name: 'Reddish brown', rgb: '#694028' },
  104: { name: 'Bright violet', rgb: '#6b327c' },
  9: { name: 'Light reddish violet', rgb: '#e8bac8' },
  101: { name: 'Medium red', rgb: '#da867a' },
  5: { name: 'Brick yellow', rgb: '#d7c59a' },
  153: { name: 'Sand red', rgb: '#957977' },
  217: { name: 'Brown', rgb: '#7c5c46' },
  18: { name: 'Nougat', rgb: '#cc8e69' },
  125: { name: 'Light orange', rgb: '#eab892' },
  1001: { name: 'Institutional white', rgb: '#f8f8f8' },
  1002: { name: 'Mid gray', rgb: '#cdcdcd' },
  1003: { name: 'Really black', rgb: '#111111' },
  1004: { name: 'Really red', rgb: '#ff0000' },
  1005: { name: 'Deep orange', rgb: '#ffb000' },
  1006: { name: 'Alder', rgb: '#b480ff' },
  1007: { name: 'Dusty Rose', rgb: '#a34b4b' },
  1008: { name: 'Olive', rgb: '#c1be42' },
}

export function brickColor(id: number) {
  return BRICK_COLORS[id] ?? { name: `Color ${id}`, rgb: '#888888' }
}

export function joined(date: string) {
  return new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function lastSeen(date: string) {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60000)
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return joined(date)
}
