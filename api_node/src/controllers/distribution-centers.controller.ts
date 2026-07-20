import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { requireAdmin } from '../lib/auth.js'
import { listDistributionCenters, importDCsFromCsv } from '../services/distribution-centers.service.js'

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  search: z.string().optional(),
})

export async function listDCsController(request: FastifyRequest, reply: FastifyReply) {
  const session = await requireAdmin(request, reply)
  if (!session) return

  const query = listQuerySchema.safeParse(request.query)
  if (!query.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: query.error.message })

  const result = await listDistributionCenters(query.data)
  return reply.status(200).send(result)
}

export async function uploadDCsController(request: FastifyRequest, reply: FastifyReply) {
  const session = await requireAdmin(request, reply)
  if (!session) return

  const data = await request.file()
  if (!data) return reply.status(400).send({ error: 'NO_FILE', message: 'Nenhum arquivo enviado' })

  try {
    const buffer = await data.toBuffer()
    const result = await importDCsFromCsv(buffer)
    return reply.status(200).send(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return reply.status(400).send({ error: 'IMPORT_ERROR', message })
  }
}
