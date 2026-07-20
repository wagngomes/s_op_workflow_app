import type { FastifyInstance } from 'fastify'
import { listItemsController, uploadCatalogController } from '../controllers/items.controller.js'

export async function itemsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/items', listItemsController)
  app.post('/items/upload', uploadCatalogController)
}
