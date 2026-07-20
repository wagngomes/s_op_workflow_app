import type { FastifyInstance } from 'fastify'
import {
  listScenariosController,
  createScenarioController,
  deleteScenarioController,
  getScenarioDetailController,
  getScenarioStatsController,
  getScenarioDemandController,
} from '../controllers/scenarios.controller.js'
import {
  listMessagesController,
  createMessageController,
} from '../controllers/messages.controller.js'

export async function scenariosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/scenarios', listScenariosController)
  app.post('/scenarios', createScenarioController)
  app.delete<{ Params: { id: string } }>('/scenarios/:id', deleteScenarioController)
  app.get<{ Params: { id: string } }>('/scenarios/:id', getScenarioDetailController)
  app.get<{ Params: { id: string } }>('/scenarios/:id/stats', getScenarioStatsController)
  app.get<{ Params: { id: string } }>('/scenarios/:id/demand', getScenarioDemandController)
  app.get<{ Params: { id: string } }>('/scenarios/:id/messages', listMessagesController)
  app.post<{ Params: { id: string } }>('/scenarios/:id/messages', createMessageController)
}
