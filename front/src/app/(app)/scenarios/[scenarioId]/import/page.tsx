'use client'

import { use, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import {
  presignUpload,
  uploadFileToBucket,
  createImportJob,
  getImportJobStatus,
  type ImportJobStatus,
} from '@/lib/api'

type Stage = 'idle' | 'uploading' | 'queued' | 'running' | 'done' | 'failed'

const POLL_INTERVAL_MS = 1500

export default function ImportPage({ params }: { params: Promise<{ scenarioId: string }> }) {
  const { scenarioId } = use(params)
  const [file, setFile] = useState<File | null>(null)
  const [stage, setStage] = useState<Stage>('idle')
  const [job, setJob] = useState<ImportJobStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  async function pollStatus(jobId: string) {
    stopPolling()
    pollRef.current = setInterval(async () => {
      try {
        const status = await getImportJobStatus(scenarioId, jobId)
        setJob(status)
        if (status.status === 'DONE') { setStage('done'); stopPolling() }
        else if (status.status === 'FAILED') { setStage('failed'); setError(status.errorMessage ?? 'Job falhou.'); stopPolling() }
        else if (status.status === 'RUNNING') setStage('running')
      } catch (err) {
        setError(String(err)); setStage('failed'); stopPolling()
      }
    }, POLL_INTERVAL_MS)
  }

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!file) return
    setError(null); setJob(null); setStage('uploading')

    try {
      const { file_key, presigned_url } = await presignUpload(scenarioId, 'HISTORY', file.name)
      await uploadFileToBucket(presigned_url, file)
      const { job_id } = await createImportJob(scenarioId, file_key, file_key)
      setStage('queued')
      await pollStatus(job_id)
    } catch (err) {
      setError(String(err)); setStage('failed')
    }
  }

  function handleReset() {
    stopPolling(); setStage('idle'); setFile(null); setJob(null); setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const isRunning = stage === 'uploading' || stage === 'queued' || stage === 'running'

  return (
    <div className="px-6 py-8 max-w-lg mx-auto">
      <h1 className="text-xl font-semibold text-(--foreground) mb-6">Importar histórico de demanda</h1>

      <form
        onSubmit={handleSubmit}
        className="bg-(--card) border border-(--border) rounded-(--radius) p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-(--foreground)">Arquivo CSV</label>
          <input
            id="file"
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            disabled={isRunning}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={cn(
              'w-full text-sm text-(--foreground) file:mr-3 file:py-1.5 file:px-3',
              'file:rounded-(--radius) file:border-0 file:text-sm file:font-medium',
              'file:bg-(--primary) file:text-(--primary-foreground) file:cursor-pointer',
              'hover:file:opacity-90 disabled:opacity-50',
            )}
          />
          {file && <p className="text-xs text-(--muted-foreground)">{file.name} — {(file.size / 1024).toFixed(1)} KB</p>}
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={isRunning || !file}
            className="flex-1 rounded-(--radius) bg-(--primary) text-(--primary-foreground) py-2 text-sm font-medium hover:opacity-90 disabled:opacity-40"
          >
            {isRunning ? 'Processando…' : 'Importar'}
          </button>
          {stage !== 'idle' && !isRunning && (
            <button type="button" onClick={handleReset} className="rounded-(--radius) border border-(--border) px-4 py-2 text-sm hover:bg-(--muted)">
              Nova importação
            </button>
          )}
        </div>
      </form>

      {stage !== 'idle' && (
        <div className={cn('mt-4 rounded-(--radius) border p-4 text-sm',
          stage === 'done' && 'border-green-200 bg-green-50 text-green-800',
          stage === 'failed' && 'border-red-200 bg-red-50 text-red-800',
          isRunning && 'border-(--border) bg-(--card) text-(--foreground)',
        )}>
          {stage === 'uploading' && <p>⏳ Enviando arquivo…</p>}
          {stage === 'queued' && <p>📬 Na fila. Aguardando worker…</p>}
          {stage === 'running' && <p>⚙️ Processando…</p>}
          {stage === 'done' && (
            <div className="space-y-1">
              <p className="font-medium">✅ Importação concluída.</p>
              {job?.finishedAt && <p className="text-xs opacity-70">Finalizado em {new Date(job.finishedAt).toLocaleString('pt-BR')}</p>}
            </div>
          )}
          {stage === 'failed' && (
            <div className="space-y-1">
              <p className="font-medium">❌ Falha na importação.</p>
              {error && <p className="text-xs opacity-80">{error}</p>}
            </div>
          )}
          {job && <p className="text-xs opacity-50 mt-1">Job: {job.id}</p>}
        </div>
      )}
    </div>
  )
}
