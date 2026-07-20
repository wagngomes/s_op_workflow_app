import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { getSession } from '../lib/auth.js'
import {
  listCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvent,
} from '../services/calendar.service.js'

const VALID_STAGES = [
  'CREATED', 'IMPORT', 'FORECAST', 'APPROVAL',
  'COLLAB', 'CONSENSUS', 'PUBLICATION', 'MEASUREMENT',
] as const

const createSchema = z.object({
  stage: z.enum(VALID_STAGES),
  dueDate: z.string().date(),
  reminderDaysBefore: z.number().int().min(0).max(60).default(3),
  note: z.string().max(500).optional(),
})

export async function listCalendarEventsController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

  const events = await listCalendarEvents(request.params.id)
  return reply.status(200).send(events)
}

export async function createCalendarEventController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

  const body = createSchema.safeParse(request.body)
  if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

  const { stage, dueDate, reminderDaysBefore, note } = body.data
  const eventInput: import('../services/calendar.service.js').CreateCalendarEventInput = {
    stage,
    dueDate: new Date(dueDate),
    reminderDaysBefore,
  }
  if (note !== undefined) eventInput.note = note
  const event = await createCalendarEvent(request.params.id, session.user.id, eventInput)
  return reply.status(201).send(event)
}

export async function deleteCalendarEventController(
  request: FastifyRequest<{ Params: { id: string; eventId: string } }>,
  reply: FastifyReply,
) {
  const session = await getSession(request)
  if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

  try {
    await deleteCalendarEvent(request.params.id, request.params.eventId)
    return reply.status(204).send()
  } catch (err: unknown) {
    if ((err as { code?: string }).code === 'NOT_FOUND') {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Evento não encontrado' })
    }
    throw err
  }
}
