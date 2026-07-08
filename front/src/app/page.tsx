import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--muted)]">
      <div className="text-center space-y-4">
        <h1 className="text-2xl font-bold text-[var(--primary)]">S&OP Workflow</h1>
        <p className="text-sm text-[var(--muted-foreground)]">Plataforma de planejamento de demanda</p>
        <Link
          href="/import"
          className="inline-block mt-4 rounded-[var(--radius)] bg-[var(--primary)] text-[var(--primary-foreground)] px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity"
        >
          Importar histórico
        </Link>
      </div>
    </main>
  )
}
