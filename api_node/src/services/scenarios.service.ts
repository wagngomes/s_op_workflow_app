import { randomUUID } from 'crypto'
import { prisma } from '../lib/db.js'

export interface ScenarioMemberInput {
  userId: string
  role: 'ANALYST' | 'APPROVER' | 'COLLABORATOR'
}

export interface CreateScenarioInput {
  name: string
  description?: string | undefined
  shortHistoryThreshold: number
  members?: ScenarioMemberInput[] | undefined
}

const scenarioSelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  shortHistoryThreshold: true,
  createdById: true,
  createdBy: { select: { name: true, email: true } },
  createdAt: true,
  updatedAt: true,
  _count: { select: { members: true } },
} as const

export async function listScenariosForUser(userId: string, page: number, limit: number) {
  const where = {
    OR: [{ createdById: userId }, { members: { some: { userId } } }],
  }

  const [data, total] = await Promise.all([
    prisma.scenario.findMany({
      where,
      select: scenarioSelect,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.scenario.count({ where }),
  ])

  return { data, total, page, limit }
}

export async function createScenario(input: CreateScenarioInput, creatorId: string) {
  const scenarioId = randomUUID()

  return prisma.$transaction(async (tx) => {
    const created = await tx.scenario.create({
      data: {
        id: scenarioId,
        name: input.name,
        ...(input.description !== undefined ? { description: input.description } : {}),
        shortHistoryThreshold: input.shortHistoryThreshold,
        createdById: creatorId,
      },
      select: scenarioSelect,
    })

    await tx.scenarioMember.create({
      data: { id: randomUUID(), scenarioId, userId: creatorId, role: 'CREATOR' },
    })

    if (input.members && input.members.length > 0) {
      const extra = input.members.filter((m) => m.userId !== creatorId)
      if (extra.length > 0) {
        await tx.scenarioMember.createMany({
          data: extra.map((m) => ({
            id: randomUUID(),
            scenarioId,
            userId: m.userId,
            role: m.role,
          })),
          skipDuplicates: true,
        })
      }
    }

    await tx.scenarioStatusLog.create({
      data: {
        id: randomUUID(),
        scenarioId,
        fromStatus: null,
        toStatus: 'DRAFT',
        changedById: creatorId,
      },
    })

    return created
  })
}

export async function deleteScenario(scenarioId: string, userId: string): Promise<void> {
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { createdById: true },
  })

  if (!scenario) {
    throw Object.assign(new Error('Cenário não encontrado'), { code: 'NOT_FOUND' })
  }
  if (scenario.createdById !== userId) {
    throw Object.assign(new Error('Apenas o criador pode excluir o cenário'), { code: 'FORBIDDEN' })
  }

  await prisma.scenario.delete({ where: { id: scenarioId } })
}
