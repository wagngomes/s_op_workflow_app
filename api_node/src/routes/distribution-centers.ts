import type { FastifyInstance } from 'fastify'
import { listDCsController, uploadDCsController } from '../controllers/distribution-centers.controller.js'

export async function distributionCentersRoutes(app: FastifyInstance): Promise<void> {
  app.get('/distribution-centers', listDCsController)
  app.post('/distribution-centers/upload', uploadDCsController)
}
