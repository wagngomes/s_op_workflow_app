import { prisma } from '../lib/db.js'

export interface ListDCsParams {
  page: number
  limit: number
  search?: string | undefined
}

export async function listDistributionCenters({ page, limit, search }: ListDCsParams) {
  const skip = (page - 1) * limit
  const where = search
    ? {
        OR: [
          { code: { contains: search, mode: 'insensitive' as const } },
          { name: { contains: search, mode: 'insensitive' as const } },
        ],
      }
    : undefined

  const [dcs, total] = await Promise.all([
    prisma.distributionCenter.findMany({
      ...(where ? { where } : {}),
      select: { id: true, code: true, name: true, active: true, createdAt: true },
      orderBy: { code: 'asc' },
      skip,
      take: limit,
    }),
    where ? prisma.distributionCenter.count({ where }) : prisma.distributionCenter.count(),
  ])

  return { data: dcs, total, page, limit }
}

export interface DCImportResult {
  processed: number
  errors: string[]
}

export async function importDCsFromCsv(buffer: Buffer): Promise<DCImportResult> {
  const csv = buffer.toString('utf-8')
  const lines = csv.split(/\r?\n/)

  const headerLine = lines.find((l) => l.trim().length > 0)
  if (!headerLine) throw new Error('Arquivo vazio')

  const rawHeaders = headerLine.split(';').map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
  const codigoIdx = rawHeaders.indexOf('codigo')
  if (codigoIdx === -1) throw new Error('Coluna "codigo" não encontrada no cabeçalho')
  const nomeIdx = rawHeaders.indexOf('nome')

  let processed = 0
  const errors: string[] = []
  const dataLines = lines.slice(lines.indexOf(headerLine) + 1)

  for (let i = 0; i < dataLines.length; i++) {
    const line = dataLines[i]!.trim()
    if (!line) continue

    const parts = line.split(';')
    const code = parts[codigoIdx]?.trim()
    if (!code) { errors.push(`Linha ${i + 2}: código vazio`); continue }

    const name = nomeIdx >= 0 ? (parts[nomeIdx]?.trim() || null) : null

    try {
      await prisma.distributionCenter.upsert({
        where: { code },
        update: { ...(name !== null ? { name } : {}) },
        create: { code, name },
      })
      processed++
    } catch (err) {
      errors.push(`Linha ${i + 2} (${code}): ${String(err)}`)
    }
  }

  return { processed, errors }
}
