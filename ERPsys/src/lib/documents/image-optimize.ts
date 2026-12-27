/**
 * Image Optimization Helper (sharp).
 * - Converts uploaded raster site photos (.jpg, .jpeg, .png, .webp) to WebP,
 *   auto-orients from EXIF, strips metadata, caps long side at 1920px,
 *   and produces a ~320px thumbnail WebP for fast gallery rendering.
 * - Leaves non-image documents (PDF, DWG, DXF, Office) completely untouched.
 */

import sharp from "sharp";

const RASTER_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export const FULL_IMAGE_MAX_EDGE = 1920;
export const THUMB_IMAGE_MAX_EDGE = 320;

export interface OptimizedImageResult {
  isImage: true;
  fullBytes: Buffer;
  thumbBytes: Buffer;
  extension: ".webp";
  mimeType: "image/webp";
  width: number | null;
  height: number | null;
  originalBytes: number;
  optimizedBytes: number;
}

export interface NonImagePassthrough {
  isImage: false;
  fullBytes: Buffer;
  thumbBytes: null;
  extension: string;
  mimeType: string;
}

export function isRasterImageExtension(ext: string): boolean {
  return RASTER_IMAGE_EXTS.has(ext.toLowerCase());
}

export function buildThumbnailStorageKey(storageKey: string): string {
  return `${storageKey}.thumb.webp`;
}

export async function optimizeAttachmentImage(
  extension: string,
  mimeType: string,
  bytes: Buffer
): Promise<OptimizedImageResult | NonImagePassthrough> {
  if (!isRasterImageExtension(extension)) {
    return {
      isImage: false,
      fullBytes: bytes,
      thumbBytes: null,
      extension,
      mimeType,
    };
  }

  const pipeline = sharp(bytes, { failOn: "error" }).rotate();
  const [fullOut, thumbBytes] = await Promise.all([
    pipeline
      .clone()
      .resize({
        width: FULL_IMAGE_MAX_EDGE,
        height: FULL_IMAGE_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true }),
    pipeline
      .clone()
      .resize({
        width: THUMB_IMAGE_MAX_EDGE,
        height: THUMB_IMAGE_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 72 })
      .toBuffer(),
  ]);

  return {
    isImage: true,
    fullBytes: fullOut.data,
    thumbBytes,
    extension: ".webp",
    mimeType: "image/webp",
    width: fullOut.info.width ?? null,
    height: fullOut.info.height ?? null,
    originalBytes: bytes.length,
    optimizedBytes: fullOut.data.length,
  };
}
