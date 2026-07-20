import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getSession } from '../lib/auth.js'
import {
  listScenariosForUser,
  createScenario,
  deleteScenario,
} from '../services/scenarios.service.js'
import {
  getScenarioDetail,
  getScenarioStats,
  getScenarioDemand,
} from '../services/scenario-stats.service.js'

const memberInputSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['ANALYST', 'APPROVER', 'COLLABORATOR']),
})

const createScenarioSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  shortHistoryThreshold: z.number().int().min(1).max(60).default(3),
  members: z.array(memberInputSchema).optional(),
})

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export async function listScenariosController(request: FastifyRequest, reply: FastifyReply) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const query = listQuerySchema.parse(request.query)
  const result = await listScenariosForUser(session.user.id, query.page, query.limit)
  return reply.status(200).send(result)
}

export async function createScenarioController(request: FastifyRequest, reply: FastifyReply) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const body = createScenarioSchema.safeParse(request.body)
  if (!body.success)
    return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

  const scenario = await createScenario(body.data, session.user.id)
  return reply.status(201).send(scenario)
}

export async function deleteScenarioController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  try {
    await deleteScenario(request.params.id, session.user.id)
    return reply.status(204).send()
  } catch (err: unknown) {
    const code = (err as { code?: string }).code
    if (code === 'NOT_FOUND') return reply.status(404).send({ error: 'NOT_FOUND', message: 'Cenário não encontrado' })
    if (code === 'FORBIDDEN') return reply.status(403).send({ error: 'FORBIDDEN', message: 'Apenas o criador pode excluir o cenário' })
    throw err
  }
}

export async function getScenarioDetailController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const scenario = await getScenarioDetail(request.params.id)
  if (!scenario) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Cenário não encontrado' })
  return reply.status(200).send(scenario)
}

const demandQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  itemCode: z.string().optional(),
})

export async function getScenarioStatsController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const stats = await getScenarioStats(request.params.id)
  return reply.status(200).send(stats)
}

export async function getScenarioDemandController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })

  const query = demandQuerySchema.parse(request.query)
  const result = await getScenarioDemand(request.params.id, query.page, query.limit, query.itemCode)
  return reply.status(200).send(result)
}
