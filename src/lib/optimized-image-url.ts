const MIN_IMAGE_WIDTH = 192;
const MAX_IMAGE_WIDTH = 1_600;

export function optimizedImageUrl(uri: string, displayWidth: number): string {
  try {
    const imageUrl = new URL(uri);
    if (!imageUrl.hostname.endsWith('unsplash.com')) return uri;
    imageUrl.searchParams.set(
      'w',
      String(Math.min(Math.max(Math.ceil(displayWidth * 2), MIN_IMAGE_WIDTH), MAX_IMAGE_WIDTH)),
    );
    imageUrl.searchParams.set('q', '72');
    imageUrl.searchParams.set('auto', 'format');
    return imageUrl.toString();
  } catch {
    return uri;
  }
}
