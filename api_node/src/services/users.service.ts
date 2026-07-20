import { prisma } from '../lib/db.js'

export async function searchUsers(q: string) {
  return prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ],
    },
    select: { id: true, name: true, email: true, image: true },
    take: 10,
  })
}

export async function listUsers(page: number, limit: number, search?: string) {
  const skip = (page - 1) * limit
  const where = search
    ? {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
        ],
      }
    : undefined

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      ...(where ? { where } : {}),
      select: { id: true, name: true, email: true, image: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      skip,
      take: limit,
    }),
    where ? prisma.user.count({ where }) : prisma.user.count(),
  ])

  return { data: users, total, page, limit }
}

export async function updateUserRole(userId: string, role: 'ADMIN' | 'USER') {
  return prisma.user.update({
    where: { id: userId },
    data: { role },
    select: { id: true, name: true, email: true, role: true },
  })
}
