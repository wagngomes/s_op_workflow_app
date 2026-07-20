'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from '@/lib/auth-client'
import { Trash2, Send, BarChart2, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AppShell } from '@/components/AppShell'
import { NewScenarioModal } from '@/components/NewScenarioModal'
import { listScenarios, deleteScenario, type Scenario } from '@/lib/api'

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho',
  IMPORTING: 'Importando',
  IMPORTED: 'Importado',
  IMPORT_ERROR: 'Erro na importação',
  FORECASTING: 'Calculando',
  FORECASTED: 'Calculado',
  PENDING_APPROVAL: 'Aguard. aprovação',
  COLLABORATION: 'Colaboração',
  CONSENSUS: 'Consenso',
  APPROVED: 'Aprovado',
  PUBLISHED: 'Publicado',
  MEASURING: 'Apurando',
  CLOSED: 'Encerrado',
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  IMPORTING: 'bg-blue-100 text-blue-700',
  IMPORTED: 'bg-emerald-100 text-emerald-700',
  IMPORT_ERROR: 'bg-red-100 text-red-700',
  FORECASTING: 'bg-yellow-100 text-yellow-700',
  FORECASTED: 'bg-yellow-100 text-yellow-700',
  PENDING_APPROVAL: 'bg-orange-100 text-orange-700',
  COLLABORATION: 'bg-purple-100 text-purple-700',
  CONSENSUS: 'bg-purple-100 text-purple-700',
  APPROVED: 'bg-green-100 text-green-700',
  PUBLISHED: 'bg-green-100 text-green-700',
  MEASURING: 'bg-indigo-100 text-indigo-700',
  CLOSED: 'bg-gray-100 text-gray-500',
}

const PAGE_LIMIT = 20

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        STATUS_BADGE[status] ?? 'bg-gray-100 text-gray-600',
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  )
}

export default function HomePage() {
  const router = useRouter()
  const { data: session, isPending } = useSession()

  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT))

  const fetchScenarios = useCallback(
    async (p: number) => {
      setLoading(true)
      try {
        const res = await listScenarios(p, PAGE_LIMIT)
        setScenarios(res.data)
        setTotal(res.total)
      } catch {
        // silently ignore — user sees empty state
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!isPending && !session) router.push('/login')
  }, [session, isPending, router])

  useEffect(() => {
    if (session) void fetchScenarios(page)
  }, [session, page, fetchScenarios])

  async function handleDelete(scenario: Scenario) {
    if (!window.confirm(`Excluir o cenário "${scenario.name}"? Esta ação não pode ser desfeita.`)) return
    setDeleting(scenario.id)
    try {
      await deleteScenario(scenario.id)
      await fetchScenarios(page)
    } catch (err) {
      alert((err as Error).message ?? 'Erro ao excluir cenário')
    } finally {
      setDeleting(null)
    }
  }

  if (isPending || !session) return null

  return (
    <AppShell>
      <div className="px-6 py-8 max-w-7xl mx-auto flex flex-col gap-6 h-full">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-(--foreground)">Cenários</h1>
            <p className="text-sm text-(--muted-foreground) mt-0.5">
              {total > 0 ? `${total} cenário${total !== 1 ? 's' : ''}` : 'Nenhum cenário criado ainda'}
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <Plus size={16} />
            Novo cenário
          </button>
        </div>

        {/* Table card */}
        <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm flex-1 flex flex-col overflow-hidden">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-(--border)">
                  <th className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide w-32">
                    ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide">
                    Nome do cenário
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide w-44">
                    Criado por
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide w-36">
                    Data de criação
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide w-44">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-(--muted-foreground) uppercase tracking-wide w-28">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center text-(--muted-foreground) text-sm">
                      Carregando…
                    </td>
                  </tr>
                ) : scenarios.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-20 text-center">
                      <p className="text-(--muted-foreground) text-sm mb-4">Nenhum cenário encontrado.</p>
                      <button
                        onClick={() => setShowModal(true)}
                        className="rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-4 py-2 text-sm font-medium hover:opacity-90"
                      >
                        Criar primeiro cenário
                      </button>
                    </td>
                  </tr>
                ) : (
                  scenarios.map((s) => (
                    <tr
                      key={s.id}
                      className="border-b border-(--border) hover:bg-(--muted)/50 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-(--muted-foreground)">
                        {s.id.slice(0, 8)}…
                      </td>
                      <td className="px-4 py-3 font-medium text-(--foreground)">
                        {s.name}
                      </td>
                      <td className="px-4 py-3 text-(--muted-foreground)">
                        {s.createdBy.name || s.createdBy.email}
                      </td>
                      <td className="px-4 py-3 text-(--muted-foreground)">
                        {new Date(s.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => router.push(`/scenarios/${s.id}/import`)}
                            title="Enviar para fila de processamento"
                            className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-(--primary) hover:bg-(--muted) transition-colors"
                          >
                            <Send size={15} />
                          </button>
                          <button
                            onClick={() => router.push(`/scenarios/${s.id}`)}
                            title="Analisar cenário"
                            className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-(--primary) hover:bg-(--muted) transition-colors"
                          >
                            <BarChart2 size={15} />
                          </button>
                          <button
                            onClick={() => void handleDelete(s)}
                            title="Excluir cenário"
                            disabled={deleting === s.id}
                            className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {total > PAGE_LIMIT && (
            <div className="border-t border-(--border) px-4 py-3 flex items-center justify-between text-sm text-(--muted-foreground)">
              <span>
                {(page - 1) * PAGE_LIMIT + 1}–{Math.min(page * PAGE_LIMIT, total)} de {total}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page === 1}
                  className="p-1.5 rounded-(--radius) hover:bg-(--muted) disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2">
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= totalPages}
                  className="p-1.5 rounded-(--radius) hover:bg-(--muted) disabled:opacity-40 transition-colors"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showModal && (
        <NewScenarioModal
          onClose={() => setShowModal(false)}
          onCreated={() => void fetchScenarios(page)}
        />
      )}
    </AppShell>
  )
}
