import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import type { Channel } from 'amqplib'
import { getSession } from '../lib/auth.js'
import { createImportJob, getImportJobStatus } from '../services/imports.service.js'

const createImportSchema = z.object({
  file_key: z.string().min(1),
  idempotency_key: z.string().min(1),
})

export function makeImportsController(channel: Channel) {
  return {
    async create(
      request: FastifyRequest<{ Params: { scenarioId: string } }>,
      reply: FastifyReply,
    ) {
      const session = await getSession(request)
      if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

      const body = createImportSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

      const job = await createImportJob(
        {
          scenarioId: request.params.scenarioId,
          fileKey: body.data.file_key,
          idempotencyKey: body.data.idempotency_key,
          uploadedById: session.user.id,
        },
        channel,
      )

      return reply.status(202).send({ job_id: job.id, status: job.status })
    },

    async getStatus(
      request: FastifyRequest<{ Params: { scenarioId: string; jobId: string } }>,
      reply: FastifyReply,
    ) {
      const job = await getImportJobStatus(request.params.scenarioId, request.params.jobId)
      if (!job) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Job not found' })
      return reply.status(200).send(job)
    },
  }
}
