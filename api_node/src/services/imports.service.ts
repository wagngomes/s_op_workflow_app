import { randomUUID } from 'crypto'
import type { Channel } from 'amqplib'
import { prisma } from '../lib/db.js'
import { publish, QUEUES } from '../lib/queue.js'

export interface CreateImportJobInput {
  scenarioId: string
  fileKey: string
  idempotencyKey: string
  uploadedById: string
}

export async function createImportJob(input: CreateImportJobInput, channel: Channel) {
  const { scenarioId, fileKey, idempotencyKey, uploadedById } = input

  const existing = await prisma.importJob.findUnique({
    where: { scenarioId_idempotencyKey: { scenarioId, idempotencyKey } },
    select: { id: true, status: true },
  })
  if (existing) return existing

  const jobId = randomUUID()

  const currentScenario = await prisma.scenario.findUniqueOrThrow({
    where: { id: scenarioId },
    select: { status: true },
  })

  const [job] = await prisma.$transaction([
    prisma.importJob.create({
      data: {
        id: jobId,
        scenarioId,
        idempotencyKey,
        fileKey,
        status: 'PENDING',
        uploadedById,
      },
      select: { id: true, status: true },
    }),
    prisma.scenario.update({
      where: { id: scenarioId },
      data: { status: 'IMPORTING' },
    }),
    prisma.scenarioStatusLog.create({
      data: {
        id: randomUUID(),
        scenarioId,
        fromStatus: currentScenario.status,
        toStatus: 'IMPORTING',
        changedById: uploadedById,
      },
    }),
    prisma.outbox.create({
      data: {
        id: randomUUID(),
        eventType: 'SCENARIO_STATUS_CHANGED',
        payload: { scenarioId, newStatus: 'IMPORTING' },
        status: 'PENDING',
      },
    }),
  ])

  await publish(channel, QUEUES.IMPORT, {
    scenario_id: scenarioId,
    idempotency_key: idempotencyKey,
    file_key: fileKey,
    uploaded_by: uploadedById,
  })

  return job
}

export async function getImportJobStatus(scenarioId: string, jobId: string) {
  return prisma.importJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      status: true,
      fileKey: true,
      errorMessage: true,
      startedAt: true,
      finishedAt: true,
      createdAt: true,
    },
  })
}
