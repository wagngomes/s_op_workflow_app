'use client'

import { use, useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from '@/lib/auth-client'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import {
  ArrowLeft, Upload, BarChart2, Package, Layers, Send,
  CheckCircle2, AlertCircle, Clock, Users, X, TriangleAlert,
  FileText, Calculator, ThumbsUp, MessageSquare, Handshake,
  Globe, Activity, Milestone, Flag, CalendarDays, BrainCircuit,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  getScenarioDetail, getScenarioStats, getScenarioDemand,
  listMessages, sendMessage,
  presignUpload, uploadFileToBucket, createImportJob, getImportJobStatus,
  type ScenarioDetail, type ScenarioStats, type DemandRow, type ScenarioMessage,
  type ImportJobStatus,
} from '@/lib/api'
import { CalendarModal } from '@/components/CalendarModal'
import { ForecastModal } from '@/components/ForecastModal'

// ─── Labels & badges ──────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho', IMPORTING: 'Importando', IMPORTED: 'Importado',
  IMPORT_ERROR: 'Erro na importação', FORECASTING: 'Calculando', FORECASTED: 'Calculado',
  FORECAST_ERROR: 'Erro na previsão',
  PENDING_APPROVAL: 'Aguard. aprovação', COLLABORATION: 'Colaboração',
  CONSENSUS: 'Consenso', APPROVED: 'Aprovado', PUBLISHED: 'Publicado',
  MEASURING: 'Apurando', CLOSED: 'Encerrado',
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  IMPORTING: 'bg-blue-100 text-blue-700',
  IMPORTED: 'bg-emerald-100 text-emerald-700',
  IMPORT_ERROR: 'bg-red-100 text-red-700',
  FORECASTING: 'bg-yellow-100 text-yellow-700',
  FORECASTED: 'bg-emerald-100 text-emerald-700',
  FORECAST_ERROR: 'bg-red-100 text-red-700',
  PENDING_APPROVAL: 'bg-orange-100 text-orange-700',
  COLLABORATION: 'bg-purple-100 text-purple-700',
  CONSENSUS: 'bg-purple-100 text-purple-700',
  APPROVED: 'bg-green-100 text-green-700',
  PUBLISHED: 'bg-green-100 text-green-700',
  MEASURING: 'bg-indigo-100 text-indigo-700',
  CLOSED: 'bg-gray-100 text-gray-500',
}

const ROLE_LABEL: Record<string, string> = {
  CREATOR: 'Criador', ANALYST: 'Analista',
  APPROVER: 'Aprovador', COLLABORATOR: 'Colaborador',
}

const ROLE_BADGE: Record<string, string> = {
  CREATOR: 'bg-blue-50 text-blue-700 border-blue-200',
  ANALYST: 'bg-gray-50 text-gray-700 border-gray-200',
  APPROVER: 'bg-green-50 text-green-700 border-green-200',
  COLLABORATOR: 'bg-purple-50 text-purple-700 border-purple-200',
}

// ─── Workflow stages ───────────────────────────────────────────────────────────

const STAGES = [
  { id: 'CREATED',     label: 'Criado',            icon: Flag,          statuses: ['DRAFT'] },
  { id: 'IMPORT',      label: 'Importação',        icon: FileText,      statuses: ['IMPORTING','IMPORTED','IMPORT_ERROR'] },
  { id: 'FORECAST',    label: 'Previsão',          icon: Calculator,    statuses: ['FORECASTING','FORECASTED','FORECAST_ERROR'] },
  { id: 'APPROVAL',    label: 'Aprovação Interna', icon: ThumbsUp,      statuses: ['PENDING_APPROVAL'] },
  { id: 'COLLAB',      label: 'Colaboração',       icon: MessageSquare, statuses: ['COLLABORATION'] },
  { id: 'CONSENSUS',   label: 'Consenso',          icon: Handshake,     statuses: ['CONSENSUS'] },
  { id: 'PUBLICATION', label: 'Publicação',        icon: Globe,         statuses: ['APPROVED','PUBLISHED'] },
  { id: 'MEASUREMENT', label: 'Apuração',          icon: Activity,      statuses: ['MEASURING','CLOSED'] },
] as const

type StageState = 'done' | 'active' | 'error' | 'pending'

