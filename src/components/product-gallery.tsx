import { forwardRef, memo, useCallback, useImperativeHandle, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { CachedImage } from './cached-image';
import { triggerHaptic } from '../lib/haptics';
import { usePreferences } from '../store/preferences-context';

export type ProductGalleryHandle = {
  selectIndex: (index: number) => void;
};

type Props = {
  productId: string;
  productName: string;
  images: string[];
  galleryWidth: number;
  saved: boolean;
  onToggleSaved: () => void;
  onZoom: (uri: string) => void;
};

export const ProductGallery = memo(
  forwardRef<ProductGalleryHandle, Props>(function ProductGallery(
    { productId, productName, images, galleryWidth, saved, onToggleSaved, onZoom },
    ref,
  ) {
    const { colors } = usePreferences();
    const listRef = useRef<FlatList<string>>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const activeIndex = Math.min(selectedIndex, Math.max(0, images.length - 1));

    const selectIndex = useCallback(
      (index: number) => {
        if (index < 0 || index >= images.length) return;
        setSelectedIndex(index);
        listRef.current?.scrollToIndex({ index, animated: true });
      },
      [images.length],
    );

    useImperativeHandle(ref, () => ({ selectIndex }), [selectIndex]);

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        const nextIndex = Math.round(event.nativeEvent.contentOffset.x / Math.max(galleryWidth, 1));
        if (nextIndex >= 0 && nextIndex < images.length) {
          setSelectedIndex(nextIndex);
        }
      },
      [galleryWidth, images.length],
    );

    return (
      <>
        <View style={[styles.imageWrap, { backgroundColor: colors.paleGreen }]}>
          <FlatList
            ref={listRef}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item, index) => `${item}:${index}`}
            onMomentumScrollEnd={handleScroll}
            getItemLayout={(_, index) => ({
              length: galleryWidth,
              offset: galleryWidth * index,
              index,
            })}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={`Zoom ${productName}, image ${index + 1}`}
                onPress={() => onZoom(item)}
                style={{ width: galleryWidth, height: '100%' }}
              >
                <CachedImage
                  uri={item}
                  label={`${productName}, image ${index + 1}`}
                  style={styles.image}
                  imageWidth={Math.round(galleryWidth)}
                  recyclingKey={`${productId}:${index}`}
                />
              </Pressable>
            )}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            accessibilityState={{ selected: saved }}
            hitSlop={4}
            onPress={() => {
              triggerHaptic('light');
              onToggleSaved();
            }}
            style={[styles.heartButton, { backgroundColor: colors.surfaceTint }]}
          >
            <Text style={[styles.heart, { color: colors.ink }, saved && { color: colors.orange }]}>
              {saved ? '♥' : '♡'}
            </Text>
          </Pressable>
          {images.length > 1 ? (
            <View style={styles.dots}>
              {images.map((_, index) => (
                <Pressable
                  key={index}
                  onPress={() => selectIndex(index)}
                  style={[
                    styles.dot,
                    index === activeIndex && [styles.dotActive, { backgroundColor: colors.green }],
                  ]}
                />
              ))}
            </View>
          ) : null}
        </View>

        {images.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            accessibilityLabel="Product images"
            contentContainerStyle={styles.gallery}
            style={styles.galleryWrap}
          >
            {images.map((image, index) => (
              <Pressable
                key={`${image}:${index}`}
                accessibilityRole="button"
                accessibilityLabel={`Show product image ${index + 1}`}
                accessibilityState={{ selected: index === activeIndex }}
                onPress={() => selectIndex(index)}
                style={[
                  styles.galleryThumbnail,
                  { borderColor: colors.line },
                  index === activeIndex && { borderColor: colors.green, borderWidth: 2 },
                ]}
              >
                <CachedImage
                  uri={image}
                  label={`${productName}, thumbnail ${index + 1}`}
                  style={styles.thumbnailImage}
                  imageWidth={64}
                />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </>
    );
  }),
);

const styles = StyleSheet.create({
  imageWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 0.96,
    maxHeight: 470,
    borderRadius: 18,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  dots: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255, 255, 255, 0.55)' },
  dotActive: { width: 18 },
  galleryWrap: { marginTop: 10, marginBottom: 4 },
  gallery: { gap: 8, paddingRight: 4 },
  galleryThumbnail: { width: 62, height: 62, borderRadius: 10, overflow: 'hidden', borderWidth: 1 },
  thumbnailImage: { width: '100%', height: '100%' },
  heartButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  heart: { fontSize: 22, lineHeight: 24 },
});
