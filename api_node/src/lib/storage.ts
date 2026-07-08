import {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

export const s3 = new S3Client({
  endpoint: process.env['S3_ENDPOINT'] ?? 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env['S3_ACCESS_KEY'] ?? 'minioadmin',
    secretAccessKey: process.env['S3_SECRET_KEY'] ?? 'minioadmin',
  },
  forcePathStyle: true, // obrigatório para MinIO
})

export const BUCKET = process.env['S3_BUCKET'] ?? 'sop-files'

export async function ensureBucketExists(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: BUCKET }))
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET }))
    console.log(`[storage] Bucket "${BUCKET}" criado.`)
  }
}

export async function getPresignedUploadUrl(
  fileKey: string,
  expiresIn = 3600,
): Promise<string> {
  const command = new PutObjectCommand({ Bucket: BUCKET, Key: fileKey })
  return getSignedUrl(s3, command, { expiresIn })
}
