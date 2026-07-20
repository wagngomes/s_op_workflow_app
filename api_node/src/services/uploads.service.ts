import { randomUUID } from 'crypto'
import { getPresignedUploadUrl } from '../lib/storage.js'

export type UploadType = 'HISTORY' | 'REGRESSORS' | 'COLLABORATION' | 'CONSENSUS' | 'ACTUAL'

export interface PresignResult {
  file_key: string
  presigned_url: string
  expires_at: string
}

export async function generatePresignedUrl(
  scenarioId: string,
  uploadType: UploadType,
  filename: string,
): Promise<PresignResult> {
  const ext = filename.split('.').pop() ?? 'csv'
  // Chave determinística: tipo + uuid — nunca timestamp
  const fileKey = `scenarios/${scenarioId}/${uploadType.toLowerCase()}/${randomUUID()}.${ext}`
  const presignedUrl = await getPresignedUploadUrl(fileKey)
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString()
  return { file_key: fileKey, presigned_url: presignedUrl, expires_at: expiresAt }
}
