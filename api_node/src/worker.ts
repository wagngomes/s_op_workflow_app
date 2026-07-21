import { createChannel, setupQueues } from './lib/queue.js'
import { startImportConsumer } from './consumers/import.consumer.js'
import { startOutboxWorker } from './workers/outbox.worker.js'
import { startCalendarReminderWorker } from './workers/calendar-reminder.worker.js'
import { startForecastWatchdog } from './workers/forecast-watchdog.worker.js'
import { prisma } from './lib/db.js'

async function main(): Promise<void> {
  console.log('[worker] Starting...')

  const channel = await createChannel()
  await setupQueues(channel)
  await startImportConsumer(channel)
  startOutboxWorker()
  startCalendarReminderWorker()
  startForecastWatchdog(channel)

  console.log('[worker] Ready. Waiting for messages.')

  const shutdown = async () => {
    console.log('[worker] Shutting down...')
    await channel.close()
    await prisma.$disconnect()
    process.exit(0)
  }

  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

main().catch((err) => {
  console.error('[worker] Fatal error:', err)
  process.exit(1)
})
