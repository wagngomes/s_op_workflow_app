'use client'

import { useState, useEffect, useRef } from 'react'
import { X, Zap, BarChart2, Cpu, Settings2, AlertTriangle, CheckCircle2, Clock, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { triggerForecast, getForecastJob, type ForecastJob, type ForecastRunStats } from '@/lib/api'

// ─── Model catalogue ──────────────────────────────────────────────────────────

interface ModelDef { id: string; label: string; desc: string; heavy?: boolean }

const MODEL_GROUPS: { group: string; models: ModelDef[] }[] = [
  {
    group: 'Naives',
    models: [
      { id: 'ConstantNaive',     label: 'Constant Naive',   desc: 'Média global constante — referência base' },
      { id: 'LastValueNaive',    label: 'Last Value Naive',  desc: 'Último valor observado repetido' },
      { id: 'AverageValueNaive', label: 'Average Value',     desc: 'Média histórica simples' },
      { id: 'SeasonalNaive',     label: 'Seasonal Naive',    desc: 'Mesmo período do ano anterior' },
    ],
  },
  {
    group: 'Estatísticos Clássicos',
    models: [
      { id: 'ETS',   label: 'ETS',   desc: 'Suavização exponencial com tendência e sazonalidade' },
      { id: 'ARIMA', label: 'ARIMA', desc: 'Auto-regressivo integrado de médias móveis' },
      { id: 'GLS',   label: 'GLS',   desc: 'Mínimos quadrados generalizados' },
      { id: 'GLM',   label: 'GLM',   desc: 'Regressão linear generalizada' },
      { id: 'Theta', label: 'Theta', desc: 'Método Theta — bom desempenho em séries curtas' },
    ],
  },
  {
    group: 'Estatísticos Avançados',
    models: [
      { id: 'ARDL',               label: 'ARDL',               desc: 'Auto-regressivo com variáveis exógenas' },
      { id: 'DatepartRegression', label: 'Datepart Regression', desc: 'Regressão sobre componentes de data' },
      { id: 'WindowRegression',   label: 'Window Regression',   desc: 'Regressão em janela deslizante' },
      { id: 'UnobservedComponents', label: 'Unobserved Components', desc: 'Decomposição estado-espaço' },
    ],
  },
  {
    group: 'Pesados',
    models: [
      { id: 'FBProphet', label: 'FB Prophet', desc: 'Prophet do Meta — ótima sazonalidade múltipla, porém mais lento', heavy: true },
    ],
  },
]

const PRESETS: Record<string, string[]> = {
  FAST:     ['ConstantNaive', 'LastValueNaive', 'AverageValueNaive', 'SeasonalNaive'],
  BALANCED: ['ConstantNaive', 'LastValueNaive', 'AverageValueNaive', 'SeasonalNaive', 'ETS', 'ARIMA'],
  COMPLETE: ['ConstantNaive', 'LastValueNaive', 'AverageValueNaive', 'SeasonalNaive', 'ETS', 'ARIMA', 'GLM', 'ARDL', 'DatepartRegression'],
}

type Preset = 'FAST' | 'BALANCED' | 'COMPLETE' | 'CUSTOM'

const PRESET_META: { id: Preset; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: 'FAST',     label: 'Rápido',     icon: <Zap size={14} />,      desc: '4 Naives — ideal para testar o pipeline rapidamente' },
  { id: 'BALANCED', label: 'Balanceado', icon: <BarChart2 size={14} />, desc: 'Naives + ETS, ARIMA — boa acurácia, tempo razoável' },
  { id: 'COMPLETE', label: 'Completo',   icon: <Cpu size={14} />,       desc: '+ GLM, ARDL, Datepart — máxima cobertura de modelos' },
  { id: 'CUSTOM',   label: 'Customizar', icon: <Settings2 size={14} />, desc: 'Escolha exatamente quais modelos rodar' },
]

// ─── Props ────────────────────────────────────────────────────────────────────

interface ForecastModalProps {
  scenarioId: string
  onClose: () => void
  onSuccess: (jobId: string) => void
}

// ─── RunStats mini-dashboard ──────────────────────────────────────────────────

