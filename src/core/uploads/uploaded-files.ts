import { randomBytes } from 'crypto';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { CustomHttpException } from '../exceptions';

/**
 * Images the portal asks for. The app shows the same limits next to each
 * upload. Width and height are only a recommendation: any size is accepted.
 */
export const IMAGE_RULES = {
  banner: { label: 'Banner', width: 1200, height: 600, maxMb: 2 },
  logo: { label: 'Logo', width: 512, height: 512, maxMb: 1 },
  product: { label: 'Product image', width: 800, height: 800, maxMb: 2 },
} as const;

export type ImageKind = keyof typeof IMAGE_RULES;

export const isImageKind = (kind: unknown): kind is ImageKind =>
  typeof kind === 'string' && Object.keys(IMAGE_RULES).includes(kind);

const startsWith = (file: Buffer, bytes: number[]) =>
  bytes.every((byte, i) => file[i] === byte);

/** The type a file really has, whatever its name or mimetype header claims. */
export function fileType(file: Buffer): 'jpg' | 'png' | 'pdf' | null {
  if (startsWith(file, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(file, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (startsWith(file, [0x25, 0x50, 0x44, 0x46])) return 'pdf';
  return null;
}

/** Width and height as a viewer shows them, or null for a broken image. */
export function imageSize(
  file: Buffer,
): { width: number; height: number } | null {
  try {
    if (fileType(file) === 'png') {
      return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
    }
    if (fileType(file) !== 'jpg') return null;
    let sideways = false;
    for (let at = 2; at < file.length; ) {
      if (file[at] !== 0xff) return null;
      const marker = file[at + 1];
      if (marker === 0xff) {
        at += 1; // padding
        continue;
      }
      // Frame headers hold the size: C0-CF, except C4, C8 and CC
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        const height = file.readUInt16BE(at + 5);
        const width = file.readUInt16BE(at + 7);
        return sideways ? { width: height, height: width } : { width, height };
      }
      if (marker === 0xe1) sideways = isRotated(file, at + 4) || sideways;
      at += 2 + file.readUInt16BE(at + 2);
    }
    return null;
  } catch {
    return null; // cut off
  }
}

/** Phone photos can be stored on their side, with a note to turn them. */
function isRotated(file: Buffer, at: number): boolean {
  if (file.toString('latin1', at, at + 4) !== 'Exif') return false;
  const tiff = at + 6;
  const little = file.toString('latin1', tiff, tiff + 2) === 'II';
  const u16 = (i: number) =>
    little ? file.readUInt16LE(i) : file.readUInt16BE(i);
  const u32 = (i: number) =>
    little ? file.readUInt32LE(i) : file.readUInt32BE(i);
  const directory = tiff + u32(tiff + 4);
  for (let i = 0; i < u16(directory); i++) {
    const entry = directory + 2 + i * 12;
    if (u16(entry) === 0x0112) return u16(entry + 8) >= 5;
  }
  return false;
}

/** Why an image can't be used, or null when it is fine. */
export function imageProblem(kind: ImageKind, file: Buffer): string | null {
  const { label, maxMb } = IMAGE_RULES[kind];
  if (!['jpg', 'png'].includes(fileType(file))) {
    return `${label} must be a JPG, JPEG or PNG image`;
  }
  if (file.length > maxMb * 1024 * 1024) {
    return `${label} must be ${maxMb} MB or smaller`;
  }
  const size = imageSize(file);
  if (!size?.width || !size.height) {
    return `${label} could not be read. Please use another image`;
  }
  return null;
}

/** The name isUploadedImage() looks for. */
export const imageFileName = (kind: string, extension: string) =>
  `${kind}-${Date.now()}-${randomBytes(12).toString('hex')}.${extension}`;

/** Checks and stores an image. Returns its URL, or throws what is wrong. */
export async function storeImage(
  kind: ImageKind,
  file: Buffer,
): Promise<string> {
  const problem = imageProblem(kind, file);
  if (problem) throw new CustomHttpException(problem);
  const name = imageFileName(kind, fileType(file));
  await writeFile(join('uploads', name), file);
  return `${process.env.STATIC_URL}/uploads/${name}`;
}

/**
 * Whether a URL is an image this server checked and stored as `kind`: the
 * upload route and storeImage() are all that create these file names.
 */
export function isUploadedImage(kind: ImageKind, url: unknown): boolean {
  const base = `${process.env.STATIC_URL}/uploads/`;
  return (
    typeof url === 'string' &&
    url.startsWith(base) &&
    new RegExp(`^${kind}-\\d+-[0-9a-f]{24}\\.(jpg|png)$`).test(
      url.slice(base.length),
    )
  );
}
