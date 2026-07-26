'use client'

import { useEffect, useState } from 'react'
import {
  getLatestForecastJob, getForecastItemStats,
  type ForecastJob, type ForecastItemStat,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import {
  Cpu, CheckCircle2, AlertCircle, Search, ChevronUp, ChevronDown, RefreshCw,
} from 'lucide-react'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtMetric(v: number | null): string {
  if (v === null) return '—'
  return `${v.toFixed(1)}%`
}

function metricColor(v: number | null): string {
  if (v === null) return 'text-(--muted-foreground)'
  if (v < 15) return 'text-emerald-600'
  if (v < 30) return 'text-yellow-600'
  return 'text-red-600'
}

type SortKey = 'itemCode' | 'modelUsed' | 'mape' | 'mae' | 'smape' | 'seriesLength'
type SortDir = 'asc' | 'desc'

function buildModelDist(items: ForecastItemStat[]) {
  const map: Record<string, { count: number; smapeSum: number; smapeCount: number }> = {}
  for (const item of items) {
    if (!map[item.modelUsed]) map[item.modelUsed] = { count: 0, smapeSum: 0, smapeCount: 0 }
    map[item.modelUsed].count++
    if (item.smape !== null) {
      map[item.modelUsed].smapeSum += item.smape
      map[item.modelUsed].smapeCount++
    }
  }
  const total = items.length || 1
  return Object.entries(map)
    .map(([model, { count, smapeSum, smapeCount }]) => ({
      model,
      count,
      pct: Math.round((count / total) * 100),
      avgSmape: smapeCount > 0 ? smapeSum / smapeCount : null,
    }))
    .sort((a, b) => b.count - a.count)
}

// ─── Sort icon ────────────────────────────────────────────────────────────────

function SortIcon({ current, dir, col }: { current: SortKey; dir: SortDir; col: SortKey }) {
  if (current !== col) return <ChevronUp size={11} className="opacity-20 text-(--muted-foreground)" />
  return dir === 'asc'
    ? <ChevronUp size={11} className="text-(--primary)" />
    : <ChevronDown size={11} className="text-(--primary)" />
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props { scenarioId: string }

// ─── Component ────────────────────────────────────────────────────────────────

export function ForecastResultsSection({ scenarioId }: Props) {
  const [job, setJob]     = useState<ForecastJob | null>(null)
  const [items, setItems] = useState<ForecastItemStat[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch]   = useState('')
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('itemCode')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  async function load() {
    setLoading(true)
    try {
      const j = await getLatestForecastJob(scenarioId)
      setJob(j)
      if (j && j.status === 'DONE') {
        const stats = await getForecastItemStats(scenarioId, j.id)
        setItems(stats)
      } else {
        setItems([])
      }
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [scenarioId])

  // ── Loading skeleton ───────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm p-5 space-y-4">
        <div className="h-4 w-48 bg-(--muted) rounded animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 bg-(--muted) rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-40 bg-(--muted) rounded-xl animate-pulse" />
      </div>
    )
  }

  // ── No completed job ───────────────────────────────────────────────────────
  if (!job || job.status !== 'DONE') return null

  const { runStats } = job
  const modelDist  = buildModelDist(items)
  const errorCount = items.filter((i) => i.hadError).length
  const pct = runStats && runStats.totalItems > 0
    ? Math.round((runStats.itemsOk / runStats.totalItems) * 100)
    : 0

  // Filter + sort
  const filtered = items
    .filter((item) => {
      if (onlyErrors && !item.hadError) return false
      if (search && !item.itemCode.toLowerCase().includes(search.toLowerCase())) return false
      return true
    })
    .sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1
      const va = a[sortKey]
      const vb = b[sortKey]
      if (va === null && vb === null) return 0
      if (va === null) return mul
      if (vb === null) return -mul
      if (typeof va === 'string') return va.localeCompare(vb as string) * mul
      return ((va as number) - (vb as number)) * mul
    })

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(key); setSortDir('asc') }
  }

  const COLS: { key: SortKey; label: string }[] = [
    { key: 'itemCode',     label: 'Item' },
    { key: 'modelUsed',    label: 'Modelo' },
    { key: 'smape',        label: 'sMAPE' },
    { key: 'mape',         label: 'MAPE' },
    { key: 'mae',          label: 'MAE' },
    { key: 'seriesLength', label: 'Série' },
  ]

  return (
    <div className="flex flex-col gap-4">

      {/* ── Cabeçalho da seção ── */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-(--foreground) flex items-center gap-2">
          <Cpu size={15} className="text-(--primary)" />
          Resultados da previsão
        </h2>
        <div className="flex items-center gap-3">
          {job.finishedAt && (
            <span className="text-xs text-(--muted-foreground)">
              Calculado em {new Date(job.finishedAt).toLocaleString('pt-BR')}
            </span>
          )}
          <button
            onClick={() => void load()}
            className="flex items-center gap-1.5 text-xs text-(--muted-foreground) hover:text-(--foreground) transition-colors"
          >
            <RefreshCw size={12} />
            Atualizar
          </button>
        </div>
      </div>

      {/* ── Cards de resumo ── */}
      {runStats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {([
            { label: 'Total de itens',  value: String(runStats.totalItems), cls: '' },
            { label: 'Calculados',      value: String(runStats.itemsOk),    cls: 'text-emerald-600' },
            { label: 'Com erro',        value: String(runStats.itemsFailed), cls: runStats.itemsFailed > 0 ? 'text-red-600' : '' },
            { label: 'Taxa de sucesso', value: `${pct}%`,                   cls: pct >= 95 ? 'text-emerald-600' : pct >= 80 ? 'text-yellow-600' : 'text-red-600' },
            { label: 'Tempo total',     value: `${runStats.processingSeconds.toFixed(0)}s`, cls: '' },
            { label: 'Horizonte',       value: `${runStats.forecastLength} meses`, cls: '' },
          ] as { label: string; value: string; cls: string }[]).map((c) => (
            <div key={c.label} className="bg-(--card) border border-(--border) rounded-xl px-4 py-3 shadow-sm">
              <p className="text-[10px] text-(--muted-foreground) uppercase tracking-wide leading-tight">{c.label}</p>
              <p className={cn('text-xl font-bold text-(--foreground) mt-1', c.cls)}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Distribuição por modelo ── */}
      {modelDist.length > 0 && (
        <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-(--border)">
            <h3 className="text-sm font-semibold text-(--foreground)">Distribuição por modelo</h3>
            <p className="text-xs text-(--muted-foreground) mt-0.5">Modelo mais adequado escolhido pelo AutoTS para cada item</p>
          </div>
          {/* Header */}
          <div className="grid grid-cols-[1fr_minmax(120px,2fr)_60px_48px_72px] gap-x-4 px-5 py-2 bg-(--muted)/40 border-b border-(--border)">
            {['Modelo', '', 'Itens', '%', 'sMAPE médio'].map((h, i) => (
              <span key={i} className="text-[10px] font-medium text-(--muted-foreground) uppercase tracking-wide">{h}</span>
            ))}
          </div>
          <div className="divide-y divide-(--border)">
            {modelDist.map((m) => (
              <div key={m.model} className="grid grid-cols-[1fr_minmax(120px,2fr)_60px_48px_72px] gap-x-4 items-center px-5 py-2.5">
                <span className="text-xs font-medium text-(--foreground) truncate">{m.model}</span>
                <div className="bg-(--muted) rounded-full h-1.5 overflow-hidden">
                  <div className="h-full bg-(--primary) rounded-full transition-all" style={{ width: `${m.pct}%` }} />
                </div>
                <span className="text-xs text-(--foreground) text-right">{m.count}</span>
                <span className="text-xs text-(--muted-foreground) text-right">{m.pct}%</span>
                <span className={cn('text-xs font-medium text-right', metricColor(m.avgSmape))}>
                  {m.avgSmape !== null ? `${m.avgSmape.toFixed(1)}%` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tabela por item ── */}
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-(--border) flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-(--foreground)">Métricas por item</h3>
            <p className="text-xs text-(--muted-foreground) mt-0.5">{items.length} itens calculados</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {errorCount > 0 && (
              <button
                onClick={() => setOnlyErrors((v) => !v)}
                className={cn(
                  'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-(--radius) border transition-colors',
                  onlyErrors
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-(--border) text-(--muted-foreground) hover:bg-(--muted)',
                )}
              >
                <AlertCircle size={12} />
                {errorCount} erro{errorCount !== 1 ? 's' : ''}
              </button>
            )}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-(--muted-foreground)" />
              <input
                type="text"
                placeholder="Filtrar item…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-(--border) rounded-(--radius) bg-(--background) focus:outline-none focus:ring-2 ring-(--primary)/30 w-44"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-(--border) bg-(--muted)/40">
                {COLS.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className="px-4 py-2.5 text-left font-medium text-(--muted-foreground) cursor-pointer select-none hover:text-(--foreground) transition-colors whitespace-nowrap"
                  >
                    <span className="flex items-center gap-1">
                      {col.label}
                      <SortIcon current={sortKey} dir={sortDir} col={col.key} />
                    </span>
                  </th>
                ))}
                <th className="px-4 py-2.5 text-left font-medium text-(--muted-foreground)">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border)">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-(--muted-foreground)">
                    Nenhum item encontrado.
                  </td>
                </tr>
              )}
              {filtered.map((item) => (
                <tr
                  key={item.itemCode}
                  className={cn(
                    'hover:bg-(--muted)/30 transition-colors',
                    item.hadError && 'bg-red-50/50',
                  )}
                >
                  <td className="px-4 py-2.5 font-mono text-[11px] text-(--foreground) whitespace-nowrap">{item.itemCode}</td>
                  <td className="px-4 py-2.5 text-(--foreground) whitespace-nowrap">{item.modelUsed}</td>
                  <td className={cn('px-4 py-2.5 font-medium tabular-nums', metricColor(item.smape))}>
                    {fmtMetric(item.smape)}
                  </td>
                  <td className={cn('px-4 py-2.5 font-medium tabular-nums', metricColor(item.mape))}>
                    {fmtMetric(item.mape)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-(--foreground)">
                    {item.mae !== null ? item.mae.toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-(--muted-foreground)">{item.seriesLength}</td>
                  <td className="px-4 py-2.5">
                    {item.hadError ? (
                      <div className="flex items-center gap-1.5 text-red-600">
                        <AlertCircle size={12} />
                        <span
                          className="truncate max-w-[180px] cursor-default"
                          title={item.errorMessage ?? ''}
                        >
                          Erro
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-emerald-600">
                        <CheckCircle2 size={12} />
                        OK
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-(--border) text-xs text-(--muted-foreground)">
            {filtered.length} de {items.length} itens
            {onlyErrors && ' (somente erros)'}
          </div>
        )}
      </div>
    </div>
  )
}
