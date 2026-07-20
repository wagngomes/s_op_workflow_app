import type { FastifyRequest, FastifyReply } from 'fastify'
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { fromNodeHeaders } from 'better-auth/node'
import { prisma } from './db.js'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: { enabled: true },
  trustedOrigins: [process.env['FRONTEND_URL'] ?? 'http://localhost:3000'],
  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'USER', input: false },
    },
  },
  ...(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']
    ? {
        socialProviders: {
          google: {
            clientId: process.env['GOOGLE_CLIENT_ID'],
            clientSecret: process.env['GOOGLE_CLIENT_SECRET'],
          },
        },
      }
    : {}),
})

export async function getSession(request: FastifyRequest) {
  return auth.api.getSession({ headers: fromNodeHeaders(request.raw.headers) })
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  const session = await getSession(request)
  if (!session) {
    reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Session required' })
    return null
  }
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true } })
  if (!user || user.role !== 'ADMIN') {
    reply.status(403).send({ error: 'FORBIDDEN', message: 'Acesso restrito a administradores' })
    return null
  }
  return session
}
