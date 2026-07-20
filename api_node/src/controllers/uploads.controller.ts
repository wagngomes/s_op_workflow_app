import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { generatePresignedUrl } from '../services/uploads.service.js'

const presignBodySchema = z.object({
  upload_type: z.enum(['HISTORY', 'REGRESSORS', 'COLLABORATION', 'CONSENSUS', 'ACTUAL']),
  filename: z.string().min(1),
})

export async function presignController(
  request: FastifyRequest<{ Params: { scenarioId: string } }>,
  reply: FastifyReply,
) {
  const body = presignBodySchema.safeParse(request.body)
  if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

  const result = await generatePresignedUrl(
    request.params.scenarioId,
    body.data.upload_type,
    body.data.filename,
  )
  return reply.status(200).send(result)
}
