import { Suspense } from 'react'
import Topbar from './topbar'
import './globals.css'
import './site.css'

export const metadata = {
  title: 'Optum',
  description: 'Powering Imagination',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>
        {}
        <Suspense fallback={<header className="rbx-header-2016" />}>
          <Topbar />
        </Suspense>
        {children}
      </body>
    </html>
  )
}