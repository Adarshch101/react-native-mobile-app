import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { optimizedImageUrl } from '../lib/optimized-image-url';
import { recordPerformance } from '../lib/performance-monitor';

export function CachedImage({
  uri,
  label,
  style,
  containerStyle,
  contentFit = 'cover',
  imageWidth = 720,
  recyclingKey,
}: {
  uri: string;
  label: string;
  style: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  contentFit?: 'cover' | 'contain' | 'fill';
  imageWidth?: number;
  recyclingKey?: string;
}) {
  const [loadedUri, setLoadedUri] = useState('');
  const [failedUri, setFailedUri] = useState('');
  const imageUri = optimizedImageUrl(uri, imageWidth);
  const imageStartedAt = useRef(0);
  const loaded = loadedUri === imageUri;
  const failed = failedUri === imageUri;

  useEffect(() => {
    imageStartedAt.current = Date.now();
  }, [imageUri]);

  return (
    <View style={[styles.frame, containerStyle ?? styles.fill]}>
      {failed ? (
        <View accessibilityLabel={`${label} image unavailable`} style={styles.fallback}>
          <Text style={styles.fallbackGlyph}>✳</Text>
          <Text style={styles.fallbackText}>Image unavailable</Text>
        </View>
      ) : (
        <>
          <Image
            source={{ uri: imageUri }}
            style={style}
            contentFit={contentFit}
            cachePolicy="memory-disk"
            allowDownscaling
            transition={160}
            recyclingKey={recyclingKey ?? uri}
            accessibilityLabel={label}
            onLoadStart={() => {
              imageStartedAt.current = Date.now();
            }}
            onLoad={() => {
              if (imageStartedAt.current > 0) {
                recordPerformance('image.load', Date.now() - imageStartedAt.current);
              }
              setLoadedUri(imageUri);
            }}
            onError={() => {
              if (imageStartedAt.current > 0) {
                recordPerformance('image.load', Date.now() - imageStartedAt.current, 'error');
              }
              setFailedUri(imageUri);
            }}
          />
          {!loaded ? (
            <View pointerEvents="none" style={styles.loading}>
              <ActivityIndicator size="small" color="#3D5946" />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: '#E8ECE5' },
  fill: { width: '100%', height: '100%' },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8ECE5' },
  fallbackGlyph: { color: '#3D5946', fontSize: 25 },
  fallbackText: { color: '#777B72', fontSize: 12, marginTop: 4 },
});
