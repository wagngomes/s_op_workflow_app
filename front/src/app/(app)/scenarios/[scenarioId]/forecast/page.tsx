'use client'

import { use, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getScenarioDetail, getLatestForecastJob, type ScenarioDetail, type ForecastJob } from '@/lib/api'
import { ForecastChart } from '@/components/ForecastChart'
import { ForecastResultsSection } from '@/components/ForecastResultsSection'

const STATUS_LABEL: Record<string, string> = {
  FORECASTED: 'Calculado', PENDING_APPROVAL: 'Aguard. aprovação',
  COLLABORATION: 'Colaboração', CONSENSUS: 'Consenso',
  APPROVED: 'Aprovado', PUBLISHED: 'Publicado',
  MEASURING: 'Apurando', CLOSED: 'Encerrado',
}

const STATUS_BADGE: Record<string, string> = {
  FORECASTED: 'bg-emerald-100 text-emerald-700',
  PENDING_APPROVAL: 'bg-orange-100 text-orange-700',
  COLLABORATION: 'bg-purple-100 text-purple-700',
  CONSENSUS: 'bg-purple-100 text-purple-700',
  APPROVED: 'bg-green-100 text-green-700',
  PUBLISHED: 'bg-green-100 text-green-700',
  MEASURING: 'bg-indigo-100 text-indigo-700',
  CLOSED: 'bg-gray-100 text-gray-500',
}

export default function ForecastResultsPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>
}) {
  const { scenarioId } = use(params)
  const router = useRouter()
  const [scenario, setScenario] = useState<ScenarioDetail | null>(null)
  const [job, setJob]           = useState<ForecastJob | null>(null)
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    void Promise.all([
      getScenarioDetail(scenarioId),
      getLatestForecastJob(scenarioId),
    ]).then(([s, j]) => {
      setScenario(s)
      setJob(j)
    }).finally(() => setLoading(false))
  }, [scenarioId])

  return (
    <div className="px-6 py-8 max-w-[1400px] mx-auto flex flex-col gap-6">

      {/* ── Cabeçalho ── */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => router.push(`/scenarios/${scenarioId}`)}
          className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-(--foreground) hover:bg-(--muted) transition-colors"
        >
          <ArrowLeft size={18} />
        </button>

        <div>
          {loading ? (
            <div className="h-6 w-56 bg-(--muted) rounded animate-pulse" />
          ) : (
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-(--foreground)">
                {scenario?.name ?? 'Cenário'} — Previsão
              </h1>
              {scenario && (
                <span className={cn('text-xs font-medium px-2.5 py-0.5 rounded-full', STATUS_BADGE[scenario.status] ?? 'bg-gray-100 text-gray-600')}>
                  {STATUS_LABEL[scenario.status] ?? scenario.status}
                </span>
              )}
            </div>
          )}
          {scenario && (
            <p className="text-sm text-(--muted-foreground) mt-0.5">
              Criado por {scenario.createdBy.name || scenario.createdBy.email} · {new Date(scenario.createdAt).toLocaleDateString('pt-BR')}
            </p>
          )}
        </div>
      </div>

      {/* ── Gráfico histórico + previsão ── */}
      {job?.status === 'DONE' && (
        <ForecastChart scenarioId={scenarioId} jobId={job.id} />
      )}

      {/* ── Métricas e tabela por item ── */}
      <ForecastResultsSection scenarioId={scenarioId} />
    </div>
  )
}
