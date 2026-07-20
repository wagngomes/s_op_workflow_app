'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from '@/lib/auth-client'
import { Package, Warehouse, Users, Upload, ShieldCheck, ShieldOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  listItems, uploadItemsCatalog,
  listDistributionCenters, uploadDCsCatalog,
  listUsers, updateUserRole,
  type ItemRecord, type DCRecord, type UserRecord,
} from '@/lib/api'

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = 'produtos' | 'centros' | 'usuarios'

// ─── Helpers ─────────────────────────────────────────────────────────────────

const ROUTING_LABEL: Record<string, string> = {
  STATISTICAL: 'Estatístico',
  NEW_PRODUCT: 'Lançamento',
}

const ROUTING_BADGE: Record<string, string> = {
  STATISTICAL: 'bg-blue-100 text-blue-700',
  NEW_PRODUCT: 'bg-amber-100 text-amber-700',
}

// ─── Upload button ─────────────────────────────────────────────────────────────

function CsvUploadButton({
  label,
  uploading,
  onFile,
}: {
  label: string
  uploading: boolean
  onFile: (file: File) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <label
      className={cn(
        'flex items-center gap-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-4 py-2 text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity',
        uploading && 'opacity-50 pointer-events-none',
      )}
    >
      <Upload size={14} />
      {uploading ? 'Enviando…' : label}
      <input
        ref={ref}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        disabled={uploading}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) { onFile(file); if (ref.current) ref.current.value = '' }
        }}
      />
    </label>
  )
}

// ─── Upload result banner ──────────────────────────────────────────────────────

