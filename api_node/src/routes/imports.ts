import type { FastifyInstance } from 'fastify'
import type { Channel } from 'amqplib'
import { makeImportsController } from '../controllers/imports.controller.js'

export function makeImportsRoutes(channel: Channel) {
  const ctrl = makeImportsController(channel)

  return async function importsRoutes(app: FastifyInstance): Promise<void> {
    app.post<{ Params: { scenarioId: string } }>(
      '/scenarios/:scenarioId/imports',
      (req, rep) => ctrl.create(req, rep),
    )
    app.get<{ Params: { scenarioId: string; jobId: string } }>(
      '/scenarios/:scenarioId/imports/:jobId',
      (req, rep) => ctrl.getStatus(req, rep),
    )
  }
}
