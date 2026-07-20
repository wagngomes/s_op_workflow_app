import { randomUUID } from 'crypto'
import { prisma } from '../lib/db.js'

export interface CreateCalendarEventInput {
  stage: string
  dueDate: Date
  reminderDaysBefore: number
  note?: string
}

export async function listCalendarEvents(scenarioId: string) {
  return prisma.scenarioCalendarEvent.findMany({
    where: { scenarioId },
    select: {
      id: true,
      stage: true,
      dueDate: true,
      reminderDaysBefore: true,
      note: true,
      reminderSentAt: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { dueDate: 'asc' },
  })
}

export async function createCalendarEvent(
  scenarioId: string,
  userId: string,
  input: CreateCalendarEventInput,
) {
  return prisma.scenarioCalendarEvent.create({
    data: {
      id: randomUUID(),
      scenarioId,
      createdById: userId,
      stage: input.stage,
      dueDate: input.dueDate,
      reminderDaysBefore: input.reminderDaysBefore,
      note: input.note ?? null,
    },
    select: {
      id: true,
      stage: true,
      dueDate: true,
      reminderDaysBefore: true,
      note: true,
      reminderSentAt: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
  })
}

export async function deleteCalendarEvent(scenarioId: string, eventId: string) {
  const event = await prisma.scenarioCalendarEvent.findUnique({
    where: { id: eventId },
    select: { scenarioId: true },
  })
  if (!event || event.scenarioId !== scenarioId) {
    const err = new Error('Evento não encontrado') as Error & { code: string }
    err.code = 'NOT_FOUND'
    throw err
  }
  await prisma.scenarioCalendarEvent.delete({ where: { id: eventId } })
}

export async function processCalendarReminders(): Promise<number> {
  const pending = await prisma.scenarioCalendarEvent.findMany({
    where: { reminderSentAt: null },
    select: {
      id: true,
      stage: true,
      dueDate: true,
      reminderDaysBefore: true,
      scenarioId: true,
    },
  })

  const todayUTC = new Date()
  todayUTC.setUTCHours(0, 0, 0, 0)

  const dueToday = pending.filter((ev) => {
    const reminderDate = new Date(ev.dueDate)
    reminderDate.setUTCDate(reminderDate.getUTCDate() - ev.reminderDaysBefore)
    reminderDate.setUTCHours(0, 0, 0, 0)
    return reminderDate.getTime() === todayUTC.getTime()
  })

  for (const ev of dueToday) {
    await prisma.$transaction([
      prisma.outbox.create({
        data: {
          id: randomUUID(),
          eventType: 'CALENDAR_REMINDER',
          payload: {
            scenarioId: ev.scenarioId,
            calendarEventId: ev.id,
            stage: ev.stage,
            dueDate: ev.dueDate.toISOString(),
          },
          status: 'PENDING',
        },
      }),
      prisma.scenarioCalendarEvent.update({
        where: { id: ev.id },
        data: { reminderSentAt: new Date() },
      }),
    ])
  }

  return dueToday.length
}
