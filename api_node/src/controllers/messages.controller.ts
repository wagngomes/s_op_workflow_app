import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getSession } from '../lib/auth.js'
import { listMessages, createMessage } from '../services/messages.service.js'

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

const createBodySchema = z.object({
  content: z.string().min(1).max(2000),
})

export async function listMessagesController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

  const query = listQuerySchema.parse(request.query)
  const result = await listMessages(request.params.id, query.page, query.limit)
  return reply.status(200).send(result)
}

export async function createMessageController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

  const body = createBodySchema.safeParse(request.body)
  if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

  try {
    const msg = await createMessage(request.params.id, session.user.id, body.data.content)
    return reply.status(201).send(msg)
  } catch (err: unknown) {
    const code = (err as { code?: string }).code
    if (code === 'NOT_FOUND') return reply.status(404).send({ error: 'NOT_FOUND' })
    if (code === 'FORBIDDEN') return reply.status(403).send({ error: 'FORBIDDEN' })
    throw err
  }
}