function getStageState(stageStatuses: readonly string[], currentStatus: string): StageState {
  const order = [
    'DRAFT','IMPORTING','IMPORTED','IMPORT_ERROR',
    'FORECASTING','FORECASTED','PENDING_APPROVAL',
    'COLLABORATION','CONSENSUS','APPROVED','PUBLISHED','MEASURING','CLOSED',
  ]
  const currentIdx = order.indexOf(currentStatus)

  if (stageStatuses.includes(currentStatus)) {
    return currentStatus === 'IMPORT_ERROR' || currentStatus === 'FORECAST_ERROR' ? 'error' : 'active'
  }

  const stageIdxes = stageStatuses.map((s) => order.indexOf(s))
  const maxStageIdx = Math.max(...stageIdxes)

  if (currentIdx > maxStageIdx) return 'done'
  return 'pending'
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtMonth(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-')
  const names = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return `${names[parseInt(month ?? '1', 10) - 1]}/${(year ?? '').slice(2)}`
}

function fmtQty(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

function fmtDateShort(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function initials(name: string): string {
  return name.split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase()
}

const PAGE_LIMIT = 50

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="bg-(--card) border border-(--border) rounded-xl p-5 flex items-center gap-4 shadow-sm">
      <div className="h-10 w-10 rounded-lg bg-(--primary)/10 flex items-center justify-center shrink-0 text-(--primary)">
        {icon}
      </div>
      <div>
        <p className="text-xs text-(--muted-foreground) font-medium uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-(--foreground) mt-0.5">
          {typeof value === 'number' ? fmtQty(value) : value}
        </p>
      </div>
    </div>
  )
}

function Avatar({ name, image }: { name: string; image?: string | null }) {
  if (image) {
    return <img src={image} alt={name} className="h-8 w-8 rounded-full object-cover" />
  }
  return (
    <div className="h-8 w-8 rounded-full bg-(--primary)/10 text-(--primary) flex items-center justify-center text-xs font-semibold shrink-0">
      {initials(name)}
    </div>
  )
}

// ─── Import modals ────────────────────────────────────────────────────────────

function ModalOverlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      {children}
    </div>
  )
}

function ConfirmReimportModal({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <ModalOverlay onClose={onCancel}>
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-xl w-full max-w-md p-6 flex flex-col gap-5">
        <div className="flex items-start gap-4">
          <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <TriangleAlert size={20} className="text-amber-600" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-(--foreground)">Substituir importação atual?</h2>
            <p className="text-sm text-(--muted-foreground) mt-1">
              Uma nova importação irá <span className="font-medium text-(--foreground)">apagar todos os dados já importados</span> neste cenário. Esta ação não pode ser desfeita.
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-(--radius) border border-(--border) text-sm font-medium hover:bg-(--muted) transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-(--radius) bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors"
          >
            Sim, continuar
          </button>
        </div>
      </div>
    </ModalOverlay>
  )
}

type ImportStage = 'idle' | 'uploading' | 'queued' | 'running' | 'done' | 'failed'

