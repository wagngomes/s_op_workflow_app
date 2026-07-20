'use client'

import { usePathname, useRouter } from 'next/navigation'
import { LayoutDashboard, Settings2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSession } from '@/lib/auth-client'

const NAV = [
  { label: 'Cenários', href: '/', icon: LayoutDashboard, adminOnly: false },
  { label: 'Cadastros', href: '/cadastros', icon: Settings2, adminOnly: true },
]

interface Props {
  collapsed: boolean
}

export function Sidebar({ collapsed }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session } = useSession()

  const isAdmin = (session?.user as { role?: string })?.role === 'ADMIN'
  const nav = NAV.filter((item) => !item.adminOnly || isAdmin)

  return (
    <aside
      className={cn(
        'shrink-0 bg-(--sidebar-bg) text-(--sidebar-fg) border-r border-(--sidebar-border) transition-all duration-200',
        collapsed ? 'w-16' : 'w-56',
      )}
    >
      <nav className="px-2 py-3 space-y-0.5">
        {nav.map(({ label, href, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <button
              key={href}
              onClick={() => router.push(href)}
              title={collapsed ? label : undefined}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2 rounded-(--radius) text-sm transition-colors',
                collapsed ? 'justify-center' : 'justify-start',
                active
                  ? 'bg-[rgba(127,217,205,0.25)] text-(--sidebar-accent) font-medium'
                  : 'text-(--sidebar-fg) hover:bg-[rgba(127,217,205,0.15)] hover:text-(--sidebar-accent)',
              )}
            >
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span>{label}</span>}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