function RunStatsPanel({ stats, seconds }: { stats: ForecastRunStats; seconds?: number }) {
  const elapsed = seconds ?? stats.processingSeconds
  const pct = stats.totalItems > 0 ? Math.round((stats.itemsOk / stats.totalItems) * 100) : 0
  return (
    <div className="grid grid-cols-2 gap-3 mt-4">
      {[
        { label: 'Itens calculados', value: `${stats.itemsOk} / ${stats.totalItems}` },
        { label: 'Taxa de sucesso', value: `${pct}%` },
        { label: 'Erros', value: String(stats.itemsFailed) },
        { label: 'Tempo total', value: `${elapsed.toFixed(0)}s` },
        { label: 'Horizonte', value: `${stats.forecastLength} meses` },
        { label: 'AutoTS', value: stats.autotsVersion },
      ].map((s) => (
        <div key={s.label} className="bg-(--muted)/60 rounded-lg px-3 py-2">
          <p className="text-[10px] text-(--muted-foreground) uppercase tracking-wide">{s.label}</p>
          <p className="text-sm font-semibold text-(--foreground) mt-0.5">{s.value}</p>
        </div>
      ))}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ForecastModal({ scenarioId, onClose, onSuccess }: ForecastModalProps) {
  // Form state
  const [preset, setPreset] = useState<Preset>('BALANCED')
  const [selectedModels, setSelectedModels] = useState<string[]>(PRESETS.BALANCED)
  const [forecastLength, setForecastLength] = useState(6)
  const [historyMonths, setHistoryMonths] = useState<number | null>(null)
  const [numValidations, setNumValidations] = useState(2)

  // Submission / polling state
  const [phase, setPhase] = useState<'form' | 'running' | 'done' | 'error'>('form')
  const [jobId, setJobId] = useState<string | null>(null)
  const [job, setJob] = useState<ForecastJob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Stop all timers on unmount
  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current)
    if (timerRef.current) clearInterval(timerRef.current)
  }, [])

  function toggleModel(id: string) {
    setSelectedModels((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id],
    )
  }

  function selectPreset(p: Preset) {
    setPreset(p)
    if (p !== 'CUSTOM') setSelectedModels(PRESETS[p] ?? [])
  }

  function stopTimers() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null }
  }

  async function pollJob(id: string) {
    pollRef.current = setInterval(async () => {
      try {
        const j = await getForecastJob(scenarioId, id)
        setJob(j)
        if (j.status === 'DONE') { stopTimers(); setPhase('done'); onSuccess(id) }
        else if (j.status === 'FAILED') { stopTimers(); setPhase('error'); setError(j.errorMessage ?? 'Falha no processamento.') }
      } catch { /* ignora erros de polling — tenta novamente */ }
    }, 3000)
  }

  async function handleSubmit() {
    if (selectedModels.length === 0) return
    setError(null)
    setPhase('running')
    setElapsed(0)
    timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000)

    try {
      const ref = await triggerForecast(scenarioId, {
        forecastLength,
        historyMonths,
        numValidations,
        modelList: selectedModels,
      })
      setJobId(ref.job_id)
      await pollJob(ref.job_id)
    } catch (err) {
      stopTimers()
      setPhase('error')
      setError(String(err))
    }
  }

  const isRunning = phase === 'running'
  const hasHeavy = selectedModels.includes('FBProphet')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget && !isRunning) onClose() }}
    >
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-xl w-full max-w-xl flex flex-col max-h-[90vh] overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-(--border) shrink-0">
          <h2 className="text-base font-semibold text-(--foreground)">Configurar previsão</h2>
          {!isRunning && (
            <button onClick={onClose} className="p-1 rounded text-(--muted-foreground) hover:text-(--foreground) transition-colors">
              <X size={18} />
            </button>
          )}
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-6">

          {/* ── Estado: rodando ── */}
          {phase === 'running' && (
            <div className="flex flex-col items-center gap-4 py-6 text-center">
              <div className="h-14 w-14 rounded-full bg-(--primary)/10 flex items-center justify-center">
                <Loader2 size={28} className="text-(--primary) animate-spin" />
              </div>
              <div>
                <p className="text-sm font-semibold text-(--foreground)">Calculando previsões…</p>
                <p className="text-xs text-(--muted-foreground) mt-1">
                  {elapsed < 5 ? 'Enviando para a fila…' : `Em processamento — ${elapsed}s`}
                </p>
              </div>
              {jobId && <p className="text-[10px] text-(--muted-foreground) font-mono">Job: {jobId}</p>}
            </div>
          )}

          {/* ── Estado: concluído ── */}
          {phase === 'done' && job && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={22} className="text-green-500 shrink-0" />
                <p className="text-sm font-semibold text-(--foreground)">Previsão concluída!</p>
              </div>
              {job.runStats && <RunStatsPanel stats={job.runStats} seconds={elapsed} />}
            </div>
          )}

          {/* ── Estado: erro ── */}
          {phase === 'error' && (
            <div className="flex items-start gap-3 p-4 rounded-lg border border-red-200 bg-red-50">
              <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-red-800">Falha no processamento</p>
                {error && <p className="text-xs text-red-700 mt-1">{error}</p>}
              </div>
            </div>
          )}

          {/* ── Formulário ── */}
          {phase === 'form' && (
            <>
              {/* Params básicos */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-(--foreground)">Horizonte</label>
                  <select
                    value={forecastLength}
                    onChange={(e) => setForecastLength(Number(e.target.value))}
                    className="w-full text-sm bg-(--muted) border border-(--border) rounded-(--radius) px-2.5 py-1.5 outline-none focus:ring-2 ring-(--primary)/30"
                  >
                    {[3, 6, 12, 18, 24].map((v) => (
                      <option key={v} value={v}>{v} meses</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-(--foreground)">Janela histórico</label>
                  <select
                    value={historyMonths ?? ''}
                    onChange={(e) => setHistoryMonths(e.target.value ? Number(e.target.value) : null)}
                    className="w-full text-sm bg-(--muted) border border-(--border) rounded-(--radius) px-2.5 py-1.5 outline-none focus:ring-2 ring-(--primary)/30"
                  >
                    <option value="">Tudo</option>
                    {[12, 24, 36, 48].map((v) => (
                      <option key={v} value={v}>{v} meses</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-(--foreground)">Validações</label>
                  <select
                    value={numValidations}
                    onChange={(e) => setNumValidations(Number(e.target.value))}
                    className="w-full text-sm bg-(--muted) border border-(--border) rounded-(--radius) px-2.5 py-1.5 outline-none focus:ring-2 ring-(--primary)/30"
                  >
                    {[1, 2, 3].map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preset selector */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-(--foreground)">Conjunto de modelos</p>
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_META.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => selectPreset(p.id)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors',
                        preset === p.id
                          ? 'border-(--primary) bg-(--primary)/8 text-(--primary)'
                          : 'border-(--border) hover:bg-(--muted) text-(--foreground)',
                      )}
                    >
                      <span className="mt-0.5 shrink-0">{p.icon}</span>
                      <div>
                        <p className="text-xs font-semibold leading-tight">{p.label}</p>
                        <p className={cn('text-[10px] leading-tight mt-0.5', preset === p.id ? 'text-(--primary)/70' : 'text-(--muted-foreground)')}>{p.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom model checklist */}
              {preset === 'CUSTOM' && (
                <div className="space-y-3">
                  {MODEL_GROUPS.map((grp) => (
                    <div key={grp.group}>
                      <p className="text-[10px] font-semibold text-(--muted-foreground) uppercase tracking-wide mb-1.5">{grp.group}</p>
                      <div className="space-y-1">
                        {grp.models.map((m) => {
                          const checked = selectedModels.includes(m.id)
                          return (
                            <label
                              key={m.id}
                              className={cn(
                                'flex items-center gap-3 rounded-lg border px-3 py-2 cursor-pointer transition-colors',
                                checked ? 'border-(--primary)/40 bg-(--primary)/6' : 'border-(--border) hover:bg-(--muted)',
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModel(m.id)}
                                className="accent-(--primary) h-3.5 w-3.5 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-(--foreground) leading-tight">{m.label}</p>
                                <p className="text-[10px] text-(--muted-foreground) leading-tight truncate">{m.desc}</p>
                              </div>
                              {m.heavy && (
                                <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 shrink-0">lento</span>
                              )}
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                  {selectedModels.length === 0 && (
                    <p className="text-xs text-red-500">Selecione ao menos um modelo.</p>
                  )}
                </div>
              )}

              {/* Modelos selecionados (presets) */}
              {preset !== 'CUSTOM' && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedModels.map((m) => (
                    <span key={m} className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-(--primary)/10 text-(--primary)">{m}</span>
                  ))}
                </div>
              )}

              {/* Warning pesado */}
              {hasHeavy && (
                <div className="flex items-start gap-2 p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs">
                  <Clock size={14} className="shrink-0 mt-0.5" />
                  <span>FBProphet aumenta significativamente o tempo de processamento.</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-(--border) px-6 py-4 flex justify-end gap-3 shrink-0">
          {(phase === 'form' || phase === 'error') && (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-(--radius) border border-(--border) text-sm font-medium hover:bg-(--muted) transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => { if (phase === 'error') { setPhase('form'); setError(null) } else { void handleSubmit() } }}
                disabled={selectedModels.length === 0}
                className="px-4 py-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                {phase === 'error' ? 'Tentar novamente' : 'Enviar para previsão →'}
              </button>
            </>
          )}
          {phase === 'done' && (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Fechar
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
