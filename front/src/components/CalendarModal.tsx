'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  ChevronLeft, ChevronRight, X, Plus, Trash2, Bell,
  Flag, FileText, Calculator, ThumbsUp, MessageSquare,
  Handshake, Globe, Activity,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  listCalendarEvents, createCalendarEvent, deleteCalendarEvent,
  type CalendarEvent, type CreateCalendarEventInput,
} from '@/lib/api'

// ─── Stage config ──────────────────────────────────────────────────────────────

const STAGES = [
  { id: 'CREATED',     label: 'Criado',            icon: Flag,          color: 'bg-gray-400'    },
  { id: 'IMPORT',      label: 'Importação',        icon: FileText,      color: 'bg-blue-500'    },
  { id: 'FORECAST',    label: 'Previsão',          icon: Calculator,    color: 'bg-amber-500'   },
  { id: 'APPROVAL',    label: 'Aprovação Interna', icon: ThumbsUp,      color: 'bg-green-500'   },
  { id: 'COLLAB',      label: 'Colaboração',       icon: MessageSquare, color: 'bg-purple-500'  },
  { id: 'CONSENSUS',   label: 'Consenso',          icon: Handshake,     color: 'bg-violet-600'  },
  { id: 'PUBLICATION', label: 'Publicação',        icon: Globe,         color: 'bg-emerald-500' },
  { id: 'MEASUREMENT', label: 'Apuração',          icon: Activity,      color: 'bg-indigo-500'  },
] as const

type StageId = typeof STAGES[number]['id']

const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<StageId, typeof STAGES[number]>

const DOW_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDateBR(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function startOfMonth(y: number, m: number) { return new Date(y, m, 1) }
function daysInMonth(y: number, m: number) { return new Date(y, m + 1, 0).getDate() }

function buildGrid(y: number, m: number): Array<{ day: number | null; date: string | null }> {
  const firstDow = startOfMonth(y, m).getDay()
  const total = daysInMonth(y, m)
  const cells: Array<{ day: number | null; date: string | null }> = []

  for (let i = 0; i < firstDow; i++) cells.push({ day: null, date: null })
  for (let d = 1; d <= total; d++) {
    const date = new Date(Date.UTC(y, m, d))
    cells.push({ day: d, date: isoDate(date) })
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, date: null })
  return cells
}

// ─── Add event form ───────────────────────────────────────────────────────────

function AddEventForm({
  scenarioId,
  prefilledDate,
  onSaved,
  onCancel,
}: {
  scenarioId: string
  prefilledDate?: string
  onSaved: (ev: CalendarEvent) => void
  onCancel: () => void
}) {
  const [stage, setStage] = useState<StageId>('IMPORT')
  const [dueDate, setDueDate] = useState(prefilledDate ?? isoDate(new Date()))
  const [reminderDaysBefore, setReminderDaysBefore] = useState(3)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    setSaving(true); setError(null)
    try {
      const input: CreateCalendarEventInput = {
        stage,
        dueDate,
        reminderDaysBefore,
        ...(note.trim() ? { note: note.trim() } : {}),
      }
      const ev = await createCalendarEvent(scenarioId, input)
      onSaved(ev)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar')
    } finally { setSaving(false) }
  }

  return (
    <div className="flex flex-col gap-4 p-4 bg-(--muted)/40 rounded-xl border border-(--border)">
      <p className="text-sm font-semibold text-(--foreground)">Novo evento</p>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-(--muted-foreground)">Etapa</label>
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as StageId)}
          className="text-sm border border-(--border) bg-(--background) rounded-(--radius) px-3 py-2 focus:outline-none focus:ring-2 ring-(--primary)/30"
        >
          {STAGES.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-(--muted-foreground)">Data limite</label>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="text-sm border border-(--border) bg-(--background) rounded-(--radius) px-3 py-2 focus:outline-none focus:ring-2 ring-(--primary)/30"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-(--muted-foreground)">Lembrete (dias antes)</label>
        <input
          type="number"
          min={0}
          max={60}
          value={reminderDaysBefore}
          onChange={(e) => setReminderDaysBefore(Number(e.target.value))}
          className="text-sm border border-(--border) bg-(--background) rounded-(--radius) px-3 py-2 focus:outline-none focus:ring-2 ring-(--primary)/30 w-24"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-(--muted-foreground)">Observação (opcional)</label>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex.: prazo para envio ao fornecedor"
          className="text-sm border border-(--border) bg-(--background) rounded-(--radius) px-3 py-2 focus:outline-none focus:ring-2 ring-(--primary)/30"
        />
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-4 py-2 text-sm border border-(--border) rounded-(--radius) hover:bg-(--muted) transition-colors">
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !dueDate}
          className="px-4 py-2 text-sm bg-(--primary) text-(--primary-foreground) rounded-(--radius) hover:opacity-90 disabled:opacity-40 transition-opacity"
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </div>
  )
}

