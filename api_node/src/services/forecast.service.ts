import { randomUUID, createHash } from 'crypto'
import type { Channel } from 'amqplib'
import { prisma } from '../lib/db.js'
import { publish, QUEUES } from '../lib/queue.js'
import { putObject } from '../lib/storage.js'

export interface ForecastParams {
  forecastLength: number
  historyMonths: number | null
  numValidations: number
  modelList: string[]
}

const ALLOWED_TRIGGER_STATUSES = ['IMPORTED', 'FORECASTED', 'FORECAST_ERROR'] as const

export async function triggerForecast(
  scenarioId: string,
  triggeredById: string,
  params: ForecastParams,
  channel: Channel,
): Promise<{ jobId: string; status: string }> {
  const scenario = await prisma.scenario.findUniqueOrThrow({
    where: { id: scenarioId },
    select: { status: true },
  })

  if (!(ALLOWED_TRIGGER_STATUSES as readonly string[]).includes(scenario.status)) {
    const err = new Error(`Cenário em status inválido para forecast: ${scenario.status}`) as Error & { code: string }
    err.code = 'INVALID_STATUS'
    throw err
  }

  // idempotency_key = hash de (scenarioId + params normalizados)
  const idempotencyKey = createHash('sha256')
    .update(JSON.stringify({ scenarioId, ...params, modelList: [...params.modelList].sort() }))
    .digest('hex')

  const existing = await prisma.forecastJob.findUnique({
    where: { scenarioId_idempotencyKey: { scenarioId, idempotencyKey } },
    select: { id: true, status: true },
  })
  if (existing && ['PENDING', 'RUNNING', 'DONE'].includes(existing.status)) {
    return { jobId: existing.id, status: existing.status }
  }

  // Agrega histórico item×Cia (soma todos os CDs por item×mês)
  // Colunas em camelCase pois Prisma não aplica @map automático nos campos
  const historyRows = await prisma.$queryRaw<Array<{ itemCode: string; period: string; quantity: number }>>`
    SELECT
      "itemCode",
      TO_CHAR("periodDate", 'YYYY-MM') AS period,
      SUM(quantity)::float              AS quantity
    FROM fact_demand
    WHERE "scenarioId" = ${scenarioId}
    GROUP BY "itemCode", "periodDate"
    ORDER BY "itemCode", "periodDate"
  `

  if (historyRows.length === 0) {
    const err = new Error('Nenhum dado histórico encontrado para este cenário') as Error & { code: string }
    err.code = 'NO_DATA'
    throw err
  }

  const jobId = randomUUID()
  const historyFileKey = `scenarios/${scenarioId}/jobs/${jobId}/history.csv`

  // Write-ahead: grava no Minio ANTES de escrever no Postgres
  const csvBody =
    'item_code,period,quantity\n' +
    historyRows.map((r) => `${r.itemCode},${r.period},${r.quantity}`).join('\n')

  await putObject(historyFileKey, csvBody, 'text/csv')

  // Transação: cria job + muda status do cenário + outbox
  const [job] = await prisma.$transaction([
    prisma.forecastJob.upsert({
      where: { scenarioId_idempotencyKey: { scenarioId, idempotencyKey } },
      create: {
        id: jobId,
        scenarioId,
        idempotencyKey,
        triggeredById,
        historyFileKey,
        params: params as object,
        status: 'PENDING',
      },
      update: {
        status: 'PENDING',
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
        historyFileKey,
        params: params as object,
      },
      select: { id: true, status: true },
    }),
    prisma.scenario.update({
      where: { id: scenarioId },
      data: { status: 'FORECASTING' },
    }),
    prisma.scenarioStatusLog.create({
      data: {
        id: randomUUID(),
        scenarioId,
        fromStatus: scenario.status,
        toStatus: 'FORECASTING',
        changedById: triggeredById,
      },
    }),
    prisma.outbox.create({
      data: {
        id: randomUUID(),
        eventType: 'SCENARIO_STATUS_CHANGED',
        payload: { scenarioId, newStatus: 'FORECASTING' },
        status: 'PENDING',
      },
    }),
  ])

  await publish(channel, QUEUES.FORECAST, {
    job_id: jobId,
    scenario_id: scenarioId,
    idempotency_key: idempotencyKey,
    triggered_by: triggeredById,
    file_key: historyFileKey,
    params: {
      forecast_length: params.forecastLength,
      history_months: params.historyMonths,
      num_validations: params.numValidations,
      model_list: params.modelList,
    },
  })

  return { jobId: job.id, status: job.status }
}

export async function getForecastJob(scenarioId: string, jobId: string) {
  return prisma.forecastJob.findFirst({
    where: { id: jobId, scenarioId },
    select: {
      id: true,
      status: true,
      errorMessage: true,
      startedAt: true,
      finishedAt: true,
      createdAt: true,
      params: true,
      runStats: {
        select: {
          totalItems: true,
          itemsOk: true,
          itemsFailed: true,
          processingSeconds: true,
          forecastLength: true,
          autotsVersion: true,
        },
      },
    },
  })
}

export async function getLatestForecastJob(scenarioId: string) {
  return prisma.forecastJob.findFirst({
    where: { scenarioId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      errorMessage: true,
      startedAt: true,
      finishedAt: true,
      createdAt: true,
      params: true,
      runStats: {
        select: {
          totalItems: true,
          itemsOk: true,
          itemsFailed: true,
          processingSeconds: true,
          forecastLength: true,
          autotsVersion: true,
        },
      },
    },
  })
}

export async function getForecastItemStats(scenarioId: string, jobId: string) {
  return prisma.forecastItemStats.findMany({
    where: { forecastJobId: jobId, scenarioId },
    select: {
      itemCode: true,
      modelUsed: true,
      mape: true,
      mae: true,
      smape: true,
      seriesLength: true,
      hadError: true,
      errorMessage: true,
    },
    orderBy: { itemCode: 'asc' },
  })
}
