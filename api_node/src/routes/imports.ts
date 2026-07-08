import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { randomUUID } from 'crypto'
import { prisma } from '../lib/db.js'
import { publish, QUEUES } from '../lib/queue.js'
import type { Channel } from 'amqplib'

const createImportSchema = z.object({
  file_key: z.string().min(1),
  idempotency_key: z.string().min(1),
})

// Factory — channel captured in closure, avoiding Fastify plugin options typing issues
export function makeImportsRoutes(channel: Channel) {
  return async function importsRoutes(app: FastifyInstance): Promise<void> {
    // POST /scenarios/:scenarioId/imports
    // Cria import_job, publica na fila e responde 202
    app.post<{ Params: { scenarioId: string } }>(
      '/scenarios/:scenarioId/imports',
      async (request, reply) => {
        const body = createImportSchema.safeParse(request.body)
        if (!body.success) {
          return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })
        }

        const { file_key, idempotency_key } = body.data
        const scenarioId = request.params.scenarioId

        // Idempotência: retorna o job existente se já foi criado
        const existingJob = await prisma.importJob.findUnique({
          where: { scenarioId_idempotencyKey: { scenarioId, idempotencyKey: idempotency_key } },
          select: { id: true, status: true },
        })

        if (existingJob) {
          return reply.status(202).send({ job_id: existingJob.id, status: existingJob.status })
        }

        const job = await prisma.importJob.create({
          data: {
            id: randomUUID(),
            scenarioId,
            idempotencyKey: idempotency_key,
            fileKey: file_key,
            status: 'PENDING',
            uploadedById: 'system', // auth chega na Etapa 5
          },
          select: { id: true, status: true },
        })

        // Publica na fila (claim-check: só a referência, não o arquivo)
        await publish(channel, QUEUES.IMPORT, {
          scenario_id: scenarioId,
          idempotency_key,
          file_key,
          uploaded_by: 'system',
        })

        return reply.status(202).send({ job_id: job.id, status: job.status })
      },
    )

    // GET /scenarios/:scenarioId/imports/:jobId
    // Polling de status — front chama até status ser DONE ou FAILED
    app.get<{ Params: { scenarioId: string; jobId: string } }>(
      '/scenarios/:scenarioId/imports/:jobId',
      async (request, reply) => {
        const job = await prisma.importJob.findUnique({
          where: { id: request.params.jobId },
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

        if (!job) {
          return reply.status(404).send({ error: 'NOT_FOUND', message: 'Job not found' })
        }

        return reply.status(200).send(job)
      },
    )
  }
}
