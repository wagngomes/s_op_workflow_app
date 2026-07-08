import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { randomUUID } from 'crypto'
import { getPresignedUploadUrl } from '../lib/storage.js'

const presignBodySchema = z.object({
  upload_type: z.enum(['HISTORY', 'REGRESSORS', 'COLLABORATION', 'CONSENSUS', 'ACTUAL']),
  filename: z.string().min(1),
})

export async function uploadsRoutes(app: FastifyInstance): Promise<void> {
  // POST /scenarios/:scenarioId/uploads/presign
  // Gera uma presigned URL para o cliente fazer upload direto no MinIO
  app.post<{ Params: { scenarioId: string } }>(
    '/scenarios/:scenarioId/uploads/presign',
    async (request, reply) => {
      const params = presignBodySchema.safeParse(request.body)
      if (!params.success) {
        return reply.status(400).send({ error: 'VALIDATION_ERROR', message: params.error.message })
      }

      const { upload_type, filename } = params.data
      const ext = filename.split('.').pop() ?? 'csv'
      // Chave determinística: tipo + uuid — nunca timestamp
      const fileKey = `scenarios/${request.params.scenarioId}/${upload_type.toLowerCase()}/${randomUUID()}.${ext}`

      const presignedUrl = await getPresignedUploadUrl(fileKey)
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString()

      return reply.status(200).send({ file_key: fileKey, presigned_url: presignedUrl, expires_at: expiresAt })
    },
  )
}