function ImportModal({
  scenarioId,
  onClose,
  onSuccess,
}: {
  scenarioId: string
  onClose: () => void
  onSuccess: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [stage, setStage] = useState<ImportStage>('idle')
  const [job, setJob] = useState<ImportJobStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function stopPolling() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  useEffect(() => () => stopPolling(), [])

  async function pollStatus(jobId: string) {
    stopPolling()
    pollRef.current = setInterval(async () => {
      try {
        const status = await getImportJobStatus(scenarioId, jobId)
        setJob(status)
        if (status.status === 'DONE') { setStage('done'); stopPolling(); onSuccess() }
        else if (status.status === 'FAILED') { setStage('failed'); setError(status.errorMessage ?? 'Job falhou.'); stopPolling() }
        else if (status.status === 'RUNNING') setStage('running')
      } catch (err) { setError(String(err)); setStage('failed'); stopPolling() }
    }, 1500)
  }

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!file) return
    setError(null); setJob(null); setStage('uploading')
    try {
      const { file_key, presigned_url } = await presignUpload(scenarioId, 'HISTORY', file.name)
      await uploadFileToBucket(presigned_url, file)
      const { job_id } = await createImportJob(scenarioId, file_key, file_key)
      setStage('queued')
      await pollStatus(job_id)
    } catch (err) { setError(String(err)); setStage('failed') }
  }

  const isRunning = stage === 'uploading' || stage === 'queued' || stage === 'running'

  return (
    <ModalOverlay onClose={isRunning ? () => {} : onClose}>
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-xl w-full max-w-lg p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-(--foreground)">Importar histórico de demanda</h2>
          {!isRunning && (
            <button onClick={onClose} className="p-1 rounded text-(--muted-foreground) hover:text-(--foreground) transition-colors">
              <X size={18} />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-(--foreground)">Arquivo CSV</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              disabled={isRunning}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={cn(
                'w-full text-sm text-(--foreground) file:mr-3 file:py-1.5 file:px-3',
                'file:rounded-(--radius) file:border-0 file:text-sm file:font-medium',
                'file:bg-(--primary) file:text-(--primary-foreground) file:cursor-pointer',
                'hover:file:opacity-90 disabled:opacity-50',
              )}
            />
            {file && <p className="text-xs text-(--muted-foreground)">{file.name} — {(file.size / 1024).toFixed(1)} KB</p>}
          </div>

          {stage !== 'idle' && (
            <div className={cn('rounded-(--radius) border p-3 text-sm',
              stage === 'done'   && 'border-green-200 bg-green-50 text-green-800',
              stage === 'failed' && 'border-red-200 bg-red-50 text-red-800',
              isRunning          && 'border-(--border) bg-(--muted)/50 text-(--foreground)',
            )}>
              {stage === 'uploading' && <p>Enviando arquivo…</p>}
              {stage === 'queued'    && <p>Na fila. Aguardando worker…</p>}
              {stage === 'running'   && <p>Processando…</p>}
              {stage === 'done'      && <p className="font-medium">Importação concluída.</p>}
              {stage === 'failed'    && (
                <div className="space-y-1">
                  <p className="font-medium">Falha na importação.</p>
                  {error && <p className="text-xs opacity-80">{error}</p>}
                </div>
              )}
              {job && <p className="text-[10px] text-(--muted-foreground) mt-1">Job: {job.id}</p>}
            </div>
          )}

          <div className="flex justify-end gap-3">
            {!isRunning && stage !== 'done' && (
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-(--radius) border border-(--border) text-sm font-medium hover:bg-(--muted) transition-colors">
                Cancelar
              </button>
            )}
            {stage === 'done' ? (
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) text-sm font-medium hover:opacity-90 transition-opacity">
                Fechar
              </button>
            ) : (
              <button
                type="submit"
                disabled={isRunning || !file}
                className="px-4 py-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                {isRunning ? 'Processando…' : 'Importar'}
              </button>
            )}
          </div>
        </form>
      </div>
    </ModalOverlay>
  )
}

// ─── Workflow component ────────────────────────────────────────────────────────

