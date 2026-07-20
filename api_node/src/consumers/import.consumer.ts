import { randomUUID } from 'crypto'
import type { Channel, ConsumeMessage } from 'amqplib'
import { prisma } from '../lib/db.js'
import { downloadObjectToBuffer } from '../lib/storage.js'
import { QUEUES } from '../lib/queue.js'

interface ImportJobMessage {
  scenario_id: string
  idempotency_key: string
  file_key: string
  uploaded_by: string
}

// Mapeamento flexível de nomes de coluna (normaliza para lowercase sem acentos/especiais)
const RE_COMBINING = new RegExp('[\\u0300-\\u036f]', 'g')
const RE_NON_ALNUM = /[^a-z0-9]/g

function normalizeCol(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(RE_COMBINING, '').replace(RE_NON_ALNUM, '')
}

const COL_ALIASES: Record<string, string[]> = {
  bu:         ['bu', 'businessunit', 'business', 'unidadedenegocio'],
  divisao:    ['divisao', 'div', 'division'],
  cd:         ['cd', 'centro', 'centrodedistribuicao', 'centrodistribuicao'],
  codigo:     ['codigo', 'cod', 'codigoitem', 'item', 'sku'],
  mes:        ['mes', 'month'],
  ano:        ['ano', 'year'],
  quantidade: ['quantidade', 'qty', 'qtd', 'qtde', 'quantity'],
}

function buildColMap(headers: string[]): Record<string, number> {
  const normalized = headers.map(normalizeCol)
  const map: Record<string, number> = {}
  for (const [field, aliases] of Object.entries(COL_ALIASES)) {
    const found = aliases.findIndex((a) => normalized.includes(a))
    if (found !== -1) {
      const headerIdx = normalized.indexOf(aliases[found]!)
      map[field] = headerIdx
    }
  }
  return map
}

interface AggregateKey {
  codigo: string
  bu: string
  divisao: string
  cd: string
  periodDate: Date
}

