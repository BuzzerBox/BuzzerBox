import {ImageQuality, ThemeImage, THEME_IMAGE_BYTES, THEME_IMAGE_PIXELS} from '../../../../shared/interfaces/IScreenDesign';
import {t} from '../i18n/i18n';

export function targetSize(key: ThemeImage, quality: ImageQuality, width: number, height: number) {
  const scale = quality === 'high' ? 2 : 1;
  const long = (key === 'logo' ? 1024 : 1920) * scale;
  const short = (key === 'logo' ? 1024 : 1080) * scale;
  const ratio = quality === 'original' ? 1 : Math.min(1, long / Math.max(width, height), short / Math.min(width, height));
  return {width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio))};
}

export async function processImage(blob: Blob, key: ThemeImage, quality: ImageQuality): Promise<Blob> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) || blob.size > THEME_IMAGE_BYTES) {
    throw new Error(t('themeEditor.invalidImage'));
  }
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap) {
    throw new Error(t('themeEditor.invalidImage'));
  }
  try {
    if (bitmap.width * bitmap.height > THEME_IMAGE_PIXELS) {
      throw new Error(t('themeEditor.invalidImage'));
    }
    const size = targetSize(key, quality, bitmap.width, bitmap.height);
    if (size.width === bitmap.width && size.height === bitmap.height) {
      return blob;
    }
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const result = await new Promise<Blob>(resolve => canvas.toBlob(resolve, blob.type, .92));
    if (!result || result.size > THEME_IMAGE_BYTES) {
      throw new Error(t('themeEditor.invalidImage'));
    }
    return result;
  } finally {
    bitmap.close();
  }
}
