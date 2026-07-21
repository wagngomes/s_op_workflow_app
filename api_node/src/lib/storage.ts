import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { Readable } from 'stream'

// Cliente interno — usado para operações server-side (bucket, copy, delete)
const s3Internal = new S3Client({
  endpoint: process.env['S3_ENDPOINT'] ?? 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env['S3_ACCESS_KEY'] ?? 'minioadmin',
    secretAccessKey: process.env['S3_SECRET_KEY'] ?? 'minioadmin',
  },
  forcePathStyle: true,
})

// Cliente público — endpoint acessível pelo browser, usado só para presigned URLs
const s3Public = new S3Client({
  endpoint: process.env['S3_PUBLIC_URL'] ?? process.env['S3_ENDPOINT'] ?? 'http://localhost:9000',
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env['S3_ACCESS_KEY'] ?? 'minioadmin',
    secretAccessKey: process.env['S3_SECRET_KEY'] ?? 'minioadmin',
  },
  forcePathStyle: true,
})

export const BUCKET = process.env['S3_BUCKET'] ?? 'sop-files'

export async function ensureBucketExists(): Promise<void> {
  try {
    await s3Internal.send(new HeadBucketCommand({ Bucket: BUCKET }))
  } catch {
    await s3Internal.send(new CreateBucketCommand({ Bucket: BUCKET }))
    console.log(`[storage] Bucket "${BUCKET}" criado.`)
  }
}

export async function downloadObjectStream(fileKey: string): Promise<Readable> {
  const response = await s3Internal.send(new GetObjectCommand({ Bucket: BUCKET, Key: fileKey }))
  if (!response.Body) throw new Error(`Object not found or empty: ${fileKey}`)
  return response.Body as unknown as Readable
}

export async function downloadObjectToBuffer(fileKey: string): Promise<Buffer> {
  const response = await s3Internal.send(new GetObjectCommand({ Bucket: BUCKET, Key: fileKey }))
  if (!response.Body) throw new Error(`Object not found or empty: ${fileKey}`)
  const chunks: Buffer[] = []
  for await (const chunk of response.Body as unknown as AsyncIterable<Buffer>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as ArrayBuffer))
  }
  return Buffer.concat(chunks)
}

export async function putObject(
  key: string,
  body: Buffer | string,
  contentType = 'application/octet-stream',
): Promise<void> {
  await s3Internal.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }))
}

export async function getPresignedUploadUrl(
  fileKey: string,
  expiresIn = 3600,
): Promise<string> {
  const command = new PutObjectCommand({ Bucket: BUCKET, Key: fileKey })
  // Assina com o cliente público — URL terá hostname acessível pelo browser
  return getSignedUrl(s3Public, command, { expiresIn })
}
