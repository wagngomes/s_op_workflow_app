const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export type UploadType = 'HISTORY' | 'REGRESSORS' | 'COLLABORATION' | 'CONSENSUS' | 'ACTUAL'

export interface PresignResponse {
  file_key: string
  presigned_url: string
  expires_at: string
}

export interface ImportJobResponse {
  job_id: string
  status: string
}

export interface ImportJobStatus {
  id: string
  status: string
  fileKey: string
  errorMessage: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

export async function presignUpload(
  scenarioId: string,
  uploadType: UploadType,
  filename: string,
): Promise<PresignResponse> {
  const res = await fetch(`${API_BASE}/scenarios/${scenarioId}/uploads/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upload_type: uploadType, filename }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Presign failed: ${res.status}`)
  }
  return res.json() as Promise<PresignResponse>
}

export async function uploadFileToBucket(presignedUrl: string, file: File): Promise<void> {
  const res = await fetch(presignedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'text/csv' },
    body: file,
  })
  if (!res.ok) throw new Error(`Upload to storage failed: ${res.status}`)
}

export async function createImportJob(
  scenarioId: string,
  fileKey: string,
  idempotencyKey: string,
): Promise<ImportJobResponse> {
  const res = await fetch(`${API_BASE}/scenarios/${scenarioId}/imports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_key: fileKey, idempotency_key: idempotencyKey }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Import failed: ${res.status}`)
  }
  return res.json() as Promise<ImportJobResponse>
}

export async function getImportJobStatus(
  scenarioId: string,
  jobId: string,
): Promise<ImportJobStatus> {
  const res = await fetch(`${API_BASE}/scenarios/${scenarioId}/imports/${jobId}`)
  if (!res.ok) throw new Error(`Job not found: ${res.status}`)
  return res.json() as Promise<ImportJobStatus>
}
