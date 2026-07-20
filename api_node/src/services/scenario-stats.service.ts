import { prisma } from '../lib/db.js'

export async function getScenarioDetail(scenarioId: string) {
  return prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      shortHistoryThreshold: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true, email: true, image: true } },
      members: {
        select: {
          role: true,
          user: { select: { id: true, name: true, email: true, image: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      statusLogs: {
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          changedAt: true,
          changedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { changedAt: 'asc' },
      },
      _count: { select: { members: true } },
    },
  })
}

export async function getScenarioStats(scenarioId: string) {
  const [totalRows, uniqueItemsRows, uniqueCDsRows, monthGroups, buGroups] = await Promise.all([
    prisma.factDemand.count({ where: { scenarioId } }),

    prisma.factDemand.findMany({
      where: { scenarioId },
      select: { itemCode: true },
      distinct: ['itemCode'],
    }),

    prisma.factDemand.findMany({
      where: { scenarioId },
      select: { centro: true },
      distinct: ['centro'],
    }),

    prisma.factDemand.groupBy({
      by: ['periodDate'],
      where: { scenarioId },
      _sum: { quantity: true },
      orderBy: { periodDate: 'asc' },
    }),

    prisma.factDemand.groupBy({
      by: ['businessUnit'],
      where: { scenarioId },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
    }),
  ])

  return {
    totalRows,
    uniqueItems: uniqueItemsRows.length,
    uniqueCDs: uniqueCDsRows.length,
    byMonth: monthGroups.map((r) => ({
      month: r.periodDate.toISOString().slice(0, 7),
      total: Number(r._sum.quantity ?? 0),
    })),
    byBU: buGroups.map((r) => ({
      bu: r.businessUnit,
      total: Number(r._sum.quantity ?? 0),
    })),
  }
}

export async function getScenarioDemand(scenarioId: string, page: number, limit: number, itemCode?: string) {
  const where = {
    scenarioId,
    ...(itemCode ? { itemCode: { contains: itemCode, mode: 'insensitive' as const } } : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.factDemand.findMany({
      where,
      select: {
        id: true,
        businessUnit: true,
        divisao: true,
        centro: true,
        itemCode: true,
        periodDate: true,
        quantity: true,
      },
      orderBy: [{ periodDate: 'asc' }, { itemCode: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.factDemand.count({ where }),
  ])

  return {
    data: rows.map((r) => ({
      id: r.id,
      businessUnit: r.businessUnit,
      divisao: r.divisao,
      centro: r.centro,
      itemCode: r.itemCode,
      mes: r.periodDate.getUTCMonth() + 1,
      ano: r.periodDate.getUTCFullYear(),
      quantity: Number(r.quantity),
    })),
    total,
    page,
    limit,
  }
}