function UploadBanner({
  result,
  error,
  onDismiss,
}: {
  result: { processed: number; errors: string[] } | null
  error: string | null
  onDismiss: () => void
}) {
  if (!result && !error) return null
  const hasErrors = result && result.errors.length > 0
  return (
    <div
      className={cn(
        'rounded-(--radius) border p-4 text-sm relative',
        error && 'border-red-200 bg-red-50 text-red-800',
        result && !hasErrors && 'border-green-200 bg-green-50 text-green-800',
        hasErrors && 'border-amber-200 bg-amber-50 text-amber-800',
      )}
    >
      <button onClick={onDismiss} className="absolute top-3 right-3 opacity-50 hover:opacity-100 text-xs">✕</button>
      {error && <p className="font-medium">Erro: {error}</p>}
      {result && (
        <>
          <p className="font-medium">
            {hasErrors
              ? `${result.processed} registros importados — ${result.errors.length} erro(s)`
              : `${result.processed} registros importados com sucesso`}
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs opacity-80 list-disc list-inside">
              {result.errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}
              {result.errors.length > 8 && <li>…e mais {result.errors.length - 8} erros.</li>}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// ─── Produtos tab ─────────────────────────────────────────────────────────────

function ProdutosTab() {
  const [items, setItems] = useState<ItemRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState<{ processed: number; errors: string[] } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const LIMIT = 50

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listItems(page, LIMIT, search || undefined)
      setItems(res.items)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { void fetch() }, [fetch])

  async function handleUpload(file: File) {
    setUploading(true); setUploadResult(null); setUploadError(null)
    try {
      const res = await uploadItemsCatalog(file)
      setUploadResult(res); setPage(1); void fetch()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro inesperado')
    } finally { setUploading(false) }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <form
          onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()) }}
          className="flex gap-2 flex-1 max-w-sm"
        >
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por código ou descrição…"
            className="flex-1 rounded-(--radius) border border-(--border) bg-(--background) px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
          />
          <button type="submit" className="rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-3 py-2 text-sm font-medium hover:opacity-90">Buscar</button>
          {search && (
            <button type="button" onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
              className="rounded-(--radius) border border-(--border) px-3 py-2 text-sm hover:bg-(--muted)">Limpar</button>
          )}
        </form>
        <div className="flex items-center gap-3">
          <span className="text-sm text-(--muted-foreground)">{total} item{total !== 1 ? 's' : ''}</span>
          <CsvUploadButton label="Importar CSV" uploading={uploading} onFile={handleUpload} />
        </div>
      </div>

      <UploadBanner result={uploadResult} error={uploadError} onDismiss={() => { setUploadResult(null); setUploadError(null) }} />

      <div className="bg-(--card) border border-(--border) rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">Carregando…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">
            {search ? 'Nenhum item encontrado.' : 'Nenhum item cadastrado. Importe um CSV para começar.'}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-(--border) bg-(--muted)/50">
              <tr>
                {['Código', 'Descrição', 'Fornecedor', 'Valor unit.', 'Roteamento'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-(--muted-foreground) text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border)">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-(--muted)/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-medium">{item.code}</td>
                  <td className="px-4 py-3">{item.description ?? <span className="text-(--muted-foreground) italic">—</span>}</td>
                  <td className="px-4 py-3 text-(--muted-foreground)">{item.supplier ?? '—'}</td>
                  <td className="px-4 py-3 text-right">
                    {item.unitValue != null
                      ? Number(item.unitValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                      : <span className="text-(--muted-foreground)">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', ROUTING_BADGE[item.routing] ?? 'bg-gray-100 text-gray-600')}>
                      {ROUTING_LABEL[item.routing] ?? item.routing}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">← Anterior</button>
          <span className="text-(--muted-foreground)">Página {page} de {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">Próxima →</button>
        </div>
      )}

      <div className="rounded-(--radius) border border-(--border) bg-(--card) p-4 text-xs text-(--muted-foreground) space-y-1">
        <p className="font-medium text-(--foreground)">Formato CSV</p>
        <p>Separador: <code className="font-mono">;</code> — Encoding: UTF-8</p>
        <p className="font-mono mt-1">codigo;descricao;fornecedor;valor_unit</p>
        <p className="font-mono">SKU001;Produto Exemplo;Fornecedor XYZ;12.50</p>
      </div>
    </div>
  )
}

// ─── Centros tab ──────────────────────────────────────────────────────────────

function CentrosTab() {
  const [dcs, setDcs] = useState<DCRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState<{ processed: number; errors: string[] } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const LIMIT = 50

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listDistributionCenters(page, LIMIT, search || undefined)
      setDcs(res.data); setTotal(res.total)
    } finally { setLoading(false) }
  }, [page, search])

  useEffect(() => { void fetch() }, [fetch])

  async function handleUpload(file: File) {
    setUploading(true); setUploadResult(null); setUploadError(null)
    try {
      const res = await uploadDCsCatalog(file)
      setUploadResult(res); setPage(1); void fetch()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro inesperado')
    } finally { setUploading(false) }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <form
          onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()) }}
          className="flex gap-2 flex-1 max-w-sm"
        >
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por código ou nome…"
            className="flex-1 rounded-(--radius) border border-(--border) bg-(--background) px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
          />
          <button type="submit" className="rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-3 py-2 text-sm font-medium hover:opacity-90">Buscar</button>
          {search && (
            <button type="button" onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
              className="rounded-(--radius) border border-(--border) px-3 py-2 text-sm hover:bg-(--muted)">Limpar</button>
          )}
        </form>
        <div className="flex items-center gap-3">
          <span className="text-sm text-(--muted-foreground)">{total} CD{total !== 1 ? 's' : ''}</span>
          <CsvUploadButton label="Importar CSV" uploading={uploading} onFile={handleUpload} />
        </div>
      </div>

      <UploadBanner result={uploadResult} error={uploadError} onDismiss={() => { setUploadResult(null); setUploadError(null) }} />

      <div className="bg-(--card) border border-(--border) rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">Carregando…</p>
        ) : dcs.length === 0 ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">
            {search ? 'Nenhum CD encontrado.' : 'Nenhum CD cadastrado. Importe um CSV para começar.'}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-(--border) bg-(--muted)/50">
              <tr>
                {['Código', 'Nome', 'Ativo', 'Cadastrado em'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-(--muted-foreground) text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border)">
              {dcs.map((dc) => (
                <tr key={dc.id} className="hover:bg-(--muted)/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs font-medium">{dc.code}</td>
                  <td className="px-4 py-3">{dc.name ?? <span className="text-(--muted-foreground) italic">—</span>}</td>
                  <td className="px-4 py-3">
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', dc.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500')}>
                      {dc.active ? 'Sim' : 'Não'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-(--muted-foreground)">{new Date(dc.createdAt).toLocaleDateString('pt-BR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">← Anterior</button>
          <span className="text-(--muted-foreground)">Página {page} de {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">Próxima →</button>
        </div>
      )}

      <div className="rounded-(--radius) border border-(--border) bg-(--card) p-4 text-xs text-(--muted-foreground) space-y-1">
        <p className="font-medium text-(--foreground)">Formato CSV</p>
        <p>Separador: <code className="font-mono">;</code> — Encoding: UTF-8</p>
        <p className="font-mono mt-1">codigo;nome</p>
        <p className="font-mono">SP01;Centro São Paulo</p>
      </div>
    </div>
  )
}

