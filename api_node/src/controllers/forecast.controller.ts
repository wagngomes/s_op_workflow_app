import type { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import type { Channel } from 'amqplib'
import { getSession } from '../lib/auth.js'
import {
  triggerForecast,
  getForecastJob,
  getLatestForecastJob,
  getForecastItemStats,
} from '../services/forecast.service.js'

const VALID_MODELS = [
  'Naive', 'SeasonalNaive', 'AverageValueNaive', 'LastValueNaive',
  'ETS', 'ARIMA', 'Croston', 'GLM',
  'ARDL', 'UnobservedComponents', 'DatepartRegression', 'FBProphet',
] as const

const triggerSchema = z.object({
  forecastLength: z.number().int().min(1).max(36).default(6),
  historyMonths: z.number().int().min(6).max(60).nullable().default(null),
  numValidations: z.number().int().min(1).max(3).default(2),
  modelList: z.array(z.enum(VALID_MODELS)).min(1).max(12),
})

export function makeForecastController(channel: Channel) {
  return {
    async trigger(
      request: FastifyRequest<{ Params: { scenarioId: string } }>,
      reply: FastifyReply,
    ) {
      const session = await getSession(request)
      if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

      const body = triggerSchema.safeParse(request.body)
      if (!body.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', message: body.error.message })

      try {
        const result = await triggerForecast(
          request.params.scenarioId,
          session.user.id,
          body.data,
          channel,
        )
        return reply.status(202).send({ job_id: result.jobId, status: result.status })
      } catch (err: unknown) {
        const code = (err as { code?: string }).code
        if (code === 'INVALID_STATUS') return reply.status(409).send({ error: 'INVALID_STATUS', message: (err as Error).message })
        if (code === 'NO_DATA') return reply.status(422).send({ error: 'NO_DATA', message: (err as Error).message })
        throw err
      }
    },

    async getJob(
      request: FastifyRequest<{ Params: { scenarioId: string; jobId: string } }>,
      reply: FastifyReply,
    ) {
      const session = await getSession(request)
      if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

      const job = await getForecastJob(request.params.scenarioId, request.params.jobId)
      if (!job) return reply.status(404).send({ error: 'NOT_FOUND' })
      return reply.status(200).send(job)
    },

    async getLatestJob(
      request: FastifyRequest<{ Params: { scenarioId: string } }>,
      reply: FastifyReply,
    ) {
      const session = await getSession(request)
      if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

      const job = await getLatestForecastJob(request.params.scenarioId)
      if (!job) return reply.status(404).send({ error: 'NOT_FOUND' })
      return reply.status(200).send(job)
    },

    async getItemStats(
      request: FastifyRequest<{ Params: { scenarioId: string; jobId: string } }>,
      reply: FastifyReply,
    ) {
      const session = await getSession(request)
      if (!session) return reply.status(401).send({ error: 'UNAUTHORIZED' })

      const stats = await getForecastItemStats(request.params.scenarioId, request.params.jobId)
      return reply.status(200).send(stats)
    },
  }
}
