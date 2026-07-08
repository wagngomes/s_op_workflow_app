import Fastify from 'fastify'
import cors from '@fastify/cors'
import { createChannel, setupQueues } from './lib/queue.js'
import { ensureBucketExists } from './lib/storage.js'
import { prisma } from './lib/db.js'
import { uploadsRoutes } from './routes/uploads.js'
import { makeImportsRoutes } from './routes/imports.js'

const app = Fastify({ logger: true })

await app.register(cors, {
  origin: process.env['FRONTEND_URL'] ?? 'http://localhost:3000',
})

app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }))

const start = async () => {
  try {
    // Setup de infra antes de aceitar requests
    await ensureBucketExists()
    const channel = await createChannel()
    await setupQueues(channel)

    // Rotas
    await app.register(uploadsRoutes)
    await app.register(makeImportsRoutes(channel))

    await app.listen({ port: 3001, host: '0.0.0.0' })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

const shutdown = async () => {
  await app.close()
  await prisma.$disconnect()
  process.exit(0)
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

start()
