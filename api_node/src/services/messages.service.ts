import { randomUUID } from 'crypto'
import { prisma } from '../lib/db.js'

const userSelect = { id: true, name: true, email: true, image: true } as const

export async function listMessages(scenarioId: string, page: number, limit: number) {
  const where = { scenarioId }
  const [data, total] = await Promise.all([
    prisma.scenarioMessage.findMany({
      where,
      include: { user: { select: userSelect } },
      orderBy: { createdAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.scenarioMessage.count({ where }),
  ])
  return { data, total, page, limit }
}

export async function createMessage(scenarioId: string, userId: string, content: string) {
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: {
      createdById: true,
      members: { select: { userId: true } },
    },
  })

  if (!scenario) throw Object.assign(new Error('Cenário não encontrado'), { code: 'NOT_FOUND' })

  const isMember =
    scenario.createdById === userId || scenario.members.some((m) => m.userId === userId)

  if (!isMember) throw Object.assign(new Error('Sem permissão'), { code: 'FORBIDDEN' })

  return prisma.scenarioMessage.create({
    data: { id: randomUUID(), scenarioId, userId, content },
    include: { user: { select: userSelect } },
  })
}
