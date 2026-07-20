'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  searchUsers,
  createScenario,
  presignUpload,
  uploadFileToBucket,
  createImportJob,
  getImportJobStatus,
  type UserSearchResult,
} from '@/lib/api'

const ROLE_LABELS: Record<string, string> = {
  ANALYST: 'Analista',
  APPROVER: 'Aprovador',
  COLLABORATOR: 'Colaborador',
}

interface Props {
  onClose: () => void
  onCreated: () => void
}

type UploadStage = 'idle' | 'uploading' | 'queued' | 'running' | 'done' | 'failed'

export function NewScenarioModal({ onClose, onCreated }: Props) {
  const router = useRouter()

  // ── step: form ──
  const [name, setName] = useState('')
  const [threshold, setThreshold] = useState(3)
  const [members, setMembers] = useState<Array<{ user: UserSearchResult; role: string }>>([])
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [pendingUser, setPendingUser] = useState<UserSearchResult | null>(null)
  const [pendingRole, setPendingRole] = useState('COLLABORATOR')
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  // ── step: upload ──
  const [scenarioId, setScenarioId] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [uploadStage, setUploadStage] = useState<UploadStage>('idle')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const step: 'form' | 'upload' = scenarioId ? 'upload' : 'form'

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([])
      return
    }
    if (searchDebounce.current) clearTimeout(searchDebounce.current)
    searchDebounce.current = setTimeout(async () => {
      setSearchLoading(true)
      try {
        const addedIds = new Set(members.map((m) => m.user.id))
        const results = await searchUsers(search.trim())
        setSearchResults(results.filter((u) => !addedIds.has(u.id)))
      } finally {
        setSearchLoading(false)
      }
    }, 300)
  }, [search, members])

  function selectUser(user: UserSearchResult) {
    setPendingUser(user)
    setSearch(user.name ?? user.email)
    setSearchResults([])
  }

  function addMember() {
    if (!pendingUser) return
    setMembers((prev) => [...prev, { user: pendingUser, role: pendingRole }])
    setPendingUser(null)
    setPendingRole('COLLABORATOR')
    setSearch('')
    setSearchResults([])
  }

  function removeMember(userId: string) {
    setMembers((prev) => prev.filter((m) => m.user.id !== userId))
  }

  async function handleCreate(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    setFormError(null)
    try {
      const scenario = await createScenario({
        name: name.trim(),
        shortHistoryThreshold: threshold,
        members: members.map((m) => ({
          userId: m.user.id,
          role: m.role as 'ANALYST' | 'APPROVER' | 'COLLABORATOR',
        })),
      })
      setScenarioId(scenario.id)
      onCreated()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro inesperado')
    } finally {
      setCreating(false)
    }
  }

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  async function handleUpload() {
    if (!file || !scenarioId) return
    setUploadError(null)
    setUploadStage('uploading')
    try {
      const { file_key, presigned_url } = await presignUpload(scenarioId, 'HISTORY', file.name)
      await uploadFileToBucket(presigned_url, file)
      const { job_id } = await createImportJob(scenarioId, file_key, file_key)
      setUploadStage('queued')
      stopPolling()
      pollRef.current = setInterval(async () => {
        try {
          const status = await getImportJobStatus(scenarioId, job_id)
          if (status.status === 'DONE') {
            setUploadStage('done')
            stopPolling()
          } else if (status.status === 'FAILED') {
            setUploadStage('failed')
            setUploadError(status.errorMessage ?? 'Job falhou.')
            stopPolling()
          } else if (status.status === 'RUNNING') {
            setUploadStage('running')
          }
        } catch (err) {
          setUploadError(String(err))
          setUploadStage('failed')
          stopPolling()
        }
      }, 1500)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro inesperado')
      setUploadStage('failed')
    }
  }

  const isUploading = uploadStage === 'uploading' || uploadStage === 'queued' || uploadStage === 'running'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={step === 'form' ? onClose : undefined}>
      <div
        className="bg-(--card) rounded-(--radius) border border-(--border) shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-(--border)">
          <h2 className="font-semibold text-(--foreground)">
            {step === 'form' ? 'Novo cenário' : 'Importar histórico'}
          </h2>
          <button
            onClick={onClose}
            className="text-(--muted-foreground) hover:text-(--foreground) transition-colors text-xl leading-none w-6 h-6 flex items-center justify-center"
          >
            ×
          </button>
        </div>

        {/* Step 1: form */}
        {step === 'form' && (
          <form onSubmit={handleCreate} className="px-6 py-5 space-y-5">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-(--foreground)">Nome do cenário</label>
              <input
                autoFocus
                type="text"
                placeholder="Ex: Ciclo Ago/2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-(--radius) border border-(--input) bg-(--background) px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-(--foreground) whitespace-nowrap">Histórico curto</label>
              <input
                type="number"
                min={1}
                max={60}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-16 rounded-(--radius) border border-(--input) bg-(--background) px-2 py-2 text-sm text-center focus:outline-none focus:ring-2 focus:ring-(--ring)"
              />
              <span className="text-sm text-(--muted-foreground)">meses</span>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-(--foreground)">Colaboradores</label>

              <div className="relative">
                <input
                  type="text"
                  placeholder="Buscar por nome ou e-mail…"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPendingUser(null) }}
                  className="w-full rounded-(--radius) border border-(--input) bg-(--background) px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
                />
                {searchLoading && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-(--muted-foreground)">…</span>
                )}
                {searchResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-(--card) border border-(--border) rounded-(--radius) shadow-lg z-10 divide-y divide-(--border)">
                    {searchResults.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => selectUser(u)}
                        className="w-full text-left px-3 py-2 hover:bg-(--muted) transition-colors"
                      >
                        <p className="text-sm font-medium text-(--foreground)">{u.name}</p>
                        <p className="text-xs text-(--muted-foreground)">{u.email}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {pendingUser && (
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm text-(--foreground) truncate">{pendingUser.name ?? pendingUser.email}</span>
                  <select
                    value={pendingRole}
                    onChange={(e) => setPendingRole(e.target.value)}
                    className="rounded-(--radius) border border-(--input) bg-(--background) px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-(--ring)"
                  >
                    <option value="ANALYST">Analista</option>
                    <option value="APPROVER">Aprovador</option>
                    <option value="COLLABORATOR">Colaborador</option>
                  </select>
                  <button
                    type="button"
                    onClick={addMember}
                    className="rounded-(--radius) bg-(--primary) text-(--primary-foreground) px-3 py-1.5 text-sm font-medium hover:opacity-90"
                  >
                    Adicionar
                  </button>
                </div>
              )}

              {members.length > 0 && (
                <ul className="space-y-1 mt-1">
                  {members.map((m) => (
                    <li key={m.user.id} className="flex items-center gap-2 text-sm bg-(--muted) rounded-(--radius) px-3 py-1.5">
                      <span className="flex-1 truncate text-(--foreground)">{m.user.name ?? m.user.email}</span>
                      <span className="text-xs text-(--muted-foreground) shrink-0">{ROLE_LABELS[m.role] ?? m.role}</span>
                      <button
                        type="button"
                        onClick={() => removeMember(m.user.id)}
                        className="text-(--muted-foreground) hover:text-(--destructive) transition-colors ml-1 shrink-0"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {formError && <p className="text-sm text-(--destructive)">{formError}</p>}

            <div className="flex gap-3 pt-1">
              <button
                type="submit"
                disabled={creating || !name.trim()}
                className="flex-1 rounded-(--radius) bg-(--primary) text-(--primary-foreground) py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {creating ? 'Criando…' : 'Criar cenário'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-(--radius) border border-(--border) px-4 py-2 text-sm hover:bg-(--muted)"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Step 2: upload */}
        {step === 'upload' && (
          <div className="px-6 py-5 space-y-5">
            <div className="rounded-(--radius) border border-green-200 bg-green-50 text-green-800 px-4 py-3 text-sm font-medium">
              ✅ Cenário criado com sucesso!
            </div>

            {uploadStage === 'idle' && (
              <div className="space-y-3">
                <p className="text-sm font-medium text-(--foreground)">Importar histórico de demanda <span className="font-normal text-(--muted-foreground)">(opcional)</span></p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-(--foreground) file:mr-3 file:py-1.5 file:px-3 file:rounded-(--radius) file:border-0 file:text-sm file:font-medium file:bg-(--primary) file:text-(--primary-foreground) file:cursor-pointer hover:file:opacity-90"
                />
                {file && (
                  <button
                    onClick={handleUpload}
                    className="w-full rounded-(--radius) bg-(--primary) text-(--primary-foreground) py-2 text-sm font-medium hover:opacity-90"
                  >
                    Importar
                  </button>
                )}
              </div>
            )}

            {isUploading && (
              <div className="rounded-(--radius) border border-(--border) bg-(--card) px-4 py-3 text-sm text-(--foreground)">
                {uploadStage === 'uploading' && <p>⏳ Enviando arquivo…</p>}
                {uploadStage === 'queued' && <p>📬 Na fila. Aguardando worker…</p>}
                {uploadStage === 'running' && <p>⚙️ Processando…</p>}
              </div>
            )}

            {uploadStage === 'done' && (
              <div className="rounded-(--radius) border border-green-200 bg-green-50 text-green-800 px-4 py-3 text-sm font-medium">
                ✅ Histórico importado com sucesso!
              </div>
            )}

            {uploadStage === 'failed' && (
              <div className="rounded-(--radius) border border-red-200 bg-red-50 text-red-800 px-4 py-3 text-sm">
                <p className="font-medium">❌ Falha na importação.</p>
                {uploadError && <p className="text-xs opacity-80 mt-0.5">{uploadError}</p>}
              </div>
            )}

            <div className="flex gap-3">
              {scenarioId && (
                <button
                  onClick={() => router.push(`/scenarios/${scenarioId}/import`)}
                  className="flex-1 rounded-(--radius) bg-(--primary) text-(--primary-foreground) py-2 text-sm font-medium hover:opacity-90"
                >
                  Ir para o cenário
                </button>
              )}
              <button
                onClick={onClose}
                className="flex-1 rounded-(--radius) border border-(--border) py-2 text-sm hover:bg-(--muted)"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
