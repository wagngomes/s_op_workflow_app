import { Decimal } from '@prisma/client/runtime/library'
import { prisma } from '../lib/db.js'

export interface ListItemsParams {
  page: number
  limit: number
  search?: string | undefined
}

export async function listItems({ page, limit, search }: ListItemsParams) {
  const skip = (page - 1) * limit
  const where = search
    ? {
        OR: [
          { code: { contains: search, mode: 'insensitive' as const } },
          { description: { contains: search, mode: 'insensitive' as const } },
        ],
      }
    : undefined

  const [items, total] = await Promise.all([
    prisma.item.findMany({
      ...(where ? { where } : {}),
      select: { id: true, code: true, description: true, supplier: true, unitValue: true, routing: true, active: true },
      orderBy: { code: 'asc' },
      skip,
      take: limit,
    }),
    where ? prisma.item.count({ where }) : prisma.item.count(),
  ])

  return { items, total, page, limit }
}

export interface CatalogImportResult {
  processed: number
  errors: string[]
}

export async function importCatalogFromCsv(buffer: Buffer): Promise<CatalogImportResult> {
  const csv = buffer.toString('utf-8')
  const lines = csv.split(/\r?\n/)

  const headerLine = lines.find((l) => l.trim().length > 0)
  if (!headerLine) throw new Error('Arquivo vazio')

  const rawHeaders = headerLine.split(';').map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
  const idx = (name: string) => rawHeaders.indexOf(name)

  const codigoIdx = idx('codigo')
  if (codigoIdx === -1) throw new Error('Coluna "codigo" não encontrada no cabeçalho')

  const descricaoIdx = idx('descricao')
  const fornecedorIdx = idx('fornecedor')
  const valorUnitIdx = idx('valorunit')

  let processed = 0
  const errors: string[] = []
  const dataLines = lines.slice(lines.indexOf(headerLine) + 1)

  for (let i = 0; i < dataLines.length; i++) {
    const line = dataLines[i]!.trim()
    if (!line) continue

    const parts = line.split(';')
    const codigo = parts[codigoIdx]?.trim()

    if (!codigo) {
      errors.push(`Linha ${i + 2}: código vazio`)
      continue
    }

    const description = descricaoIdx >= 0 ? (parts[descricaoIdx]?.trim() || null) : null
    const supplier = fornecedorIdx >= 0 ? (parts[fornecedorIdx]?.trim() || null) : null
    const rawUnit = valorUnitIdx >= 0 ? parts[valorUnitIdx]?.trim() : undefined

    let unitValue: Decimal | null = null
    if (rawUnit) {
      const normalized = rawUnit.replace(',', '.')
      const parsed = parseFloat(normalized)
      if (isNaN(parsed)) {
        errors.push(`Linha ${i + 2}: valor_unit inválido "${rawUnit}"`)
        continue
      }
      unitValue = new Decimal(parsed)
    }

    try {
      await prisma.item.upsert({
        where: { code: codigo },
        update: {
          ...(description !== null ? { description } : {}),
          ...(supplier !== null ? { supplier } : {}),
          ...(unitValue !== null ? { unitValue } : {}),
        },
        create: { code: codigo, description, supplier, unitValue },
      })
      processed++
    } catch (err) {
      errors.push(`Linha ${i + 2} (${codigo}): ${String(err)}`)
    }
  }

  return { processed, errors }
}