// ─── Event list item ──────────────────────────────────────────────────────────

function EventListItem({
  event,
  onDelete,
}: {
  event: CalendarEvent
  onDelete: (id: string) => void
}) {
  const stage = STAGE_MAP[event.stage as StageId]
  const Icon = stage?.icon ?? Flag
  const color = stage?.color ?? 'bg-gray-400'
  const label = stage?.label ?? event.stage
  const [deleting, setDeleting] = useState(false)

  return (
    <div className="flex items-start gap-3 py-3 border-b border-(--border) last:border-0 group">
      <div className={cn('mt-0.5 h-6 w-6 rounded-full flex items-center justify-center shrink-0', color)}>
        <Icon size={12} className="text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-(--foreground) leading-tight">{label}</p>
        <p className="text-xs text-(--muted-foreground) mt-0.5">{fmtDateBR(event.dueDate)}</p>
        {event.reminderDaysBefore > 0 && (
          <p className="text-[10px] text-(--muted-foreground) mt-0.5 flex items-center gap-1">
            <Bell size={9} />
            {event.reminderDaysBefore} dia{event.reminderDaysBefore !== 1 ? 's' : ''} antes
            {event.reminderSentAt && <span className="text-green-600 ml-1">• enviado</span>}
          </p>
        )}
        {event.note && <p className="text-[10px] text-(--muted-foreground) mt-0.5 italic">{event.note}</p>}
      </div>
      <button
        onClick={async () => { setDeleting(true); onDelete(event.id) }}
        disabled={deleting}
        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-(--muted-foreground) hover:text-red-500 disabled:opacity-30"
        title="Excluir"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}

// ─── Main modal ───────────────────────────────────────────────────────────────

export function CalendarModal({
  scenarioId,
  scenarioName,
  onClose,
}: {
  scenarioId: string
  scenarioName: string
  onClose: () => void
}) {
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try { setEvents(await listCalendarEvents(scenarioId)) }
    finally { setLoading(false) }
  }, [scenarioId])

  useEffect(() => { void load() }, [load])

  function prevMonth() {
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11) }
    else setViewMonth((m) => m - 1)
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0) }
    else setViewMonth((m) => m + 1)
  }

  async function handleDelete(id: string) {
    await deleteCalendarEvent(scenarioId, id).catch(() => {})
    setEvents((prev) => prev.filter((e) => e.id !== id))
  }

  function handleSaved(ev: CalendarEvent) {
    setEvents((prev) => [...prev, ev].sort((a, b) => a.dueDate.localeCompare(b.dueDate)))
    setShowForm(false)
    setSelectedDate(null)
  }

  const grid = buildGrid(viewYear, viewMonth)

  // events indexed by ISO date
  const byDate: Record<string, CalendarEvent[]> = {}
  for (const ev of events) {
    const key = ev.dueDate.slice(0, 10)
    ;(byDate[key] ??= []).push(ev)
  }

  const todayIso = isoDate(new Date())

  // right panel: events in viewed month
  const monthEvents = events.filter((e) => {
    const d = new Date(e.dueDate)
    return d.getUTCFullYear() === viewYear && d.getUTCMonth() === viewMonth
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-(--card) border border-(--border) rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-(--border) shrink-0">
          <div>
            <h2 className="text-base font-semibold text-(--foreground)">Calendário do cenário</h2>
            <p className="text-xs text-(--muted-foreground) mt-0.5">{scenarioName}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setShowForm(true); setSelectedDate(null) }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-(--primary) text-(--primary-foreground) rounded-(--radius) hover:opacity-90 transition-opacity"
            >
              <Plus size={14} />
              Novo evento
            </button>
            <button onClick={onClose} className="p-1.5 rounded text-(--muted-foreground) hover:text-(--foreground) transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">

          {/* Left: calendar grid */}
          <div className="flex-1 flex flex-col p-6 overflow-auto border-r border-(--border)">

            {/* Month nav */}
            <div className="flex items-center justify-between mb-4">
              <button onClick={prevMonth} className="p-1.5 rounded hover:bg-(--muted) transition-colors">
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-semibold text-(--foreground)">
                {MONTHS_PT[viewMonth]} {viewYear}
              </span>
              <button onClick={nextMonth} className="p-1.5 rounded hover:bg-(--muted) transition-colors">
                <ChevronRight size={18} />
              </button>
            </div>

            {/* DOW headers */}
            <div className="grid grid-cols-7 mb-1">
              {DOW_PT.map((d) => (
                <div key={d} className="text-center text-[10px] font-medium text-(--muted-foreground) py-1">{d}</div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-px bg-(--border) rounded-lg overflow-hidden">
              {grid.map((cell, idx) => {
                const dayEvents = cell.date ? (byDate[cell.date] ?? []) : []
                const isToday = cell.date === todayIso
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      if (cell.date) {
                        setSelectedDate(cell.date)
                        setShowForm(true)
                      }
                    }}
                    className={cn(
                      'bg-(--card) min-h-[64px] p-1.5 flex flex-col gap-0.5',
                      cell.day ? 'cursor-pointer hover:bg-(--muted)/60 transition-colors' : 'bg-(--muted)/20',
                    )}
                  >
                    {cell.day && (
                      <span className={cn(
                        'text-xs font-medium leading-none w-6 h-6 flex items-center justify-center rounded-full',
                        isToday
                          ? 'bg-(--primary) text-(--primary-foreground)'
                          : 'text-(--foreground)',
                      )}>
                        {cell.day}
                      </span>
                    )}
                    {dayEvents.slice(0, 3).map((ev) => {
                      const s = STAGE_MAP[ev.stage as StageId]
                      return (
                        <div
                          key={ev.id}
                          className={cn('text-[9px] font-medium text-white rounded px-1 py-0.5 leading-tight truncate', s?.color ?? 'bg-gray-400')}
                        >
                          {s?.label ?? ev.stage}
                        </div>
                      )
                    })}
                    {dayEvents.length > 3 && (
                      <span className="text-[9px] text-(--muted-foreground) px-1">+{dayEvents.length - 3}</span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right: add form or event list */}
          <div className="w-72 shrink-0 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto p-4">
              {showForm ? (
                <AddEventForm
                  scenarioId={scenarioId}
                  prefilledDate={selectedDate ?? undefined}
                  onSaved={handleSaved}
                  onCancel={() => { setShowForm(false); setSelectedDate(null) }}
                />
              ) : (
                <div>
                  <p className="text-xs font-semibold text-(--muted-foreground) uppercase tracking-wide mb-3">
                    {MONTHS_PT[viewMonth]}
                  </p>
                  {loading ? (
                    <p className="text-sm text-(--muted-foreground) text-center py-8">Carregando…</p>
                  ) : monthEvents.length === 0 ? (
                    <p className="text-sm text-(--muted-foreground) text-center py-8">
                      Nenhum evento neste mês.
                    </p>
                  ) : (
                    monthEvents.map((ev) => (
                      <EventListItem key={ev.id} event={ev} onDelete={handleDelete} />
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
