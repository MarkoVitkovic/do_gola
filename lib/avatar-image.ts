import sharp from "sharp";

export const AVATAR_SIZE = 256;
/** The browser shrinks pictures before upload; this cap stays under the 1 MB server action limit. */
export const AVATAR_MAX_UPLOAD_BYTES = 900_000;
/** Rejects decompression bombs before sharp allocates the full bitmap. */
const MAX_INPUT_PIXELS = 40_000_000;

/**
 * Re-encodes an uploaded picture to a square WebP. Decoding proves the bytes are an image
 * whatever the declared type, and re-encoding drops all metadata (EXIF, GPS). Returns null
 * for anything sharp cannot decode.
 */
export async function encodeAvatar(input: Uint8Array): Promise<Buffer | null> {
  try {
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .rotate() // apply EXIF orientation before it is stripped
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}
