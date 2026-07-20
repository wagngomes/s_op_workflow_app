import { processCalendarReminders } from '../services/calendar.service.js'

async function check(): Promise<void> {
  try {
    const sent = await processCalendarReminders()
    if (sent > 0) {
      console.log(`[calendar-reminder.worker] ${sent} reminder(s) enfileirado(s) no outbox`)
    }
  } catch (err) {
    console.error('[calendar-reminder.worker] Erro ao processar lembretes:', err)
  }
}

export function startCalendarReminderWorker(): void {
  // Roda imediatamente ao iniciar e depois a cada 1h
  void check()
  setInterval(() => void check(), 60 * 60 * 1000)
  console.log('[calendar-reminder.worker] Started — checking every 1h')
}
