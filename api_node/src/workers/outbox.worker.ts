import { prisma } from '../lib/db.js'
import { sendEmail } from '../services/email.service.js'

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Rascunho',
  IMPORTING: 'Importando',
  IMPORTED: 'Importado com sucesso',
  IMPORT_ERROR: 'Erro na importação',
  FORECASTING: 'Calculando previsão',
  FORECASTED: 'Previsão calculada',
  FORECAST_ERROR: 'Erro no cálculo de previsão',
  PENDING_APPROVAL: 'Aguardando aprovação',
  COLLABORATION: 'Em colaboração',
  CONSENSUS: 'Em consenso',
  APPROVED: 'Aprovado',
  PUBLISHED: 'Publicado',
  MEASURING: 'Apurando resultados',
  CLOSED: 'Encerrado',
}

const STAGE_LABEL: Record<string, string> = {
  CREATED: 'Criado',
  IMPORT: 'Importação',
  FORECAST: 'Previsão',
  APPROVAL: 'Aprovação Interna',
  COLLAB: 'Colaboração',
  CONSENSUS: 'Consenso',
  PUBLICATION: 'Publicação',
  MEASUREMENT: 'Apuração',
}

// ─── Email builders ───────────────────────────────────────────────────────────

function buildStatusChangeHtml(scenarioName: string, newStatus: string): string {
  const label = STATUS_LABEL[newStatus] ?? newStatus
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h2 style="color:#16455C;margin-bottom:8px">Atualização de cenário S&OP</h2>
      <p style="color:#374151">O cenário <strong>${scenarioName}</strong> foi atualizado.</p>
      <p style="color:#374151">Novo status: <strong style="color:${newStatus === 'IMPORT_ERROR' ? '#dc2626' : '#16455C'}">${label}</strong></p>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0" />
      <p style="color:#9ca3af;font-size:12px">Você recebeu este email por fazer parte do cenário ${scenarioName} na plataforma S&OP Workflow.</p>
    </div>
  `
}

function buildCalendarReminderHtml(scenarioName: string, stage: string, dueDate: string): string {
  const label = STAGE_LABEL[stage] ?? stage
  const date = new Date(dueDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h2 style="color:#16455C;margin-bottom:8px">Lembrete de prazo — S&OP</h2>
      <p style="color:#374151">O cenário <strong>${scenarioName}</strong> tem um prazo se aproximando.</p>
      <p style="color:#374151">Fase: <strong>${label}</strong></p>
      <p style="color:#374151">Data limite: <strong style="color:#d97706">${date}</strong></p>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0" />
      <p style="color:#9ca3af;font-size:12px">Você recebeu este email por fazer parte do cenário ${scenarioName} na plataforma S&OP Workflow.</p>
    </div>
  `
}

// ─── Processors ──────────────────────────────────────────────────────────────

interface StatusChangePayload { scenarioId: string; newStatus: string }
interface CalendarReminderPayload { scenarioId: string; calendarEventId: string; stage: string; dueDate: string }

async function processStatusChange(entryId: string, rawPayload: unknown): Promise<void> {
  const { scenarioId, newStatus } = rawPayload as StatusChangePayload

  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { name: true, members: { select: { user: { select: { email: true } } } } },
  })
  if (!scenario) return

  const emails = scenario.members.map((m) => m.user.email).filter(Boolean)
  if (emails.length === 0) return

  await sendEmail({
    to: emails,
    subject: `[S&OP] ${scenario.name} — ${STATUS_LABEL[newStatus] ?? newStatus}`,
    html: buildStatusChangeHtml(scenario.name, newStatus),
  })

  await prisma.outbox.update({ where: { id: entryId }, data: { status: 'SENT', sentAt: new Date() } })
}

async function processCalendarReminder(entryId: string, rawPayload: unknown): Promise<void> {
  const { scenarioId, stage, dueDate } = rawPayload as CalendarReminderPayload

  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { name: true, members: { select: { user: { select: { email: true } } } } },
  })
  if (!scenario) return

  const emails = scenario.members.map((m) => m.user.email).filter(Boolean)
  if (emails.length === 0) return

  await sendEmail({
    to: emails,
    subject: `[S&OP] Lembrete: ${scenario.name} — ${STAGE_LABEL[stage] ?? stage}`,
    html: buildCalendarReminderHtml(scenario.name, stage, dueDate),
  })

  await prisma.outbox.update({ where: { id: entryId }, data: { status: 'SENT', sentAt: new Date() } })
}

// ─── Poll loop ────────────────────────────────────────────────────────────────

async function processOne(entryId: string, eventType: string, rawPayload: unknown): Promise<void> {
  if (eventType === 'SCENARIO_STATUS_CHANGED') {
    await processStatusChange(entryId, rawPayload)
  } else if (eventType === 'CALENDAR_REMINDER') {
    await processCalendarReminder(entryId, rawPayload)
  } else {
    console.warn(`[outbox.worker] Unknown eventType "${eventType}" for entry ${entryId} — skipping`)
    await prisma.outbox.update({ where: { id: entryId }, data: { status: 'SENT', sentAt: new Date() } })
  }
}

async function poll(): Promise<void> {
  const entries = await prisma.outbox.findMany({
    where: { status: 'PENDING', errorCount: { lt: 5 } },
    orderBy: { createdAt: 'asc' },
    take: 20,
  })

  for (const entry of entries) {
    try {
      await processOne(entry.id, entry.eventType, entry.payload)
    } catch (err) {
      console.error(`[outbox.worker] Failed to process entry ${entry.id}:`, err)
      const nextCount = entry.errorCount + 1
      await prisma.outbox
        .update({
          where: { id: entry.id },
          data: {
            errorCount: { increment: 1 },
            ...(nextCount >= 5 ? { status: 'FAILED' } : {}),
          },
        })
        .catch(() => {})
    }
  }
}

export function startOutboxWorker(): void {
  void poll()
  setInterval(() => void poll(), 5000)
  console.log('[outbox.worker] Started — polling every 5s')
}
