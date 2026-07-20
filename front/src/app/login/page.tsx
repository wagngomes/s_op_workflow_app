'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn, signUp } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type Tab = 'login' | 'register'

// Monthly demand data: 8 historical + 4 forecast
const HIST = [62, 45, 71, 83, 55, 78, 90, 67]
const FORE = [72, 85, 93, 88]
const ALL_BARS = [...HIST, ...FORE]
const MAX_VAL = Math.max(...ALL_BARS)
const MONTHS = ['Ago', 'Set', 'Out', 'Nov', 'Dez', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul']

const CYCLE_STEPS = [
  { label: 'Histórico', active: true },
  { label: 'Previsão', active: true },
  { label: 'Aprovação', active: false },
  { label: 'Consenso', active: false },
  { label: 'Publicado', active: false },
]

export default function LoginPage() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (tab === 'login') {
        const res = await signIn.email({ email, password })
        if (res.error) throw new Error(res.error.message ?? 'Credenciais inválidas')
      } else {
        const res = await signUp.email({ email, password, name })
        if (res.error) throw new Error(res.error.message ?? 'Erro ao criar conta')
      }
      router.push('/')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex">

      {/* ── Painel esquerdo — visual S&OP ──────────────────────────────── */}
      <div
        className="hidden lg:flex flex-col flex-1 relative overflow-hidden"
        style={{ background: 'linear-gradient(150deg, #16455C 0%, #1a5470 55%, #122f40 100%)' }}
      >
        {/* Blobs decorativos */}
        <div className="absolute -top-40 -left-40 w-[28rem] h-[28rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(127,217,205,0.12) 0%, transparent 70%)' }} />
        <div className="absolute -bottom-48 -right-32 w-[32rem] h-[32rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(127,217,205,0.08) 0%, transparent 70%)' }} />

        <div className="relative z-10 flex flex-col h-full p-12 gap-10">

          {/* Logo */}
          <div>
            <p className="text-2xl font-bold text-white tracking-tight">S&OP Workflow</p>
            <p className="text-sm mt-0.5" style={{ color: 'rgba(127,217,205,0.75)' }}>
              Plataforma de planejamento de demanda
            </p>
          </div>

          {/* Ciclo S&OP */}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] mb-3"
              style={{ color: 'rgba(255,255,255,0.35)' }}>
              Ciclo Mensal S&OP
            </p>
            <div className="flex items-center gap-0">
              {CYCLE_STEPS.map((step, i) => (
                <div key={step.label} className="flex items-center">
                  <div className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all',
                    step.active
                      ? 'text-[#16455C]'
                      : 'border text-white/40',
                  )}
                    style={step.active ? { background: '#7FD9CD' } : { borderColor: 'rgba(255,255,255,0.15)' }}
                  >
                    <span className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      step.active ? 'bg-[#16455C]/50' : 'bg-white/20',
                    )} />
                    {step.label}
                  </div>
                  {i < CYCLE_STEPS.length - 1 && (
                    <div className="w-5 h-px mx-1" style={{ background: 'rgba(255,255,255,0.15)' }} />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Gráfico de previsão */}
          <div className="flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] mb-3"
              style={{ color: 'rgba(255,255,255,0.35)' }}>
              Demanda Prevista — Jul/2026
            </p>

            <ForecastChart />

            {/* Labels de meses */}
            <div className="flex justify-between mt-1.5 px-1">
              {MONTHS.map((m, i) => (
                <span key={i} className="text-[9px]"
                  style={{ color: i >= HIST.length ? 'rgba(127,217,205,0.6)' : 'rgba(255,255,255,0.3)' }}>
                  {m}
                </span>
              ))}
            </div>

            {/* Legenda */}
            <div className="flex gap-5 mt-3">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: 'rgba(255,255,255,0.3)' }} />
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>Realizado</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-sm" style={{ background: 'rgba(127,217,205,0.6)' }} />
                <span className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>Previsão</span>
              </div>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'MAPE Médio', value: '8,4%', sub: '↓ 1.2pp vs ciclo ant.' },
              { label: 'SKUs Ativos', value: '2.847', sub: '+124 este ciclo' },
              { label: 'CDs Cobertos', value: '12', sub: '4 regiões' },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl p-4"
                style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)' }}>
                <p className="text-[10px] font-medium mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>{kpi.label}</p>
                <p className="text-xl font-bold text-white leading-none">{kpi.value}</p>
                <p className="text-[10px] mt-1.5" style={{ color: 'rgba(127,217,205,0.7)' }}>{kpi.sub}</p>
              </div>
            ))}
          </div>

          <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.2)' }}>
            © 2026 S&OP Workflow · Todos os direitos reservados.
          </p>
        </div>
      </div>

      {/* ── Painel direito — formulário ─────────────────────────────────── */}
      <div className="flex flex-1 items-center justify-center bg-(--muted) px-6 py-12">
        <div className="w-full max-w-md">

          {/* Mobile-only logo */}
          <div className="text-center mb-8 lg:hidden">
            <h1 className="text-2xl font-bold text-(--primary)">S&OP Workflow</h1>
            <p className="mt-1 text-sm text-(--muted-foreground)">Plataforma de planejamento de demanda</p>
          </div>

          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius)] p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-[var(--foreground)]">
                {tab === 'login' ? 'Bem-vindo de volta' : 'Criar sua conta'}
              </h2>
              <p className="text-sm text-(--muted-foreground) mt-1">
                {tab === 'login'
                  ? 'Entre para acessar sua plataforma S&OP'
                  : 'Comece a gerenciar seu ciclo de demanda'}
              </p>
            </div>

            {/* Tabs */}
            <div className="flex rounded-[var(--radius)] bg-(--muted) p-1 mb-6">
              {(['login', 'register'] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setTab(t); setError(null) }}
                  className={cn(
                    'flex-1 py-1.5 text-sm font-medium rounded-[calc(var(--radius)-2px)] transition-colors',
                    tab === t
                      ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm'
                      : 'text-(--muted-foreground) hover:text-(--foreground)',
                  )}
                >
                  {t === 'login' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === 'register' && (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-[var(--foreground)]">Nome completo</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome completo"
                    className={inputCls}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[var(--foreground)]">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com"
                  className={inputCls}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-[var(--foreground)]">Senha</label>
                  {tab === 'login' && (
                    <span className="text-xs text-(--muted-foreground)">Mín. 8 caracteres</span>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputCls}
                />
              </div>

              {error && (
                <div className="rounded-[var(--radius)] bg-red-50 border border-red-200 px-3 py-2">
                  <p className="text-sm text-[var(--destructive)]">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-[var(--radius)] bg-[var(--primary)] text-[var(--primary-foreground)] py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading ? 'Aguarde…' : tab === 'login' ? 'Entrar na plataforma' : 'Criar conta'}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-(--muted-foreground) mt-6">
            Ao continuar, você concorda com os termos de uso da plataforma.
          </p>
        </div>
      </div>

    </div>
  )
}

function ForecastChart() {
  const chartH = 120
  const barW = 18
  const gap = 7
  const padX = 4
  const totalW = ALL_BARS.length * barW + (ALL_BARS.length - 1) * gap + padX * 2

  // Bar tops (y from top of chart)
  const barTops = ALL_BARS.map((v) => chartH - (v / MAX_VAL) * chartH * 0.9)

  // Historical line points only
  const histPoints = HIST.map((_, i) => {
    const cx = padX + i * (barW + gap) + barW / 2
    return `${cx},${barTops[i]}`
  }).join(' ')

  // Forecast line points (from last hist bar to end)
  const forePoints = ALL_BARS.slice(HIST.length - 1).map((_, i) => {
    const idx = HIST.length - 1 + i
    const cx = padX + idx * (barW + gap) + barW / 2
    return `${cx},${barTops[idx]}`
  }).join(' ')

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${totalW} ${chartH + 4}`}
      preserveAspectRatio="xMidYMid meet"
      className="overflow-visible"
    >
      {/* Grid lines */}
      {[0.25, 0.5, 0.75, 1].map((pct) => (
        <line
          key={pct}
          x1={0} y1={chartH - chartH * 0.9 * pct}
          x2={totalW} y2={chartH - chartH * 0.9 * pct}
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="1"
        />
      ))}

      {/* Bars */}
      {ALL_BARS.map((v, i) => {
        const x = padX + i * (barW + gap)
        const barH = (v / MAX_VAL) * chartH * 0.9
        const isFore = i >= HIST.length
        return (
          <rect
            key={i}
            x={x} y={chartH - barH}
            width={barW} height={barH}
            rx="3"
            fill={isFore ? 'rgba(127,217,205,0.55)' : 'rgba(255,255,255,0.25)'}
          />
        )
      })}

      {/* Historical trend line */}
      <polyline
        points={histPoints}
        fill="none"
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Forecast trend line (dashed) */}
      <polyline
        points={forePoints}
        fill="none"
        stroke="rgba(127,217,205,0.9)"
        strokeWidth="1.5"
        strokeDasharray="5 3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Dots on line */}
      {ALL_BARS.map((_, i) => {
        const cx = padX + i * (barW + gap) + barW / 2
        const isFore = i >= HIST.length
        return (
          <circle
            key={i}
            cx={cx} cy={barTops[i]}
            r="2.5"
            fill={isFore ? '#7FD9CD' : 'white'}
            opacity={0.8}
          />
        )
      })}
    </svg>
  )
}

const inputCls =
  'w-full rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-(--muted-foreground) focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:ring-offset-1 transition-shadow'
