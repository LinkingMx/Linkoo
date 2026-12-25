import { modelImageBytes, modelImageTypes } from '../../shared/model-images';

const photoEdge = 2048;
const attempts = [
  { edge: photoEdge, quality: 0.85 },
  { edge: photoEdge, quality: 0.7 },
  { edge: 1536, quality: 0.7 },
  { edge: 1024, quality: 0.7 },
];
const extensionTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  dng: 'image/x-adobe-dng',
};
const photoTypes = new Set([
  ...Object.values(extensionTypes),
  'image/heic-sequence',
  'image/heif-sequence',
]);

function extension(name: string) {
  const value = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  return Object.hasOwn(extensionTypes, value) ? value : '';
}

export function photoType(type: string, name: string) {
  const declared = type.split(';', 1)[0].trim().toLowerCase();
  if (!declared || declared === 'application/octet-stream')
    return extensionTypes[extension(name)] ?? null;
  if (declared === 'image/jpg' || declared === 'image/pjpeg') return 'image/jpeg';
  return photoTypes.has(declared) ? declared : null;
}

export function photoName(name: string) {
  const suffix = extension(name);
  return `${(suffix ? name.slice(0, -suffix.length - 1) : name) || 'photo'}.jpg`;
}

export function photoSize(width: number, height: number, edge = photoEdge) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function photoFits(photo: { type: string; size: number; width: number; height: number }) {
  return (
    modelImageTypes.has(photo.type) &&
    photo.size <= modelImageBytes &&
    Math.max(photo.width, photo.height) <= photoEdge
  );
}

export async function preparePhoto(file: File, signal: AbortSignal): Promise<File> {
  const type = photoType(file.type, file.name);
  if (!type) return file;
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (photoFits({ type, size: file.size, width, height }))
      return file.type === type
        ? file
        : new File([file], file.name, { type, lastModified: file.lastModified });
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser could not prepare the photo.');
    for (const { edge, quality } of attempts) {
      Object.assign(canvas, photoSize(width, height, edge));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/jpeg', quality),
      );
      signal.throwIfAborted();
      if (blob?.type !== 'image/jpeg') throw new Error('This browser could not write a JPEG.');
      if (blob.size <= modelImageBytes)
        return new File([blob], photoName(file.name), {
          type: blob.type,
          lastModified: file.lastModified,
        });
    }
    throw new Error('The photo is still too large as a JPEG.');
  } finally {
    canvas.width = canvas.height = 0;
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
