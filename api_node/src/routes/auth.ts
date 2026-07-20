import type { FastifyInstance } from 'fastify'
import type { IncomingMessage } from 'http'
import { toNodeHandler } from 'better-auth/node'
import { auth } from '../lib/auth.js'

const ALLOWED_ORIGIN = process.env['FRONTEND_URL'] ?? 'http://localhost:3000'

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // Parse body as buffer so Fastify doesn't touch it — we pass it to toNodeHandler manually
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_, body, done) => {
    done(null, body)
  })

  app.all('/api/auth/*', (request, reply) => {
    const origin = request.headers.origin

    // toNodeHandler writes directly to reply.raw, bypassing Fastify's onSend hooks,
    // so CORS headers must be set on the raw Node response before handing off.
    if (origin === ALLOWED_ORIGIN) {
      reply.raw.setHeader('Access-Control-Allow-Origin', origin)
      reply.raw.setHeader('Access-Control-Allow-Credentials', 'true')
      reply.raw.setHeader('Vary', 'Origin')
    }

    // Handle CORS preflight directly (OPTIONS never reaches toNodeHandler cleanly)
    if (request.method === 'OPTIONS') {
      reply.raw.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      reply.raw.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cookie')
      reply.raw.setHeader('Access-Control-Max-Age', '86400')
      reply.raw.writeHead(204)
      reply.raw.end()
      return
    }

    // Fastify consumed the raw stream; expose the buffered body as a string so
    // better-call's getRequest() can reconstruct a proper Web Request from req.body
    const rawReq = request.raw as IncomingMessage & { body?: unknown }
    if (request.body instanceof Buffer) {
      rawReq.body = request.body.toString('utf-8')
    }

    return toNodeHandler(auth)(rawReq, reply.raw)
  })
}
