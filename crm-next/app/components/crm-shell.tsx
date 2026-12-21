'use client'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

const paths: Record<string, string> = {
  dashboard: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  leads: 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm-1 1 9 7 9-7',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  clients: 'M3 21V7l9-4 9 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01',
  projects: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
  tasks: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zm3 5h6M9 12h6M9 16h3',
  blog: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z',
  logout: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12',
}
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

const groups: [string, [string, string, string][]][] = [
  ['Overview', [['dashboard', 'Dashboard', '/dashboard'], ['activity', 'Activity', '/activity']]],
  ['Sales', [['leads', 'Leads', '/leads'], ['web', 'Website Leads', '/website-leads'], ['clients', 'Clients', '/clients']]],
  ['Delivery', [['projects', 'Projects', '/projects'], ['tasks', 'Tasks', '/tasks'], ['invoices', 'Invoices', '/invoices']]],
  ['Marketing', [['mail', 'Newsletter Studio', '/newsletter-subscribers'], ['blog', 'Blog', '/blog']]],
]

export default function CrmShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), router = useRouter(), supabase = createClient()
  const [ready, setReady] = useState(false), [user, setUser] = useState<any>(null), [profile, setProfile] = useState<any>(null)
  useEffect(() => {
    if (path === '/login') return
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }
      const { data: profile } = await supabase.from('profiles').select('full_name,role,approved').eq('id', user.id).single()
      if (!profile?.approved) { await supabase.auth.signOut(); router.replace('/login'); return }
      setUser(user); setProfile(profile); setReady(true)
    })()
  }, [path])
  if (path === '/login') return <>{children}</>
  if (!ready) return <main className="boot-screen"><div className="boot-mark">KJ</div><div className="boot-bar"><span /></div><p>Loading your workspace…</p></main>
  const initials = (profile?.full_name || user?.email || 'KJ').split(' ').map((x: string) => x[0]).slice(0, 2).join('').toUpperCase()
  async function logout() { await supabase.auth.signOut(); router.replace('/login') }
  return <div className="crm-shell">
    <aside className="sidebar">
      <Link className="brand" href="/dashboard"><div className="brand-mark">KJ</div><div><div className="brand-title">KJS Creative</div><div className="brand-sub">CRM Workspace</div></div></Link>
      <div className="sidebar-scroll">
        {groups.map(([label, items]) => <div className="nav-group" key={label}>
          <div className="nav-label">{label}</div>
          <nav className="nav">{items.map(([icon, text, href]) => <Link key={href} className={path.startsWith(href) ? 'active' : ''} href={href}><span className="nav-icon"><Icon name={icon} /></span>{text}</Link>)}</nav>
        </div>)}
      </div>
      <div className="sidebar-bottom">
        <div className="user-mini"><div className="avatar">{initials}</div><div style={{ minWidth: 0 }}><div className="user-name">{profile?.full_name || user?.email}</div><div className="user-role">{profile?.role || 'Team member'}</div></div></div>
        <button type="button" className="sidebar-logout" onClick={logout} title="Log out" aria-label="Log out"><Icon name="logout" size={16} /></button>
      </div>
    </aside>
    <main className="main"><div className="main-inner">{children}</div></main>
  </div>
}
