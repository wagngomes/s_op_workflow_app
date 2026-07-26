'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ReferenceLine, ResponsiveContainer, Legend,
} from 'recharts'
import { getForecastChartData, getForecastChartFilters, type ForecastChartFilters } from '@/lib/api'
import { RefreshCw, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtQty(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}k`
  return v.toFixed(0)
}

function fmtMonth(period: string) {
  const [y, m] = period.split('-')
  const names = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${names[parseInt(m, 10) - 1]}/${y?.slice(2)}`
}

interface CombinedPoint {
  period: string
  label: string
  historical?: number
  forecast?: number
}

type Window = '6m' | '12m' | 'all'

const WINDOW_OPTIONS: { key: Window; label: string }[] = [
  { key: '6m',  label: 'Últ. 6 meses' },
  { key: '12m', label: 'Últ. 12 meses' },
  { key: 'all', label: 'Tudo' },
]

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function CustomTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const visible = payload.filter((p) => p.value !== undefined && p.value !== null)
  if (!visible.length) return null
  return (
    <div className="bg-(--card) border border-(--border) rounded-lg shadow-lg px-4 py-3 text-xs min-w-[150px]">
      <p className="font-semibold text-(--foreground) mb-2">{label}</p>
      {visible.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4 mt-1">
          <span className="flex items-center gap-1.5 text-(--muted-foreground)">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-semibold text-(--foreground) tabular-nums">{fmtQty(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props { scenarioId: string; jobId: string }

// ─── Component ────────────────────────────────────────────────────────────────

export function ForecastChart({ scenarioId, jobId }: Props) {
  const [allData, setAllData]         = useState<CombinedPoint[]>([])
  const [firstForecast, setFirstFore] = useState<string | null>(null)
  const [filters, setFilters]         = useState<ForecastChartFilters | null>(null)
  const [loading, setLoading]         = useState(true)
  const [item, setItem]               = useState('')
  const [bu, setBu]                   = useState('')
  const [cd, setCd]                   = useState('')
  const [window, setWindow]           = useState<Window>('12m')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [chartData, filterOpts] = await Promise.all([
        getForecastChartData(scenarioId, jobId, {
          item: item || undefined,
          bu:   bu   || undefined,
          cd:   cd   || undefined,
        }),
        filters ? Promise.resolve(filters) : getForecastChartFilters(scenarioId),
      ])

      if (!filters) setFilters(filterOpts)

      const histMap = new Map(chartData.historical.map((p) => [p.period, p.quantity]))
      const foreMap = new Map(chartData.forecast.map((p) => [p.period, p.quantity]))
      const allPeriods = [...new Set([...histMap.keys(), ...foreMap.keys()])].sort()

      const firstFore = chartData.forecast[0]?.period ?? null
      setFirstFore(firstFore)

      setAllData(
        allPeriods.map((period) => ({
          period,
          label:      fmtMonth(period),
          historical: histMap.get(period),
          forecast:   foreMap.get(period),
        })),
      )
    } catch {
      // silently fail
    } finally {
      setLoading(false)
    }
  }, [scenarioId, jobId, item, bu, cd])

  useEffect(() => { void load() }, [load])

  // ── Slice por janela de tempo ───────────────────────────────────────────────
  const displayData: CombinedPoint[] = (() => {
    if (window === 'all' || !firstForecast) return allData
    const foreIdx = allData.findIndex((d) => d.period === firstForecast)
    const histEnd = foreIdx >= 0 ? foreIdx : allData.length
    const monthsBack = window === '6m' ? 6 : 12
    const histStart = Math.max(0, histEnd - monthsBack)
    // sempre inclui todos os períodos de previsão
    return allData.slice(histStart)
  })()

  // Intervalo de ticks no eixo X — evita sobreposição
  const tickInterval = (() => {
    const n = displayData.length
    if (n <= 18) return 0          // todos os meses
    if (n <= 36) return 1          // a cada 2 meses
    return 2                        // a cada 3 meses
  })()

  // ── Select genérico ──────────────────────────────────────────────────────────
  function FilterSelect({
    value, onChange, options, placeholder,
  }: {
    value: string
    onChange: (v: string) => void
    options: string[]
    placeholder: string
  }) {
    return (
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="appearance-none text-xs bg-(--muted) border border-(--border) rounded-(--radius) pl-3 pr-7 py-1.5 text-(--foreground) focus:outline-none focus:ring-2 ring-(--primary)/30 cursor-pointer min-w-[120px]"
        >
          <option value="">{placeholder}</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-(--muted-foreground) pointer-events-none" />
      </div>
    )
  }

  const forecastRefLabel = firstForecast
    ? displayData.find((d) => d.period === firstForecast)?.label
    : null

  return (
    <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm overflow-hidden">

      {/* ── Header + filtros ── */}
      <div className="px-5 py-4 border-b border-(--border) flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-(--foreground)">Histórico + Previsão</h3>
          <p className="text-xs text-(--muted-foreground) mt-0.5 truncate">
            {item ? `Item: ${item}` : bu ? `BU: ${bu}` : cd ? `CD: ${cd}` : 'Visão total — Brasil'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Seletor de janela */}
          <div className="flex items-center rounded-(--radius) border border-(--border) overflow-hidden bg-(--muted)/40 text-xs">
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setWindow(opt.key)}
                className={cn(
                  'px-3 py-1.5 font-medium transition-colors whitespace-nowrap',
                  window === opt.key
                    ? 'bg-(--primary) text-(--primary-foreground)'
                    : 'text-(--muted-foreground) hover:text-(--foreground) hover:bg-(--muted)',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Divisor */}
          <span className="w-px h-5 bg-(--border) hidden sm:block" />

          {/* Filtros de série */}
          {filters && (
            <>
              <FilterSelect
                value={item}
                onChange={(v) => { setItem(v); if (v) { setBu(''); setCd('') } }}
                options={filters.items}
                placeholder="Todos os itens"
              />
              <FilterSelect
                value={bu}
                onChange={(v) => { setBu(v); if (v) { setItem(''); setCd('') } }}
                options={filters.bus}
                placeholder="Todas as BUs"
              />
              <FilterSelect
                value={cd}
                onChange={(v) => { setCd(v); if (v) { setItem(''); setBu('') } }}
                options={filters.cds}
                placeholder="Todos os CDs"
              />
              {(item || bu || cd) && (
                <button
                  onClick={() => { setItem(''); setBu(''); setCd('') }}
                  className="text-xs text-(--muted-foreground) hover:text-(--foreground) px-2 py-1.5 rounded-(--radius) hover:bg-(--muted) transition-colors"
                >
                  Limpar
                </button>
              )}
            </>
          )}

          <button
            onClick={() => void load()}
            className={cn(
              'flex items-center gap-1.5 text-xs text-(--muted-foreground) hover:text-(--foreground) transition-colors px-2 py-1.5 rounded-(--radius) hover:bg-(--muted)',
              loading && 'opacity-50 pointer-events-none',
            )}
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
        </div>
      </div>

      {/* ── Gráfico ── */}
      <div className="px-2 pt-5 pb-3">
        {loading && (
          <div className="h-80 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-(--muted-foreground)">
              <RefreshCw size={20} className="animate-spin" />
              <span className="text-xs">Carregando dados…</span>
            </div>
          </div>
        )}

        {!loading && displayData.length === 0 && (
          <div className="h-80 flex items-center justify-center text-xs text-(--muted-foreground)">
            Nenhum dado disponível. Rode o forecast novamente para gerar os dados do gráfico.
          </div>
        )}

        {!loading && displayData.length > 0 && (
          <ResponsiveContainer width="100%" height={340}>
            <LineChart data={displayData} margin={{ top: 8, right: 28, left: 0, bottom: 0 }}>

              {/* Grade quadriculada */}
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.7}
                vertical={true}
                horizontal={true}
                strokeDasharray="0"
              />

              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                axisLine={false}
                tickLine={false}
                interval={tickInterval}
                padding={{ left: 8, right: 8 }}
              />
              <YAxis
                tickFormatter={fmtQty}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                axisLine={false}
                tickLine={false}
                width={52}
              />

              <Tooltip content={<CustomTooltip />} />

              <Legend
                iconType="plainline"
                wrapperStyle={{ fontSize: '11px', paddingTop: '14px' }}
                formatter={(value) => (
                  <span style={{ color: 'var(--muted-foreground)', fontSize: '11px' }}>{value}</span>
                )}
              />

              {/* Linha de referência: início da previsão */}
              {forecastRefLabel && (
                <ReferenceLine
                  x={forecastRefLabel}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="5 4"
                  strokeOpacity={0.45}
                  label={{
                    value: 'Previsão →',
                    position: 'insideTopRight',
                    fontSize: 10,
                    fill: 'var(--muted-foreground)',
                    dy: -2,
                  }}
                />
              )}

              {/* Histórico — linha sólida, azul escuro */}
              <Line
                type="monotone"
                dataKey="historical"
                name="Histórico"
                stroke="#16455C"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5, fill: '#16455C', strokeWidth: 0 }}
                connectNulls={false}
              />

              {/* Previsão — linha tracejada, verde */}
              <Line
                type="monotone"
                dataKey="forecast"
                name="Previsão"
                stroke="#3BB5A6"
                strokeWidth={2.5}
                strokeDasharray="7 4"
                dot={false}
                activeDot={{ r: 5, fill: '#3BB5A6', strokeWidth: 0 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
