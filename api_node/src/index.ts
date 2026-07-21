import Fastify from 'fastify'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import { createChannel, setupQueues } from './lib/queue.js'
import { ensureBucketExists } from './lib/storage.js'
import { prisma } from './lib/db.js'
import { uploadsRoutes } from './routes/uploads.js'
import { makeImportsRoutes } from './routes/imports.js'
import { authRoutes } from './routes/auth.js'
import { scenariosRoutes } from './routes/scenarios.js'
import { itemsRoutes } from './routes/items.js'
import { usersRoutes } from './routes/users.js'
import { distributionCentersRoutes } from './routes/distribution-centers.js'
import { calendarRoutes } from './routes/calendar.js'
import { makeForecastRoutes } from './routes/forecast.js'

const app = Fastify({ logger: true })

await app.register(cors, {
  origin: process.env['FRONTEND_URL'] ?? 'http://localhost:3000',
  credentials: true,
})

await app.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } })

app.get('/v1/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }))

const start = async () => {
  try {
    // Setup de infra antes de aceitar requests
    await ensureBucketExists()
    const channel = await createChannel()
    await setupQueues(channel)

    // Auth: better-auth gerencia o path /api/auth/* internamente
    await app.register(authRoutes)

    // Rotas versionadas em /v1
    await app.register(scenariosRoutes, { prefix: '/v1' })
    await app.register(uploadsRoutes, { prefix: '/v1' })
    await app.register(makeImportsRoutes(channel), { prefix: '/v1' })
    await app.register(itemsRoutes, { prefix: '/v1' })
    await app.register(usersRoutes, { prefix: '/v1' })
    await app.register(distributionCentersRoutes, { prefix: '/v1' })
    await app.register(calendarRoutes, { prefix: '/v1' })
    await app.register(makeForecastRoutes(channel), { prefix: '/v1' })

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
