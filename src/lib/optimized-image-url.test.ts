import { describe, expect, it } from 'vitest';
import { optimizedImageUrl } from './optimized-image-url';

describe('optimized image URL', () => {
  it('requests a resized, compressed Unsplash image based on the rendered width', () => {
    const result = new URL(optimizedImageUrl(
      'https://images.unsplash.com/photo-123?fit=crop&w=1200&q=85',
      220,
    ));

    expect(result.searchParams.get('w')).toBe('440');
    expect(result.searchParams.get('q')).toBe('72');
    expect(result.searchParams.get('auto')).toBe('format');
  });

  it('bounds tiny and oversized requests and leaves other image hosts unchanged', () => {
    const small = new URL(optimizedImageUrl('https://images.unsplash.com/photo-123', 48));
    const large = new URL(optimizedImageUrl('https://images.unsplash.com/photo-123', 2_000));
    const external = 'https://cdn.example.com/image.webp?width=100';

    expect(small.searchParams.get('w')).toBe('192');
    expect(large.searchParams.get('w')).toBe('1600');
    expect(optimizedImageUrl(external, 300)).toBe(external);
  });
});
