import amqplib, { type Channel, type ChannelModel } from 'amqplib'

const EXCHANGE = 'sop.direct'
const DLX = 'sop.dlx'

export const QUEUES = {
  IMPORT: 'import.jobs',
  IMPORT_DLQ: 'import.jobs.dlq',
  FORECAST: 'forecast.jobs',
  FORECAST_DLQ: 'forecast.jobs.dlq',
} as const

let connection: ChannelModel | null = null

async function connect(retries = 10, delayMs = 3000): Promise<ChannelModel> {
  const url = process.env['RABBITMQ_URL'] ?? 'amqp://sop:sop@localhost:5672'
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const conn = await amqplib.connect(url)
      conn.on('error', () => { connection = null })
      conn.on('close', () => { connection = null })
      return conn
    } catch (err) {
      if (attempt === retries) throw err
      console.warn(`[queue] RabbitMQ not ready (attempt ${attempt}/${retries}), retrying in ${delayMs}ms...`)
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
  throw new Error('[queue] Could not connect to RabbitMQ')
}

export async function getConnection(): Promise<ChannelModel> {
  if (!connection) connection = await connect()
  return connection
}

export async function createChannel(): Promise<Channel> {
  const conn = await getConnection()
  return conn.createChannel()
}

export async function setupQueues(channel: Channel): Promise<void> {
  // Dead Letter Exchange
  await channel.assertExchange(DLX, 'direct', { durable: true })
  await channel.assertQueue(QUEUES.IMPORT_DLQ, { durable: true })
  await channel.bindQueue(QUEUES.IMPORT_DLQ, DLX, QUEUES.IMPORT)
  await channel.assertQueue(QUEUES.FORECAST_DLQ, { durable: true })
  await channel.bindQueue(QUEUES.FORECAST_DLQ, DLX, QUEUES.FORECAST)

  // Main exchange
  await channel.assertExchange(EXCHANGE, 'direct', { durable: true })

  // Filas principais com DLX configurado
  await channel.assertQueue(QUEUES.IMPORT, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': DLX,
      'x-dead-letter-routing-key': QUEUES.IMPORT,
    },
  })
  await channel.bindQueue(QUEUES.IMPORT, EXCHANGE, QUEUES.IMPORT)

  await channel.assertQueue(QUEUES.FORECAST, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': DLX,
      'x-dead-letter-routing-key': QUEUES.FORECAST,
    },
  })
  await channel.bindQueue(QUEUES.FORECAST, EXCHANGE, QUEUES.FORECAST)
}

export async function publish(channel: Channel, queue: string, payload: unknown): Promise<void> {
  channel.publish(
    EXCHANGE,
    queue,
    Buffer.from(JSON.stringify(payload)),
    { persistent: true, contentType: 'application/json' },
  )
}
