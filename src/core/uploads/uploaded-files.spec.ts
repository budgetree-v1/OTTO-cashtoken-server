import { imageProblem, imageSize, isUploadedImage } from './uploaded-files';

const png = (width: number, height: number, bytes = 100) => {
  const file = Buffer.alloc(bytes);
  file.set([0x89, 0x50, 0x4e, 0x47]);
  file.writeUInt32BE(width, 16);
  file.writeUInt32BE(height, 20);
  return file;
};
const u16 = (n: number) => [n >> 8, n & 255];
const jpg = (width: number, height: number, orientation?: number) =>
  Buffer.from([
    0xff, 0xd8,
    ...(orientation
      ? [
          0xff, 0xe1, ...u16(34), ...Buffer.from('Exif\0\0MM'), 0, 42,
          0, 0, 0, 8, ...u16(1), ...u16(0x0112), ...u16(3), 0, 0, 0, 1,
          ...u16(orientation), 0, 0, 0, 0, 0, 0,
        ]
      : []),
    0xff, 0xdb, 0, 4, 1, 2,
    0xff, 0xc0, 0, 11, 8, ...u16(height), ...u16(width), 1, 1, 17, 0,
  ]);

it('reads PNG and JPEG dimensions, also of rotated photos', () => {
  expect(imageSize(png(1200, 600))).toEqual({ width: 1200, height: 600 });
  expect(imageSize(jpg(512, 256))).toEqual({ width: 512, height: 256 });
  expect(imageSize(jpg(512, 256, 6))).toEqual({ width: 256, height: 512 });
  expect(imageSize(jpg(512, 256).subarray(0, 12))).toBeNull();
});

it('accepts any size and shape, within the type and size limits', () => {
  expect(imageProblem('banner', png(1200, 600))).toBeNull();
  expect(imageProblem('banner', jpg(2400, 1200))).toBeNull();
  expect(imageProblem('banner', png(1080, 480))).toBeNull();
  expect(imageProblem('banner', png(300, 900))).toBeNull();
  expect(imageProblem('product', jpg(40, 30))).toBeNull();
  expect(imageProblem('logo', png(0, 0))).toContain('could not be read');
  expect(imageProblem('logo', png(512, 512, 1024 * 1024 + 1))).toContain('1 MB');
  expect(imageProblem('product', Buffer.from('%PDF-1.4'))).toContain('JPG');
});

it('only takes images this server stored for that purpose', () => {
  process.env.STATIC_URL = 'https://api.example.com';
  const file = `banner-1-${'a'.repeat(24)}.png`;
  const url = `https://api.example.com/uploads/${file}`;
  expect(isUploadedImage('banner', url)).toBe(true);
  expect(isUploadedImage('logo', url)).toBe(false);
  expect(isUploadedImage('banner', `https://evil.example/uploads/${file}`)).toBe(false);
  expect(isUploadedImage('banner', `${url}?x`)).toBe(false);
});
