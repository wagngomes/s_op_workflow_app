'use client'

import { useRef, useState } from 'react'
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

export default function ImportPage() {
  const [scenarioId, setScenarioId] = useState('')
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

  async function pollStatus(scenarioId: string, jobId: string) {
    stopPolling()
    pollRef.current = setInterval(async () => {
      try {
        const status = await getImportJobStatus(scenarioId, jobId)
        setJob(status)
        if (status.status === 'DONE') {
          setStage('done')
          stopPolling()
        } else if (status.status === 'FAILED') {
          setStage('failed')
          setError(status.errorMessage ?? 'Job falhou sem mensagem de erro.')
          stopPolling()
        } else if (status.status === 'RUNNING') {
          setStage('running')
        }
      } catch (err) {
        setError(String(err))
        setStage('failed')
        stopPolling()
      }
    }, POLL_INTERVAL_MS)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file || !scenarioId.trim()) return

    setError(null)
    setJob(null)
    setStage('uploading')

    try {
      // 1. Obter presigned URL
      const { file_key, presigned_url } = await presignUpload(scenarioId.trim(), 'HISTORY', file.name)

      // 2. Upload direto no bucket
      await uploadFileToBucket(presigned_url, file)

      // 3. Criar import job (idempotência: usar file_key como chave)
      const { job_id } = await createImportJob(scenarioId.trim(), file_key, file_key)

      setStage('queued')

      // 4. Polling de status
      await pollStatus(scenarioId.trim(), job_id)
    } catch (err) {
      setError(String(err))
      setStage('failed')
    }
  }

  function handleReset() {
    stopPolling()
    setStage('idle')
    setFile(null)
    setJob(null)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const isRunning = stage === 'uploading' || stage === 'queued' || stage === 'running'

  return (
    <main className="min-h-screen bg-[var(--muted)] flex items-start justify-center pt-16 px-4">
      <div className="w-full max-w-lg">
        <h1 className="text-xl font-semibold text-[var(--foreground)] mb-1">
          Importar histórico de demanda
        </h1>
        <p className="text-sm text-[var(--muted-foreground)] mb-6">
          Selecione um arquivo CSV e acompanhe o processamento em tempo real.
        </p>

        <form
          onSubmit={handleSubmit}
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius)] p-6 space-y-5"
        >
          <div className="space-y-1.5">
            <label htmlFor="scenarioId" className="block text-sm font-medium text-[var(--foreground)]">
              ID do cenário
            </label>
            <input
              id="scenarioId"
              type="text"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value)}
              disabled={isRunning}
              className={cn(
                'w-full rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)]',
                'px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]',
                'focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:ring-offset-1',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              )}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="file" className="block text-sm font-medium text-[var(--foreground)]">
              Arquivo CSV
            </label>
            <input
              id="file"
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              disabled={isRunning}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={cn(
                'w-full text-sm text-[var(--foreground)] file:mr-3 file:py-1.5 file:px-3',
                'file:rounded-[var(--radius)] file:border-0 file:text-sm file:font-medium',
                'file:bg-[var(--primary)] file:text-[var(--primary-foreground)]',
                'file:cursor-pointer hover:file:opacity-90',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              )}
            />
            {file && (
              <p className="text-xs text-[var(--muted-foreground)]">
                {file.name} — {(file.size / 1024).toFixed(1)} KB
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="submit"
              disabled={isRunning || !file || !scenarioId.trim()}
              className={cn(
                'flex-1 rounded-[var(--radius)] bg-[var(--primary)] text-[var(--primary-foreground)]',
                'py-2 text-sm font-medium transition-opacity',
                'hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed',
              )}
            >
              {isRunning ? 'Processando…' : 'Importar'}
            </button>

            {(stage !== 'idle' && !isRunning) && (
              <button
                type="button"
                onClick={handleReset}
                className={cn(
                  'rounded-[var(--radius)] border border-[var(--border)] px-4 py-2 text-sm',
                  'text-[var(--foreground)] hover:bg-[var(--muted)] transition-colors',
                )}
              >
                Nova importação
              </button>
            )}
          </div>
        </form>

        {stage !== 'idle' && (
          <div
            className={cn(
              'mt-4 rounded-[var(--radius)] border p-4 text-sm',
              stage === 'done' && 'border-green-200 bg-green-50 text-green-800',
              stage === 'failed' && 'border-red-200 bg-red-50 text-red-800',
              (stage === 'uploading' || stage === 'queued' || stage === 'running') &&
                'border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]',
            )}
          >
            <StatusMessage stage={stage} job={job} error={error} />
          </div>
        )}
      </div>
    </main>
  )
}

function StatusMessage({
  stage,
  job,
  error,
}: {
  stage: Stage
  job: ImportJobStatus | null
  error: string | null
}) {
  if (stage === 'uploading') return <p>⏳ Enviando arquivo para o armazenamento…</p>
  if (stage === 'queued')
    return (
      <div className="space-y-1">
        <p>📬 Job na fila. Aguardando worker…</p>
        {job && <p className="text-xs opacity-60">Job ID: {job.id}</p>}
      </div>
    )
  if (stage === 'running')
    return (
      <div className="space-y-1">
        <p>⚙️ Processando arquivo…</p>
        {job && <p className="text-xs opacity-60">Job ID: {job.id}</p>}
      </div>
    )
  if (stage === 'done')
    return (
      <div className="space-y-1">
        <p className="font-medium">✅ Importação concluída com sucesso.</p>
        {job?.finishedAt && (
          <p className="text-xs opacity-70">
            Finalizado em {new Date(job.finishedAt).toLocaleString('pt-BR')}
          </p>
        )}
        {job && <p className="text-xs opacity-60">Job ID: {job.id}</p>}
      </div>
    )
  if (stage === 'failed')
    return (
      <div className="space-y-1">
        <p className="font-medium">❌ Falha na importação.</p>
        {error && <p className="text-xs opacity-80">{error}</p>}
        {job && <p className="text-xs opacity-60">Job ID: {job.id}</p>}
      </div>
    )
  return null
}
