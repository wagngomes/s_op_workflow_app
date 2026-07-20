import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getSession, requireAdmin } from '../lib/auth.js'
import { searchUsers, listUsers, updateUserRole } from '../services/users.service.js'

const searchQuerySchema = z.object({
  q: z.string().min(1).max(100),
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  search: z.string().optional(),
})

const updateRoleSchema = z.object({
  role: z.enum(['ADMIN', 'USER']),
})

export async function searchUsersController(request: FastifyRequest, reply: FastifyReply) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const query = searchQuerySchema.safeParse(request.query)
  if (!query.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: query.error.message })

  const users = await searchUsers(query.data.q)
  return reply.status(200).send(users)
}

export async function listUsersController(request: FastifyRequest, reply: FastifyReply) {
  const session = await requireAdmin(request, reply)
  if (!session) return

  const query = listQuerySchema.safeParse(request.query)
  if (!query.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: query.error.message })

  const result = await listUsers(query.data.page, query.data.limit, query.data.search)
  return reply.status(200).send(result)
}

export async function updateUserRoleController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await requireAdmin(request, reply)
  if (!session) return

  if (request.params.id === session.user.id) {
    return reply.status(400).send({ error: 'SELF_ROLE_CHANGE', message: 'Você não pode alterar seu próprio role' })
  }

  const body = updateRoleSchema.safeParse(request.body)
  if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

  const user = await updateUserRole(request.params.id, body.data.role)
  return reply.status(200).send(user)
}
