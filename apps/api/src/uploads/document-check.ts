import { detectImageExtension } from './image-check';

/**
 * Document uploads (blueprint section 19). The browser-supplied MIME type is only a claim:
 * every type must match the file's leading bytes, otherwise the upload is refused.
 * SVG and HTML are never accepted, because they can run script when opened.
 */

export interface DetectedDocumentType {
  ext: string;
  mimeType: string;
}

const OOXML_AND_ZIP: Record<string, DetectedDocumentType> = {
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: 'docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: 'xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: 'pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  'application/zip': { ext: 'zip', mimeType: 'application/zip' },
};

const IMAGE_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
};

/** Returns the storage extension and the trusted MIME type, or null when the bytes do not match the claim. */
export function detectDocumentType(buf: Buffer, claimedMime: string): DetectedDocumentType | null {
  // PDF
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return claimedMime === 'application/pdf' ? { ext: 'pdf', mimeType: 'application/pdf' } : null;
  }

  // ZIP container: Word, Excel, PowerPoint and plain ZIP archives
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return OOXML_AND_ZIP[claimedMime] ?? null;
  }

  // Images, reusing the raster check that the image upload already uses
  const imageExt = detectImageExtension(buf);
  if (imageExt) {
    return IMAGE_MIME[imageExt] === claimedMime ? { ext: imageExt, mimeType: IMAGE_MIME[imageExt] } : null;
  }

  // MP4 / QuickTime video: "ftyp" box at byte 4
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    if (claimedMime === 'video/mp4') return { ext: 'mp4', mimeType: 'video/mp4' };
    if (claimedMime === 'video/quicktime') return { ext: 'mov', mimeType: 'video/quicktime' };
    return null;
  }

  // WebM / Matroska video: EBML header
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return claimedMime === 'video/webm' ? { ext: 'webm', mimeType: 'video/webm' } : null;
  }

  return null;
}
