import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createHash, randomUUID } from 'crypto';
import { Readable } from 'stream';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { detectImageExtension } from './image-check';
import { detectDocumentType } from './document-check';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;

export interface StoredDocumentUpload {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

/** Images go to Cloudflare R2 through its S3-compatible API. Raster formats only (SVG can carry script). */
@Injectable()
export class UploadsService {
  private client: S3Client | null = null;

  constructor(@Inject(ConfigToken) private readonly env: Env) {
    if (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
      });
    }
  }

  async storeImage(file: { buffer: Buffer; size: number; mimetype: string }): Promise<{ success: true; url: string }> {
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new HttpException('Image must be 5 MB or smaller', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    const ext = detectImageExtension(file.buffer);
    const claimed: Record<string, string> = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif',
    };
    if (!ext || claimed[file.mimetype] !== ext) {
      throw new HttpException('Only JPG, PNG, WEBP, AVIF or GIF images are allowed', HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }
    if (!this.client || !this.env.R2_BUCKET || !this.env.R2_PUBLIC_URL) {
      throw new HttpException('Image storage is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const key = `${Date.now()}-${randomUUID()}.${ext}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.env.R2_BUCKET,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    return { success: true, url: `${this.env.R2_PUBLIC_URL.replace(/\/$/, '')}/${key}` };
  }

  /**
   * Stores a staff document in a private R2 prefix. Nothing here returns a public URL: staff
   * download through the audited documents route. The sha256 is kept for integrity checks.
   */
  async storeDocument(file: { buffer: Buffer; size: number; mimetype: string }): Promise<StoredDocumentUpload> {
    if (file.size > MAX_DOCUMENT_BYTES) {
      throw new HttpException('Files must be 25 MB or smaller', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    const detected = detectDocumentType(file.buffer, file.mimetype);
    if (!detected) {
      throw new HttpException(
        'This file type is not allowed. Use PDF, Word, Excel, PowerPoint, ZIP, JPG, PNG, WEBP, GIF, AVIF, MP4, MOV or WEBM',
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      );
    }
    if (!this.client || !this.env.R2_BUCKET) {
      throw new HttpException('Document storage is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const storageKey = `documents/${Date.now()}-${randomUUID()}.${detected.ext}`;
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.env.R2_BUCKET,
        Key: storageKey,
        Body: file.buffer,
        ContentType: detected.mimeType,
        CacheControl: 'private, no-store',
      }),
    );
    return { storageKey, mimeType: detected.mimeType, sizeBytes: file.buffer.length, sha256 };
  }

  /** Opens a stored file for streaming. Callers must have checked access first. */
  async openObject(key: string): Promise<{ body: Readable; contentLength?: number }> {
    if (!this.client || !this.env.R2_BUCKET) throw new HttpException('Document storage is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.env.R2_BUCKET, Key: key }));
    if (!res.Body) throw new NotFoundException('File is missing from storage');
    return { body: res.Body as unknown as Readable, contentLength: res.ContentLength };
  }

  /** Deletes a stored document object. Used only by the retention clean-up, inside its audited transaction. S3 treats a missing key as success, so a retry is safe. */
  async deleteObject(key: string): Promise<void> {
    if (!this.client || !this.env.R2_BUCKET) throw new HttpException('Document storage is not configured', HttpStatus.SERVICE_UNAVAILABLE);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.env.R2_BUCKET, Key: key }));
  }
}
