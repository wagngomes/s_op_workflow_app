import type { FastifyInstance } from 'fastify'
import type { Channel } from 'amqplib'
import { makeForecastController } from '../controllers/forecast.controller.js'

export function makeForecastRoutes(channel: Channel) {
  const ctrl = makeForecastController(channel)

  return async function forecastRoutes(app: FastifyInstance): Promise<void> {
    app.post<{ Params: { scenarioId: string } }>(
      '/scenarios/:scenarioId/forecast',
      (req, rep) => ctrl.trigger(req, rep),
    )
    app.get<{ Params: { scenarioId: string } }>(
      '/scenarios/:scenarioId/forecast/latest',
      (req, rep) => ctrl.getLatestJob(req, rep),
    )
    app.get<{ Params: { scenarioId: string; jobId: string } }>(
      '/scenarios/:scenarioId/forecast/jobs/:jobId',
      (req, rep) => ctrl.getJob(req, rep),
    )
    app.get<{ Params: { scenarioId: string; jobId: string } }>(
      '/scenarios/:scenarioId/forecast/jobs/:jobId/items',
      (req, rep) => ctrl.getItemStats(req, rep),
    )
    app.get<{
      Params: { scenarioId: string; jobId: string }
      Querystring: { item?: string; bu?: string; cd?: string }
    }>(
      '/scenarios/:scenarioId/forecast/jobs/:jobId/chart',
      (req, rep) => ctrl.getChartData(req, rep),
    )
    app.get<{ Params: { scenarioId: string } }>(
      '/scenarios/:scenarioId/forecast/filters',
      (req, rep) => ctrl.getChartFilters(req, rep),
    )
  }
}