export async function startImportConsumer(channel: Channel): Promise<void> {
  // prefetch=1: processa uma mensagem por vez, backpressure natural
  await channel.prefetch(1)

  channel.consume(QUEUES.IMPORT, async (msg: ConsumeMessage | null) => {
    if (!msg) return

    let payload: ImportJobMessage
    try {
      payload = JSON.parse(msg.content.toString()) as ImportJobMessage
    } catch {
      // JSON inválido → descarta direto para DLQ sem retry
      channel.nack(msg, false, false)
      return
    }

    console.log(`[import.consumer] Received job for scenario ${payload.scenario_id}`)

    // SELECT FOR UPDATE SKIP LOCKED — garante que dois workers não processem o mesmo job
    const rows = await prisma.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status FROM import_jobs
      WHERE "scenarioId" = ${payload.scenario_id}
        AND "idempotencyKey" = ${payload.idempotency_key}
      FOR UPDATE SKIP LOCKED
    `

    if (rows.length === 0) {
      console.log(`[import.consumer] Job locked or not found, skipping.`)
      channel.ack(msg)
      return
    }

    const job = rows[0]!

    if (job.status !== 'PENDING') {
      console.log(`[import.consumer] Job ${job.id} already ${job.status}, acking.`)
      channel.ack(msg)
      return
    }

    try {
      await prisma.importJob.update({
        where: { id: job.id },
        data: { status: 'RUNNING', startedAt: new Date() },
      })

      const scenario = await prisma.scenario.findUniqueOrThrow({
        where: { id: payload.scenario_id },
        select: { shortHistoryThreshold: true },
      })

      console.log(`[import.consumer] Downloading file: ${payload.file_key}`)

      const buf = await downloadObjectToBuffer(payload.file_key)

      // Detecção de encoding: BOM UTF-8 → strip; se header tiver � → latin1
      let rawText: string
      if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) {
        rawText = buf.slice(3).toString('utf8')
      } else {
        const probe = buf.slice(0, 2048).toString('utf8')
        rawText = probe.includes('�') ? buf.toString('latin1') : buf.toString('utf8')
      }

      console.log(`[import.consumer] File decoded, size=${buf.length}b`)

      const lines = rawText.split(/\r?\n/)

      let colMap: Record<string, number> = {}
      let headerParsed = false
      const aggregated = new Map<string, { key: AggregateKey; quantity: number }>()
      const allItemCodes = new Set<string>()
      const errors: string[] = []
      let lineNum = 0

      for (const line of lines) {
        lineNum++
        const trimmed = line.trim()
        if (!trimmed) continue

        if (!headerParsed) {
          const headers = trimmed.split(';')
          colMap = buildColMap(headers)

          const missing = Object.keys(COL_ALIASES).filter((f) => colMap[f] === undefined)
          if (missing.length > 0) {
            throw new Error(`Cabeçalho inválido — colunas não encontradas: ${missing.join(', ')}`)
          }
          headerParsed = true
          continue
        }

        const parts = trimmed.split(';')
        const get = (field: string) => parts[colMap[field]!]?.trim() ?? ''

        const bu       = get('bu')
        const divisao  = get('divisao')
        const cd       = get('cd')
        const codigo   = get('codigo')
        const mesStr   = get('mes')
        const anoStr   = get('ano')
        const qtdStr   = get('quantidade')

        if (!bu || !divisao || !cd || !codigo || !mesStr || !anoStr || !qtdStr) {
          errors.push(`L${lineNum}: campos obrigatórios ausentes`)
          continue
        }

        const mes = parseInt(mesStr, 10)
        const ano = parseInt(anoStr, 10)
        const qtd = parseFloat(qtdStr.replace(',', '.'))

        if (isNaN(mes) || mes < 1 || mes > 12) {
          errors.push(`L${lineNum}: mês inválido "${mesStr}"`)
          continue
        }
        if (isNaN(ano) || ano < 2000 || ano > 2099) {
          errors.push(`L${lineNum}: ano inválido "${anoStr}"`)
          continue
        }
        if (isNaN(qtd) || qtd < 0) {
          errors.push(`L${lineNum}: quantidade inválida "${qtdStr}" (não aceitamos negativos)`)
          continue
        }

        allItemCodes.add(codigo)

        // Primeiro dia do mês em UTC — chave determinística e sem ambiguidade de timezone
        const periodDate = new Date(Date.UTC(ano, mes - 1, 1))
        const mapKey = `${codigo}|${bu}|${divisao}|${cd}|${ano}-${String(mes).padStart(2, '0')}`

        const existing = aggregated.get(mapKey)
        if (existing) {
          existing.quantity += qtd
        } else {
          aggregated.set(mapKey, { key: { codigo, bu, divisao, cd, periodDate }, quantity: qtd })
        }
      }

      // Valida se todos os itens do arquivo existem no cadastro
      const knownCodes = new Set<string>()
      if (allItemCodes.size > 0) {
        const found = await prisma.item.findMany({
          where: { code: { in: [...allItemCodes] } },
          select: { code: true },
        })
        for (const item of found) knownCodes.add(item.code)
      }

      const unknownCodes = [...allItemCodes].filter((c) => !knownCodes.has(c))
      const unknownSet = new Set(unknownCodes)

      if (unknownCodes.length > 0) {
        for (const code of unknownCodes) {
          errors.push(`Item "${code}" não encontrado no cadastro — linhas ignoradas`)
        }
        // Remove do aggregated todos os registros de itens desconhecidos
        for (const key of aggregated.keys()) {
          if (unknownSet.has(key.split('|')[0]!)) aggregated.delete(key)
        }
      }

      // Auto-cria CDs que ainda não existem
      const cdCodes = new Set([...aggregated.values()].map((v) => v.key.cd))
      for (const cdCode of cdCodes) {
        await prisma.distributionCenter.upsert({
          where: { code: cdCode },
          update: {},
          create: { code: cdCode },
        })
      }

      console.log(`[import.consumer] Deleting previous factDemand for scenario ${payload.scenario_id}...`)
      await prisma.factDemand.deleteMany({ where: { scenarioId: payload.scenario_id } })

      console.log(`[import.consumer] Inserting ${aggregated.size} aggregated rows...`)

      // Bulk insert em lotes de 500 (upsert: mesmo job não duplica em retry)
      const BATCH_SIZE = 500
      const records = [...aggregated.values()].map(({ key, quantity }) => ({
        id: randomUUID(),
        scenarioId: payload.scenario_id,
        itemCode: key.codigo,
        businessUnit: key.bu,
        divisao: key.divisao,
        centro: key.cd,
        periodDate: key.periodDate,
        quantity,
        importJobId: job.id,
      }))

      for (let i = 0; i < records.length; i += BATCH_SIZE) {
        await prisma.factDemand.createMany({
          data: records.slice(i, i + BATCH_SIZE),
          skipDuplicates: true,
        })
      }

      // Pós-processamento: contagem de meses distintos por item → roteamento
      const monthCounts = await prisma.$queryRaw<Array<{ itemCode: string; monthCount: bigint }>>`
        SELECT "itemCode", COUNT(DISTINCT "periodDate") AS "monthCount"
        FROM fact_demand
        WHERE "scenarioId" = ${payload.scenario_id}
        GROUP BY "itemCode"
      `

      for (const row of monthCounts) {
        if (Number(row.monthCount) < scenario.shortHistoryThreshold) {
          await prisma.item.update({
            where: { code: row.itemCode },
            data: { routing: 'NEW_PRODUCT' },
          })
        }
      }

      // Atualiza status do cenário → IMPORTED + status log + outbox (transação única)
      await prisma.$transaction([
        prisma.scenario.update({
          where: { id: payload.scenario_id },
          data: { status: 'IMPORTED' },
        }),
        prisma.importJob.update({
          where: { id: job.id },
          data: {
            status: 'DONE',
            finishedAt: new Date(),
            errorMessage:
              errors.length > 0
                ? JSON.stringify({ total: errors.length, samples: errors.slice(0, 100) })
                : null,
          },
        }),
        prisma.scenarioStatusLog.create({
          data: {
            id: randomUUID(),
            scenarioId: payload.scenario_id,
            fromStatus: 'IMPORTING',
            toStatus: 'IMPORTED',
            changedById: payload.uploaded_by,
          },
        }),
        prisma.outbox.create({
          data: {
            id: randomUUID(),
            eventType: 'SCENARIO_STATUS_CHANGED',
            payload: { scenarioId: payload.scenario_id, newStatus: 'IMPORTED' },
            status: 'PENDING',
          },
        }),
      ])

      console.log(
        `[import.consumer] Job ${job.id} completed. rows=${aggregated.size} errors=${errors.length}`,
      )
      channel.ack(msg)
    } catch (err) {
      console.error(`[import.consumer] Job ${job.id} failed:`, err)

      await prisma
        .$transaction([
          prisma.scenario.update({
            where: { id: payload.scenario_id },
            data: { status: 'IMPORT_ERROR' },
          }),
          prisma.importJob.update({
            where: { id: job.id },
            data: { status: 'FAILED', errorMessage: String(err), finishedAt: new Date() },
          }),
          prisma.scenarioStatusLog.create({
            data: {
              id: randomUUID(),
              scenarioId: payload.scenario_id,
              fromStatus: 'IMPORTING',
              toStatus: 'IMPORT_ERROR',
              changedById: payload.uploaded_by,
            },
          }),
          prisma.outbox.create({
            data: {
              id: randomUUID(),
              eventType: 'SCENARIO_STATUS_CHANGED',
              payload: { scenarioId: payload.scenario_id, newStatus: 'IMPORT_ERROR' },
              status: 'PENDING',
            },
          }),
        ])
        .catch((txErr) => {
          console.error(`[import.consumer] Failed to persist error state for job ${job.id}:`, txErr)
        })

      // nack sem requeue → vai para DLQ
      channel.nack(msg, false, false)
    }
  })

  console.log(`[import.consumer] Listening on queue "${QUEUES.IMPORT}"`)
}
