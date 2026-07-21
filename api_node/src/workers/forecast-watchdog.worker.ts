import type { Channel } from 'amqplib'
import { prisma } from '../lib/db.js'
import { publish, QUEUES } from '../lib/queue.js'

// Job RUNNING sem atualização por mais de 30 min → provavelmente crashou
const RUNNING_TIMEOUT_MS = 30 * 60 * 1000

// Job PENDING por mais de 3 min → publish provavelmente falhou após o commit
const PENDING_ORPHAN_MS = 3 * 60 * 1000

function buildQueueMessage(job: {
  id: string
  scenarioId: string
  idempotencyKey: string
  historyFileKey: string | null
  params: unknown
  triggeredById: string
}) {
  return {
    job_id: job.id,
    scenario_id: job.scenarioId,
    idempotency_key: job.idempotencyKey,
    triggered_by: job.triggeredById,
    file_key: job.historyFileKey ?? '',
    params: job.params,
  }
}

async function tick(channel: Channel): Promise<void> {
  // ── Gap 1: RUNNING travados (worker crashou antes do ack) ─────────────────
  const runningCutoff = new Date(Date.now() - RUNNING_TIMEOUT_MS)
  const stuckRunning = await prisma.forecastJob.findMany({
    where: { status: 'RUNNING', startedAt: { lt: runningCutoff } },
    select: {
      id: true, scenarioId: true, idempotencyKey: true,
      historyFileKey: true, params: true, triggeredById: true,
    },
  })

  for (const job of stuckRunning) {
    await prisma.forecastJob.update({
      where: { id: job.id },
      data: { status: 'PENDING', startedAt: null },
    })
    await publish(channel, QUEUES.FORECAST, buildQueueMessage(job))
    console.log(`[forecast-watchdog] Reset job RUNNING→PENDING id=${job.id} (travado > 30min)`)
  }

  // ── Gap 2: PENDING órfãos (publish falhou após o commit do Postgres) ──────
  const pendingCutoff = new Date(Date.now() - PENDING_ORPHAN_MS)
  const orphanPending = await prisma.forecastJob.findMany({
    where: { status: 'PENDING', createdAt: { lt: pendingCutoff } },
    select: {
      id: true, scenarioId: true, idempotencyKey: true,
      historyFileKey: true, params: true, triggeredById: true,
    },
  })

  for (const job of orphanPending) {
    await publish(channel, QUEUES.FORECAST, buildQueueMessage(job))
    console.log(`[forecast-watchdog] Republicou job PENDING id=${job.id} (órfão > 3min)`)
  }
}

export function startForecastWatchdog(channel: Channel): void {
  void tick(channel)
  setInterval(() => void tick(channel), 5 * 60 * 1000) // a cada 5 min
  console.log('[forecast-watchdog] Started — verificando a cada 5min')
}