function WorkflowTracker({
  currentStatus,
  statusLogs,
}: {
  currentStatus: string
  statusLogs: ScenarioDetail['statusLogs']
}) {
  return (
    <div className="bg-(--card) border border-(--border) rounded-xl p-5 shadow-sm overflow-x-auto">
      <div className="flex items-center gap-2 mb-4">
        <Milestone size={15} className="text-(--primary)" />
        <h2 className="text-sm font-semibold text-(--foreground)">Etapas do cenário</h2>
      </div>
      <div className="min-w-160">
        <div className="relative flex items-start justify-between">
          {/* connector line */}
          <div className="absolute top-5 left-0 right-0 h-0.5 bg-(--border)" />
          {(() => {
            const lastActiveIdx = STAGES.reduce<number>((max, stage, i) =>
              getStageState(stage.statuses, currentStatus) !== 'pending' ? i : max, -1)
            const pct = lastActiveIdx >= 0 ? (lastActiveIdx / (STAGES.length - 1)) * 100 : 0
            return pct > 0 ? (
              <div className="absolute top-5 left-0 h-0.5 bg-(--primary) transition-all" style={{ width: `${pct}%` }} />
            ) : null
          })()}

          {STAGES.map((stage) => {
            const state = getStageState(stage.statuses, currentStatus)
            const Icon = stage.icon

            // find latest log entry for this stage
            const log = statusLogs
              .filter((l) => (stage.statuses as readonly string[]).includes(l.toStatus))
              .at(-1)

            return (
              <div key={stage.id} className="relative flex flex-col items-center gap-2 flex-1 min-w-0">
                {/* circle */}
                <div className={cn(
                  'h-10 w-10 rounded-full border-2 flex items-center justify-center z-10 transition-colors shrink-0',
                  state === 'done'    && 'bg-(--primary) border-(--primary) text-white',
                  state === 'active'  && 'bg-(--card) border-(--primary) text-(--primary) shadow-md shadow-(--primary)/20',
                  state === 'error'   && 'bg-red-50 border-red-500 text-red-500',
                  state === 'pending' && 'bg-(--card) border-(--border) text-(--muted-foreground)',
                )}>
                  {state === 'done' ? (
                    <CheckCircle2 size={18} />
                  ) : state === 'error' ? (
                    <AlertCircle size={18} />
                  ) : state === 'active' ? (
                    <Icon size={16} />
                  ) : (
                    <Icon size={16} />
                  )}
                </div>

                {/* label */}
                <p className={cn(
                  'text-xs font-medium text-center leading-tight px-1',
                  state === 'done'    && 'text-(--foreground)',
                  state === 'active'  && 'text-(--primary) font-semibold',
                  state === 'error'   && 'text-red-600',
                  state === 'pending' && 'text-(--muted-foreground)',
                )}>
                  {stage.label}
                </p>

                {/* who + when */}
                {log ? (
                  <div className="text-center">
                    <p className="text-[10px] text-(--foreground) font-medium leading-tight truncate max-w-20">
                      {log.changedBy.name || log.changedBy.email.split('@')[0]}
                    </p>
                    <p className="text-[10px] text-(--muted-foreground) leading-tight">
                      {fmtDateShort(log.changedAt)}
                    </p>
                  </div>
                ) : (
                  <p className="text-[10px] text-(--muted-foreground)">—</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── Chat component ────────────────────────────────────────────────────────────

function ScenarioChat({ scenarioId }: { scenarioId: string }) {
  const { data: session } = useSession()
  const [messages, setMessages] = useState<ScenarioMessage[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  const fetchMessages = useCallback(async () => {
    try {
      const res = await listMessages(scenarioId, 1, 100)
      setMessages(res.data)
    } catch { /* silently ignore */ }
  }, [scenarioId])

  useEffect(() => {
    void fetchMessages()
    const interval = setInterval(() => { void fetchMessages() }, 10_000)
    return () => clearInterval(interval)
  }, [fetchMessages])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  async function handleSend() {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      const msg = await sendMessage(scenarioId, text.trim())
      setMessages((prev) => [...prev, msg])
      setText('')
    } catch { /* silently ignore */ } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col h-full bg-(--card) border border-(--border) rounded-xl shadow-sm overflow-hidden">
      <div className="px-5 py-5 border-b border-(--border) shrink-0 flex items-center gap-2">
        <MessageSquare size={15} className="text-(--primary)" />
        <h2 className="text-sm font-semibold text-(--foreground)">Chat do cenário</h2>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
        {messages.length === 0 ? (
          <p className="text-xs text-(--muted-foreground) text-center py-8">
            Nenhuma mensagem ainda. Seja o primeiro!
          </p>
        ) : (
          messages.map((msg) => {
            const isMe = msg.userId === session?.user.id
            return (
              <div key={msg.id} className={cn('flex gap-2', isMe && 'flex-row-reverse')}>
                <Avatar name={msg.user.name} image={msg.user.image} />
                <div className={cn('max-w-[75%]', isMe && 'items-end flex flex-col')}>
                  <div className={cn(
                    'rounded-2xl px-3 py-2 text-sm leading-snug shadow-sm',
                    isMe
                      ? 'bg-(--primary) text-(--primary-foreground) rounded-tr-sm'
                      : 'bg-(--muted) text-(--foreground) rounded-tl-sm',
                  )}>
                    {msg.content}
                  </div>
                  <p className="text-[10px] text-(--muted-foreground) mt-0.5 px-1">
                    {!isMe && <span className="font-medium">{msg.user.name.split(' ')[0]} · </span>}
                    {fmtTime(msg.createdAt)}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="border-t border-(--border) p-3 shrink-0">
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend() } }}
            placeholder="Escreva uma mensagem…"
            className="flex-1 text-sm bg-(--muted) rounded-xl px-3 py-2 outline-none placeholder:text-(--muted-foreground) focus:ring-2 ring-(--primary)/30 transition-shadow"
          />
          <button
            onClick={() => void handleSend()}
            disabled={!text.trim() || sending}
            className="h-9 w-9 flex items-center justify-center rounded-xl bg-(--primary) text-(--primary-foreground) hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function ScenarioDetailPage({
  params,
}: {
  params: Promise<{ scenarioId: string }>
}) {
  const { scenarioId } = use(params)
  const router = useRouter()

  const [scenario, setScenario] = useState<ScenarioDetail | null>(null)
  const [stats, setStats] = useState<ScenarioStats | null>(null)
  const [rows, setRows] = useState<DemandRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [itemFilter, setItemFilter] = useState('')
  const [itemFilterInput, setItemFilterInput] = useState('')
  const [loadingHeader, setLoadingHeader] = useState(true)
  const [loadingStats, setLoadingStats] = useState(true)
  const [loadingTable, setLoadingTable] = useState(true)
  const [mounted, setMounted] = useState(false)
  const [importModal, setImportModal] = useState<'none' | 'warn' | 'upload'>('none')
  const [showCalendar, setShowCalendar] = useState(false)
  const [showForecast, setShowForecast] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    void getScenarioDetail(scenarioId)
      .then(setScenario)
      .finally(() => setLoadingHeader(false))

    void getScenarioStats(scenarioId)
      .then(setStats)
      .finally(() => setLoadingStats(false))
  }, [scenarioId])

  useEffect(() => {
    setLoadingTable(true)
    void getScenarioDemand(scenarioId, page, PAGE_LIMIT, itemFilter || undefined)
      .then((res) => { setRows(res.data); setTotal(res.total) })
      .finally(() => setLoadingTable(false))
  }, [scenarioId, page, itemFilter])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT))
  const hasData = stats ? stats.totalRows > 0 : false

  function applyFilter() {
    setItemFilter(itemFilterInput.trim())
    setPage(1)
  }

  function clearFilter() {
    setItemFilterInput('')
    setItemFilter('')
    setPage(1)
  }

  function handleImportClick() {
    setImportModal(hasData ? 'warn' : 'upload')
  }

  function handleImportSuccess() {
    setImportModal('none')
    void getScenarioDetail(scenarioId).then(setScenario)
    void getScenarioStats(scenarioId).then(setStats)
    setPage(1)
    setItemFilter('')
    setItemFilterInput('')
  }

  return (
    <div className="px-6 py-8 max-w-[1600px] mx-auto flex flex-col gap-6">

      {/* ── Header do cenário — largura total, acima do grid ── */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/')}
            className="p-1.5 rounded-(--radius) text-(--muted-foreground) hover:text-(--foreground) hover:bg-(--muted) transition-colors"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            {loadingHeader ? (
              <div className="h-6 w-48 bg-(--muted) rounded animate-pulse" />
            ) : (
              <div className="flex items-center gap-3">
                <h1 className="text-xl font-semibold text-(--foreground)">
                  {scenario?.name ?? 'Cenário'}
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
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowCalendar(true)}
            className="flex items-center gap-2 rounded-(--radius) border border-(--border) bg-(--card) text-(--foreground) px-4 py-2 text-sm font-medium hover:bg-(--muted) transition-colors"
          >
            <CalendarDays size={15} />
            Calendário
          </button>
          {scenario && ['FORECASTED','PENDING_APPROVAL','COLLABORATION','CONSENSUS','APPROVED','PUBLISHED','MEASURING','CLOSED'].includes(scenario.status) && (
            <button
              onClick={() => router.push(`/scenarios/${scenarioId}/forecast`)}
              className="flex items-center gap-2 rounded-(--radius) border border-(--border) bg-(--card) text-(--foreground) px-4 py-2 text-sm font-medium hover:bg-(--muted) transition-colors"
            >
              <BrainCircuit size={15} />
              Ver previsão
            </button>
          )}
          {hasData && scenario && ['DRAFT','IMPORTING','IMPORTED','IMPORT_ERROR','FORECASTING','FORECASTED','FORECAST_ERROR'].includes(scenario.status) && (
            <button
              onClick={() => setShowForecast(true)}
              className="flex items-center gap-2 rounded-(--radius) border border-(--border) bg-(--card) text-(--foreground) px-4 py-2 text-sm font-medium hover:bg-(--muted) transition-colors"
            >
              <BrainCircuit size={15} />
              {scenario.status === 'FORECASTED' || scenario.status === 'FORECAST_ERROR' ? 'Recalcular' : 'Previsão'}
            </button>
          )}
          <button
            onClick={handleImportClick}
            className="flex items-center gap-2 rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <Upload size={15} />
            Importar dados
          </button>
        </div>
      </div>

      {/* ── Workflow | Chat — grid 2 colunas, ambos iniciam na mesma linha ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-stretch">

        {/* Coluna esquerda: workflow + equipe */}
        <div className="flex flex-col gap-4">
          {scenario && (
            <WorkflowTracker currentStatus={scenario.status} statusLogs={scenario.statusLogs} />
          )}

          {scenario && scenario.members.length > 0 && (
            <div className="bg-(--card) border border-(--border) rounded-xl p-5 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Users size={15} className="text-(--primary)" />
                <h2 className="text-sm font-semibold text-(--foreground)">Equipe do cenário</h2>
              </div>
              <div className="flex flex-wrap gap-3">
                {scenario.members.map((m) => (
                  <div key={m.user.id} className="flex items-center gap-2 bg-(--muted)/50 border border-(--border) rounded-xl px-3 py-2">
                    <Avatar name={m.user.name} image={m.user.image} />
                    <div>
                      <p className="text-sm font-medium text-(--foreground) leading-tight">{m.user.name || m.user.email}</p>
                      <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded border', ROLE_BADGE[m.role] ?? 'bg-gray-50 text-gray-600 border-gray-200')}>
                        {ROLE_LABEL[m.role] ?? m.role}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Coluna direita: chat — começa na mesma linha que o workflow */}
        <div className="h-full min-h-64">
          <ScenarioChat scenarioId={scenarioId} />
        </div>
      </div>

      {/* ── Bloco inferior: largura total ── */}

      {/* Charts + Stats */}
      <div className="flex flex-col gap-4">
        {loadingStats && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 bg-(--muted) rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {!loadingStats && !hasData && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard icon={<BarChart2 size={20} />} label="Total de linhas" value={stats?.totalRows ?? 0} />
            <StatCard icon={<Package size={20} />} label="Itens únicos" value={stats?.uniqueItems ?? 0} />
            <StatCard icon={<Layers size={20} />} label="CDs distintos" value={stats?.uniqueCDs ?? 0} />
          </div>
        )}

        {hasData && mounted && stats && (() => {
          const monthData = stats.byMonth.map((r) => ({ ...r, label: fmtMonth(r.month) }))
          return (
            <>
              {/* Mês — largura total */}
              <div className="bg-(--card) border border-(--border) rounded-xl p-5 shadow-sm">
                <h2 className="text-sm font-semibold text-(--foreground) mb-4">Quantidade por mês</h2>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={monthData} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v) => fmtQty(Number(v))} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} width={60} />
                    <Tooltip
                      formatter={(v) => [fmtQty(Number(v ?? 0)), 'Qtd']}
                      contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                    />
                    <Bar dataKey="total" fill="#16455C" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* BU chart (2/3) + stat cards (1/3) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-(--card) border border-(--border) rounded-xl p-5 shadow-sm">
                  <h2 className="text-sm font-semibold text-(--foreground) mb-4">Quantidade por BU</h2>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={stats.byBU} margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="bu" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => fmtQty(Number(v))} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} width={60} />
                      <Tooltip
                        formatter={(v) => [fmtQty(Number(v ?? 0)), 'Qtd']}
                        contentStyle={{ borderRadius: '8px', border: '1px solid var(--border)', fontSize: '12px' }}
                      />
                      <Bar dataKey="total" fill="#7FD9CD" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-col gap-4 justify-center">
                  <StatCard icon={<BarChart2 size={20} />} label="Total de linhas" value={stats.totalRows} />
                  <StatCard icon={<Package size={20} />} label="Itens únicos" value={stats.uniqueItems} />
                  <StatCard icon={<Layers size={20} />} label="CDs distintos" value={stats.uniqueCDs} />
                </div>
              </div>
            </>
          )
        })()}
      </div>

      {/* Demand table — largura total */}
      <div className="bg-(--card) border border-(--border) rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-(--border) flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-(--foreground)">Dados importados</h2>
            {total > 0 && <span className="text-xs text-(--muted-foreground)">{fmtQty(total)} linhas</span>}
          </div>
          <div className="flex items-center gap-2">
            <input
              value={itemFilterInput}
              onChange={(e) => setItemFilterInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') applyFilter() }}
              placeholder="Filtrar por código…"
              className="text-sm bg-(--muted) border border-(--border) rounded-(--radius) px-3 py-1.5 outline-none placeholder:text-(--muted-foreground) focus:ring-2 ring-(--primary)/30 transition-shadow w-44"
            />
            <button
              onClick={applyFilter}
              className="px-3 py-1.5 rounded-(--radius) bg-(--primary) text-(--primary-foreground) text-xs font-medium hover:opacity-90 transition-opacity"
            >
              Filtrar
            </button>
            {itemFilter && (
              <button
                onClick={clearFilter}
                className="px-3 py-1.5 rounded-(--radius) border border-(--border) text-xs hover:bg-(--muted) transition-colors"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-(--border)">
                {['BU', 'Divisão', 'CD', 'Código do item', 'Mês', 'Ano', 'Quantidade'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-(--muted-foreground) uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingTable ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-(--muted-foreground) text-sm">
                    <Clock size={16} className="inline mr-2 animate-spin" />
                    Carregando…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-(--muted-foreground) text-sm">
                    {itemFilter ? `Nenhum resultado para "${itemFilter}".` : 'Nenhum dado importado para este cenário.'}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-b border-(--border) last:border-0 hover:bg-(--muted)/50 transition-colors">
                    <td className="px-4 py-2.5 text-(--foreground)">{r.businessUnit}</td>
                    <td className="px-4 py-2.5 text-(--foreground)">{r.divisao}</td>
                    <td className="px-4 py-2.5 text-(--foreground)">{r.centro}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-(--foreground)">{r.itemCode}</td>
                    <td className="px-4 py-2.5 text-(--muted-foreground)">{String(r.mes).padStart(2, '0')}</td>
                    <td className="px-4 py-2.5 text-(--muted-foreground)">{r.ano}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-(--foreground)">{fmtQty(r.quantity)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {total > PAGE_LIMIT && (
          <div className="border-t border-(--border) px-5 py-3 flex items-center justify-between text-sm text-(--muted-foreground)">
            <span>{(page - 1) * PAGE_LIMIT + 1}–{Math.min(page * PAGE_LIMIT, total)} de {fmtQty(total)}</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage((p) => p - 1)} disabled={page === 1} className="px-3 py-1 rounded-(--radius) border border-(--border) text-xs hover:bg-(--muted) disabled:opacity-40 transition-colors">
                ← Anterior
              </button>
              <span className="text-xs">{page} / {totalPages}</span>
              <button onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages} className="px-3 py-1 rounded-(--radius) border border-(--border) text-xs hover:bg-(--muted) disabled:opacity-40 transition-colors">
                Próxima →
              </button>
            </div>
          </div>
        )}
      </div>

      {importModal === 'warn' && (
        <ConfirmReimportModal
          onCancel={() => setImportModal('none')}
          onConfirm={() => setImportModal('upload')}
        />
      )}

      {importModal === 'upload' && (
        <ImportModal
          scenarioId={scenarioId}
          onClose={() => setImportModal('none')}
          onSuccess={handleImportSuccess}
        />
      )}

      {showCalendar && scenario && (
        <CalendarModal
          scenarioId={scenarioId}
          scenarioName={scenario.name}
          onClose={() => setShowCalendar(false)}
        />
      )}

      {showForecast && (
        <ForecastModal
          scenarioId={scenarioId}
          onClose={() => setShowForecast(false)}
          onSuccess={() => {
            setShowForecast(false)
            void getScenarioDetail(scenarioId).then(setScenario)
          }}
        />
      )}
    </div>
  )
}
