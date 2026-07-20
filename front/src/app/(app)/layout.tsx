import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AppShell } from '@/components/AppShell'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const hdrs = await headers()
  const cookie = hdrs.get('cookie') ?? ''

  if (!cookie.includes('better-auth.session_token') && !cookie.includes('__Secure-better-auth.session_token')) {
    redirect('/login')
  }

  return <AppShell>{children}</AppShell>
}