// ─── Usuários tab ─────────────────────────────────────────────────────────────

function UsuariosTab({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const LIMIT = 50

  const fetch = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listUsers(page, LIMIT, search || undefined)
      setUsers(res.data); setTotal(res.total)
    } finally { setLoading(false) }
  }, [page, search])

  useEffect(() => { void fetch() }, [fetch])

  async function handleToggleRole(user: UserRecord) {
    setTogglingId(user.id)
    try {
      const newRole = user.role === 'ADMIN' ? 'USER' : 'ADMIN'
      const updated = await updateUserRole(user.id, newRole)
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? { ...u, role: updated.role } : u)))
    } finally { setTogglingId(null) }
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <form
          onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchInput.trim()) }}
          className="flex gap-2 flex-1 max-w-sm"
        >
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por nome ou email…"
            className="flex-1 rounded-(--radius) border border-(--border) bg-(--background) px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
          />
          <button type="submit" className="rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-3 py-2 text-sm font-medium hover:opacity-90">Buscar</button>
          {search && (
            <button type="button" onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
              className="rounded-(--radius) border border-(--border) px-3 py-2 text-sm hover:bg-(--muted)">Limpar</button>
          )}
        </form>
        <span className="text-sm text-(--muted-foreground)">{total} usuário{total !== 1 ? 's' : ''}</span>
      </div>

      <div className="bg-(--card) border border-(--border) rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">Carregando…</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-(--muted-foreground) text-center py-12">Nenhum usuário encontrado.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-(--border) bg-(--muted)/50">
              <tr>
                {['Nome', 'Email', 'Role', 'Cadastrado em', ''].map((h) => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-(--muted-foreground) text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border)">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-(--muted)/50 transition-colors">
                  <td className="px-4 py-3 font-medium">{user.name || '—'}</td>
                  <td className="px-4 py-3 text-(--muted-foreground)">{user.email}</td>
                  <td className="px-4 py-3">
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', user.role === 'ADMIN' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600')}>
                      {user.role === 'ADMIN' ? 'Admin' : 'Usuário'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-(--muted-foreground)">{new Date(user.createdAt).toLocaleDateString('pt-BR')}</td>
                  <td className="px-4 py-3 text-right">
                    {user.id !== currentUserId && (
                      <button
                        onClick={() => handleToggleRole(user)}
                        disabled={togglingId === user.id}
                        title={user.role === 'ADMIN' ? 'Remover admin' : 'Tornar admin'}
                        className={cn(
                          'flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-(--radius) border transition-colors disabled:opacity-50',
                          user.role === 'ADMIN'
                            ? 'border-red-200 text-red-600 hover:bg-red-50'
                            : 'border-blue-200 text-blue-600 hover:bg-blue-50',
                        )}
                      >
                        {user.role === 'ADMIN' ? <ShieldOff size={13} /> : <ShieldCheck size={13} />}
                        {user.role === 'ADMIN' ? 'Remover admin' : 'Tornar admin'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">← Anterior</button>
          <span className="text-(--muted-foreground)">Página {page} de {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-(--radius) border border-(--border) px-3 py-1.5 hover:bg-(--muted) disabled:opacity-40">Próxima →</button>
        </div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'produtos', label: 'Produtos', icon: Package },
  { id: 'centros', label: 'Centros de Distribuição', icon: Warehouse },
  { id: 'usuarios', label: 'Usuários', icon: Users },
]

export default function CadastrosPage() {
  const { data: session, isPending } = useSession()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('produtos')

  const isAdmin = (session?.user as { role?: string })?.role === 'ADMIN'

  useEffect(() => {
    if (!isPending && session && !isAdmin) {
      router.replace('/')
    }
  }, [isPending, session, isAdmin, router])

  if (isPending || !session) return null
  if (!isAdmin) return null

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto space-y-6">
      <h1 className="text-xl font-semibold text-(--foreground)">Cadastros</h1>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-(--border)">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
              tab === id
                ? 'border-(--primary) text-(--primary)'
                : 'border-transparent text-(--muted-foreground) hover:text-(--foreground)',
            )}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'produtos' && <ProdutosTab />}
      {tab === 'centros' && <CentrosTab />}
      {tab === 'usuarios' && <UsuariosTab currentUserId={session.user.id} />}
    </div>
  )
}
