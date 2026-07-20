import type { FastifyInstance } from 'fastify'
import {
  listCalendarEventsController,
  createCalendarEventController,
  deleteCalendarEventController,
} from '../controllers/calendar.controller.js'

export async function calendarRoutes(app: FastifyInstance): Promise<void> {
  app.get('/scenarios/:id/calendar', listCalendarEventsController)
  app.post('/scenarios/:id/calendar', createCalendarEventController)
  app.delete('/scenarios/:id/calendar/:eventId', deleteCalendarEventController)
}
