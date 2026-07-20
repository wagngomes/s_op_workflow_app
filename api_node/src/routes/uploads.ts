import type { FastifyInstance } from 'fastify'
import { presignController } from '../controllers/uploads.controller.js'

export async function uploadsRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { scenarioId: string } }>(
    '/scenarios/:scenarioId/uploads/presign',
    presignController,
  )
}
