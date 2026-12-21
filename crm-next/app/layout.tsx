import type { Metadata } from 'next'
import './globals.css'
import CrmShell from './components/crm-shell'
export const metadata: Metadata = { title: 'KJS Creative CRM', description: 'KJS Creative CRM' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en">
    <head>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    </head>
    <body><CrmShell>{children}</CrmShell></body>
  </html>
}
