'use client'

import { useRouter } from 'next/navigation'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { signOut, useSession } from '@/lib/auth-client'

function initials(name: string | null | undefined, email: string): string {
  if (name) {
    const parts = name.trim().split(/\s+/)
    return parts.length >= 2
      ? (parts[0]![0]! + parts[1]![0]!).toUpperCase()
      : name.slice(0, 2).toUpperCase()
  }
  return email.slice(0, 2).toUpperCase()
}

interface Props {
  collapsed: boolean
  onToggle: () => void
}

export function Header({ collapsed, onToggle }: Props) {
  const router = useRouter()
  const { data: session } = useSession()

  async function handleLogout() {
    await signOut()
    router.push('/login')
    router.refresh()
  }

  const abbr = initials(session?.user.name, session?.user.email ?? '')

  return (
    <header className="h-14 shrink-0 bg-(--background) border-b border-(--border) flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggle}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-(--foreground) hover:bg-(--muted) transition-colors"
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <span className="font-semibold text-sm text-(--foreground) tracking-tight">S&OP Workflow</span>
      </div>

      <div className="flex items-center gap-3">
        <div
          title={session?.user.name ?? session?.user.email}
          className="h-8 w-8 rounded-full bg-(--primary) flex items-center justify-center shrink-0"
        >
          <span className="text-xs font-semibold text-(--primary-foreground) select-none">{abbr}</span>
        </div>
        <button
          onClick={handleLogout}
          className="text-sm text-(--muted-foreground) hover:text-(--foreground) transition-colors"
        >
          Sair
        </button>
      </div>
    </header>
  )
}
