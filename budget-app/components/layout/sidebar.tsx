'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/', label: 'Dashboard', icon: '📊', roles: ['MANAGER', 'TEAM_LEADER', 'PROJECT_MANAGER'] },
  { href: '/projetos', label: 'Projetos', icon: '📁', roles: ['MANAGER', 'TEAM_LEADER', 'PROJECT_MANAGER'] },
  { href: '/orcamento', label: 'Orçamento', icon: '💰', roles: ['MANAGER', 'TEAM_LEADER'] },
  { href: '/cis', label: 'CIs', icon: '📋', roles: ['MANAGER', 'TEAM_LEADER', 'PROJECT_MANAGER'] },
  { href: '/ordens-compra', label: 'Ordens de Compra', icon: '🛒', roles: ['MANAGER', 'TEAM_LEADER', 'PROJECT_MANAGER'] },
  { href: '/admin', label: 'Administração', icon: '⚙️', roles: ['MANAGER'] },
]

export function Sidebar() {
  const pathname = usePathname()
  const { data: session } = useSession()
  const role = (session?.user as { role?: string })?.role ?? ''

  const items = navItems.filter((i) => i.roles.includes(role))

  return (
    <aside className="w-64 bg-gray-900 min-h-screen flex flex-col">
      <div className="px-6 py-5 border-b border-gray-700">
        <p className="text-xs text-gray-500 uppercase tracking-wider">Branding & Comunicação</p>
        <h1 className="text-white font-bold text-lg mt-0.5">Controlo Orçamental</h1>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                active
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              )}
            >
              <span>{item.icon}</span>
              {item.label}
            </Link>
          )
        })}
      </nav>
      <div className="px-6 py-4 border-t border-gray-700">
        <p className="text-xs text-gray-500">2026</p>
      </div>
    </aside>
  )
}
