import type { Channel, ConsumeMessage } from 'amqplib'
import { prisma } from '../lib/db.js'
import { QUEUES } from '../lib/queue.js'

interface ImportJobMessage {
  scenario_id: string
  idempotency_key: string
  file_key: string
  uploaded_by: string
}

export async function startImportConsumer(channel: Channel): Promise<void> {
  // prefetch=1: processa uma mensagem por vez, backpressure natural
  await channel.prefetch(1)

  channel.consume(QUEUES.IMPORT, async (msg: ConsumeMessage | null) => {
    if (!msg) return

    let payload: ImportJobMessage
    try {
      payload = JSON.parse(msg.content.toString()) as ImportJobMessage
    } catch {
      // JSON inválido → descarta direto para DLQ sem retry
      channel.nack(msg, false, false)
      return
    }

    console.log(`[import.consumer] Received job for scenario ${payload.scenario_id}`)

    // SELECT FOR UPDATE SKIP LOCKED — garante que dois workers não processem o mesmo job
    const rows = await prisma.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM import_jobs
      WHERE scenario_id = ${payload.scenario_id}::uuid
        AND idempotency_key = ${payload.idempotency_key}
      FOR UPDATE SKIP LOCKED
    `

    if (rows.length === 0) {
      // Job não encontrado ou já travado por outro worker — ack e ignora
      console.log(`[import.consumer] Job locked or not found, skipping.`)
      channel.ack(msg)
      return
    }

    const job = rows[0]!

    if (job.status !== 'PENDING') {
      // Já foi processado — ack idempotente
      console.log(`[import.consumer] Job ${job.id} already ${job.status}, acking.`)
      channel.ack(msg)
      return
    }

    try {
      await prisma.importJob.update({
        where: { id: job.id },
        data: { status: 'RUNNING', startedAt: new Date() },
      })

      console.log(`[import.consumer] Processing file: ${payload.file_key}`)

      // TODO (Etapa 3): stream parse, validação, COPY atômico
      await new Promise((r) => setTimeout(r, 500)) // simula I/O

      await prisma.importJob.update({
        where: { id: job.id },
        data: { status: 'DONE', finishedAt: new Date() },
      })

      console.log(`[import.consumer] Job ${job.id} completed.`)
      channel.ack(msg)
    } catch (err) {
      console.error(`[import.consumer] Job ${job.id} failed:`, err)

      await prisma.importJob
        .update({
          where: { id: job.id },
          data: { status: 'FAILED', errorMessage: String(err), finishedAt: new Date() },
        })
        .catch(() => {})

      // nack sem requeue → vai para DLQ
      channel.nack(msg, false, false)
    }
  })

  console.log(`[import.consumer] Listening on queue "${QUEUES.IMPORT}"`)
}
