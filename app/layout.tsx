import React from "react"
import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { ThemeProvider } from "@/components/ui/theme-provider"
import './globals.css'
const _geist = Geist({ subsets: ["latin"] });


export const metadata: Metadata = {
  title: 'Splitter · Federated social network',
  description: 'Explore public conversations across independent servers. Follow people and reply through ActivityPub.',
  generator: 'app',
  icons: {
    icon: [
      {
        url: '/split-mark.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/splitter.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${_geist.className} antialiased`} suppressHydrationWarning>
        <ThemeProvider>
          {children}
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
