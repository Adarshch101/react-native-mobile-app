import { Link, router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, EmptyState, Screen, serifFont } from '../../components/store-ui';
import { ProductGallery, type ProductGalleryHandle } from '../../components/product-gallery';
import { ReviewFormSection } from '../../components/review-form';
import { useToast } from '../../components/toast';
import { useStore } from '../../store/store-context';
import { usePreferences } from '../../store/preferences-context';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import { triggerHaptic } from '../../lib/haptics';
import {
  listProductReviews,
  toggleReviewHelpful,
  type ProductReview,
  type ReviewSort,
} from '../../services/reviews-api';
import { ProductAlertControls } from '../../components/product-alerts';
import { CachedImage } from '../../components/cached-image';
import { getProduct } from '../../services/products-api';

const SWATCH_COLORS: Record<string, string> = {
  natural: '#E7DCC8',
  cream: '#F5EFE2',
  chalk: '#F2F0EA',
  oat: '#DFD4BF',
  sand: '#D4BFA3',
  olive: '#6D734F',
  moss: '#5C6F52',
  sage: '#9BAE97',
  forest: '#2E4738',
  terracotta: '#C16E50',
  clay: '#B77B62',
  rust: '#9F4F38',
  amber: '#C78A3E',
  butter: '#E8CE7A',
  clear: '#EDF2F4',
  sea: '#7FA5AE',
  ink: '#242A2F',
  black: '#1E1F20',
  white: '#FAFAFA',
  charcoal: '#434648',
};

function swatchColor(label: string): string {
  const lower = label.toLowerCase();
  for (const [key, hex] of Object.entries(SWATCH_COLORS)) {
    if (lower.includes(key)) return hex;
  }
  return '#C8C5BC';
}

const reviewSortOptions: { label: string; value: ReviewSort }[] = [
  { label: 'Newest', value: 'newest' },
  { label: 'Highest', value: 'highest' },
  { label: 'Lowest', value: 'lowest' },
  { label: 'Most helpful', value: 'helpful' },
];

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors, formatPrice } = usePreferences();
  const { showToast } = useToast();
  const { products, wishlist, toggleSaved, addProduct, recordViewed, mergeProducts, catalogLoading } = useStore();
  const product = products.find((item) => item.id === id);
  const productId = product?.id;
  const galleryRef = useRef<ProductGalleryHandle>(null);
  const galleryWidth = Math.min(width, 960) - (width >= 900 ? 64 : 32);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [zoomUri, setZoomUri] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (productId) recordViewed(productId);
  }, [productId, recordViewed]);

  useEffect(() => {
    if (!id || catalogLoading) return;
    let active = true;
    const loadDetails = async () => {
      await Promise.resolve();
      if (!active) return;
      setDetailLoading(true);
      try {
        const loadedProduct = await getProduct(id);
        if (!active) return;
        if (loadedProduct) mergeProducts([loadedProduct]);
        else setDetailError('That product is no longer available.');
      } catch (error) {
        if (active) setDetailError(errorMessage(error, 'Could not load this product.'));
      } finally {
        if (active) setDetailLoading(false);
      }
    };
    void loadDetails();
    return () => {
      active = false;
    };
  }, [id, catalogLoading, mergeProducts]);

  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [colorSelection, setColorSelection] = useState<{ productId: string; color: string } | null>(null);
  const selectedColor = colorSelection && colorSelection.productId === productId
    ? colorSelection.color
    : product?.colors[0] ?? 'Default';
  const [quantity, setQuantity] = useState(1);

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewSort, setReviewSort] = useState<ReviewSort>('newest');
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [photosOnly, setPhotosOnly] = useState(false);
  const [reviewsLoadedFor, setReviewsLoadedFor] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [detailsError, setDetailsError] = useState('');

  const refreshReviews = useCallback(async () => {
    if (!id) return;
    try {
      const loadedReviews = await listProductReviews(id, userId);
      setReviews(loadedReviews);
      setReviewsLoadedFor(`${id}:${userId ?? 'anonymous'}`);
      setReviewError('');
    } catch (error) {
      setReviewError(errorMessage(error, 'Could not load product reviews.'));
      setReviewsLoadedFor(`${id}:${userId ?? 'anonymous'}`);
    }
  }, [id, userId]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const requestKey = `${id}:${userId ?? 'anonymous'}`;
    listProductReviews(id, userId)
      .then((loadedReviews) => {
        if (!active) return;
        setReviews(loadedReviews);
        setReviewsLoadedFor(requestKey);
        setReviewError('');
      })
      .catch((error: unknown) => {
        if (active) {
          setReviewError(errorMessage(error, 'Could not load product reviews.'));
          setReviewsLoadedFor(requestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [id, userId]);

  const reviewRequestKey = `${id}:${userId ?? 'anonymous'}`;
  const reviewsLoading = reviewsLoadedFor !== reviewRequestKey;
  const visibleReviews = useMemo(() => (reviewsLoading ? [] : reviews), [reviews, reviewsLoading]);

  const sortedReviews = useMemo(() => {
    const filtered = visibleReviews.filter((review) => {
      if (starFilter !== null && review.rating !== starFilter) return false;
      if (photosOnly && !review.photos.length) return false;
      return true;
    });
    const copy = [...filtered];
    copy.sort((a, b) => {
      if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;
      if (reviewSort === 'highest') return b.rating - a.rating;
      if (reviewSort === 'lowest') return a.rating - b.rating;
      if (reviewSort === 'helpful') return b.helpfulCount - a.helpfulCount;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return copy;
  }, [photosOnly, reviewSort, starFilter, visibleReviews]);

  const ratingHistogram = useMemo(() => {
    const counts = [0, 0, 0, 0, 0]; // index 0 -> 1 star .. 4 -> 5 stars
    for (const review of visibleReviews) {
      if (review.rating >= 1 && review.rating <= 5) counts[review.rating - 1] += 1;
    }
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts[stars - 1],
      pct: visibleReviews.length ? Math.round((counts[stars - 1] / visibleReviews.length) * 100) : 0,
    }));
  }, [visibleReviews]);

  const ownReview = useMemo(
    () => visibleReviews.find((review) => review.isMine),
    [visibleReviews],
  );

  const handleToggleSaved = () => {
    if (!productId) return;
    toggleSaved(productId);
    showToast(wishlist.includes(productId) ? 'Removed from saved items.' : 'Saved for later.');
  };

  const handleZoom = (uri: string) => setZoomUri(uri);

  const handleHelpfulToggle = async (review: ProductReview) => {
    if (!user) {
      showToast('Sign in to mark reviews as helpful.');
      return;
    }
    triggerHaptic('light');
    try {
      const result = await toggleReviewHelpful(review.id);
      setReviews((current) =>
        current.map((item) =>
          item.id === review.id
            ? { ...item, isHelpful: result.voted, helpfulCount: result.helpfulCount }
            : item,
        ),
      );
    } catch (helpfulError) {
      setReviewError(errorMessage(helpfulError, 'Could not update helpful vote.'));
    }
  };

  const handleShare = async () => {
    if (!product) return;
    try {
      await Share.share({
        message: `Take a look at ${product.name} (${formatPrice(product.price)}) on Goodkind — goodkind://product/${product.id}`,
      });
    } catch {
      // Ignore share cancellation.
    }
  };

  if (!product) {
    if (catalogLoading || detailLoading) {
      return (
        <Screen>
          <Text style={[styles.loadingProduct, { color: colors.muted }]}>Loading product details…</Text>
        </Screen>
      );
    }
    return (
      <Screen>
        <EmptyState
          icon="⌕"
          title="We couldn’t find that one."
          description={detailError || 'It may have moved on. Take a look at the rest of the collection.'}
          action={<ActionButton title="Browse the collection" onPress={() => router.replace('/shop')} />}
        />
      </Screen>
    );
  }

  const saved = wishlist.includes(product.id);
  const selectedStock = product.variants?.find((variant) => variant.color === selectedColor)?.stockQuantity
    ?? product.stockQuantity;
  const lowStock =
    selectedStock !== undefined &&
    selectedStock !== null &&
    selectedStock > 0 &&
    selectedStock <= 5;
  const productImages = product.images?.length ? product.images : [product.image];

  const selectGalleryIndex = (index: number) => {
    galleryRef.current?.selectIndex(index);
  };

  const handleAddToCart = () => {
    if (selectedStock === 0) return;
    triggerHaptic('success');
    const finish = selectedColor || product.colors[0] || 'Default';
    const maxQty = selectedStock !== undefined && selectedStock !== null ? Math.min(50, selectedStock) : 50;
    const safeQty = Math.min(quantity, maxQty);
    addProduct(product.id, finish, safeQty);
    showToast({
      message: `Added ${safeQty} × ${product.name} to cart.`,
      actionLabel: 'View cart',
      onAction: () => router.push('/cart'),
    });
  };

  return (
    <View style={[styles.outer, { backgroundColor: colors.paper }]}>
      <Screen keyboardAware edges={['top', 'left', 'right']} contentStyle={styles.scrollPad}>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
            <Text style={[styles.backText, { color: colors.green }]}>←  Back to the good stuff</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Share ${product.name}`}
            onPress={() => void handleShare()}
            style={styles.shareBtn}
          >
            <Text style={[styles.shareText, { color: colors.green }]}>Share ↗</Text>
          </Pressable>
        </View>

        <ProductGallery
          ref={galleryRef}
          productId={product.id}
          productName={product.name}
          images={productImages}
          galleryWidth={galleryWidth}
          saved={saved}
          onToggleSaved={handleToggleSaved}
          onZoom={handleZoom}
        />

        <View style={styles.content}>
          <View style={styles.badgeRow}>
            {product.badge ? (
              <Text style={[styles.badge, { color: colors.green, backgroundColor: colors.paleGreen }]}>
                {product.badge.toUpperCase()}
              </Text>
            ) : null}
            {lowStock ? (
              <Text style={[styles.lowStockBadge, { color: '#FFFFFF', backgroundColor: colors.orange }]}>
                ONLY {selectedStock} LEFT
              </Text>
            ) : null}
          </View>
          <Text style={[styles.category, { color: colors.muted }]}>{product.category.toUpperCase()}</Text>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.ink }]}>{product.name}</Text>
            <Text style={[styles.price, { color: colors.ink }]}>{formatPrice(product.price)}</Text>
          </View>
          <Text style={[styles.description, { color: colors.muted }]}>{product.description}</Text>

          <Text style={[styles.optionTitle, { color: colors.ink }]}>Choose a finish: {selectedColor}</Text>
          <View style={styles.colors}>
            {product.colors.map((color) => {
              const isSelected = selectedColor === color;
              return (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    triggerHaptic('light');
                    setColorSelection({ productId: product.id, color });
                    const variantInfo = product.variants?.find((v) => v.color === color);
                    const nextStock = variantInfo?.stockQuantity ?? product.stockQuantity;
                    if (nextStock !== undefined && nextStock !== null) {
                      setQuantity((current) => Math.min(current, nextStock > 0 ? Math.min(50, nextStock) : 1));
                    }
                    const variantImage = variantInfo?.imageUrl;
                    if (variantImage) {
                      const matchIdx = productImages.indexOf(variantImage);
                      if (matchIdx >= 0) selectGalleryIndex(matchIdx);
                    }
                  }}
                  style={[
                    styles.colorOption,
                    { backgroundColor: colors.white, borderColor: colors.line },
                    isSelected && { backgroundColor: colors.green, borderColor: colors.green },
                  ]}
                >
                  <View
                    style={[
                      styles.swatchDot,
                      {
                        backgroundColor: swatchColor(color),
                        borderColor: isSelected ? '#FFFFFF' : 'rgba(0,0,0,0.18)',
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.colorText,
                      { color: colors.muted },
                      isSelected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                    ]}
                  >
                    {color}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.quantityRow}>
            <Text style={[styles.optionTitle, { color: colors.ink }]}>Quantity</Text>
            <View style={[styles.quantity, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
                disabled={quantity <= 1}
                hitSlop={4}
                onPress={() => {
                  triggerHaptic('light');
                  setQuantity((current) => Math.max(1, current - 1));
                }}
                style={[styles.quantityButton, quantity <= 1 && styles.disabled]}
              >
                <Text style={[styles.quantityText, { color: colors.ink }]}>−</Text>
              </Pressable>
              <Text style={[styles.quantityValue, { color: colors.ink }]}>{quantity}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                disabled={quantity >= Math.min(50, selectedStock ?? 50)}
                hitSlop={4}
                onPress={() => {
                  triggerHaptic('light');
                  const maxQty = Math.min(50, selectedStock ?? 50);
                  setQuantity((current) => Math.min(current + 1, maxQty));
                }}
                style={[
                  styles.quantityButton,
                  quantity >= Math.min(50, selectedStock ?? 50) && styles.disabled,
                ]}
              >
                <Text style={[styles.quantityText, { color: colors.ink }]}>＋</Text>
              </Pressable>
            </View>
          </View>

          <View style={[styles.materials, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.materialTitle, { color: colors.ink }]}>Good to know</Text>
            <DetailRow label="Materials" value={product.materials} />
            {product.maker ? <DetailRow label="Maker" value={product.maker} /> : null}
            {product.origin ? <DetailRow label="Origin" value={product.origin} /> : null}
            {product.dimensions ? <DetailRow label="Dimensions" value={product.dimensions} /> : null}
            {product.care ? <DetailRow label="Care" value={product.care} /> : null}
            {!product.maker && !product.origin ? (
              <Text style={[styles.materialText, { color: colors.muted }]}>Maker and origin details have not been supplied.</Text>
            ) : null}
            {product.impactClaim && product.impactEvidenceUrl?.trim() &&
            /^https:\/\/\S+$/i.test(product.impactEvidenceUrl.trim()) ? (
              <View style={[styles.impact, { borderTopColor: colors.line }]}>
                <Text style={[styles.impactText, { color: colors.ink }]}>{product.impactClaim}</Text>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => {
                    const evidenceUrl = product.impactEvidenceUrl?.trim();
                    if (!evidenceUrl) return;
                    Linking.openURL(evidenceUrl).catch(() => {
                      setDetailsError('Could not open the supporting impact documentation.');
                    });
                  }}
                >
                  <Text style={[styles.evidenceLink, { color: colors.green }]}>View supporting documentation ↗</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={[styles.materialText, { color: colors.muted }]}>
                {product.impactClaim
                  ? 'An impact claim is withheld until supporting documentation is supplied.'
                  : 'No evidence-backed sourcing or impact claim has been supplied.'}
              </Text>
            )}
          </View>

          <View style={[styles.buyingInfo, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.materialTitle, { color: colors.ink }]}>Before you order</Text>
            <DetailRow
              label="Availability"
              value={selectedStock === undefined || selectedStock === null
                ? 'Stock information has not been supplied.'
                : selectedStock === 0
                  ? 'Currently out of stock.'
                  : lowStock
                    ? `Only ${selectedStock} left — order soon.`
                    : `${selectedStock} available.`}
            />
            <DetailRow label="Delivery" value={product.deliverySummary?.trim() || 'Delivery timing has not been provided.'} />
            <DetailRow label="Returns" value={product.returnsSummary?.trim() || 'Returns information has not been provided.'} />
            <Text style={[styles.buyingNote, { color: colors.muted }]}>Orders are requests only; payment is not collected in this app.</Text>
          </View>
          {detailsError ? <Text accessibilityRole="alert" style={[styles.detailsError, { color: colors.danger }]}>{detailsError}</Text> : null}
          <ProductAlertControls key={`${product.id}:${userId ?? 'anonymous'}`} product={product} />
          <Text style={[styles.localNotice, { color: colors.muted }]}>Tap any product image to view full screen.</Text>
        </View>

        <View style={[styles.reviews, { backgroundColor: colors.white, borderColor: colors.line }]}>
          <Text style={[styles.reviewsTitle, { color: colors.ink }]}>Reviews</Text>
          <Text style={[styles.reviewSummary, { color: colors.muted }]}>
            {visibleReviews.length
              ? `${(visibleReviews.reduce((total, review) => total + review.rating, 0) / visibleReviews.length).toFixed(1)} out of 5 · ${visibleReviews.length} ${visibleReviews.length === 1 ? 'review' : 'reviews'}`
              : 'No reviews yet'}
          </Text>

          {visibleReviews.length > 0 ? (
            <View style={styles.histogram}>
              {ratingHistogram.map((row) => {
                const selected = starFilter === row.stars;
                return (
                  <Pressable
                    key={row.stars}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${row.stars} star reviews (${row.count})`}
                    accessibilityState={{ selected }}
                    onPress={() => setStarFilter((current) => (current === row.stars ? null : row.stars))}
                    style={[styles.histRow, selected && { opacity: 1 }]}
                  >
                    <Text style={[styles.histLabel, { color: selected ? colors.green : colors.muted }]}>
                      {row.stars}★
                    </Text>
                    <View style={[styles.histTrack, { backgroundColor: colors.line }]}>
                      <View
                        style={[
                          styles.histFill,
                          { width: `${row.pct}%`, backgroundColor: selected ? colors.green : colors.orange },
                        ]}
                      />
                    </View>
                    <Text style={[styles.histCount, { color: colors.muted }]}>{row.count}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {visibleReviews.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortRow}>
              {reviewSortOptions.map((option) => {
                const selected = reviewSort === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setReviewSort(option.value)}
                    style={[
                      styles.sortChip,
                      { backgroundColor: colors.paper, borderColor: colors.line },
                      selected && { backgroundColor: colors.green, borderColor: colors.green },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sortChipText,
                        { color: colors.ink },
                        selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
              {visibleReviews.some((r) => r.photos.length > 0) ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: photosOnly }}
                  onPress={() => setPhotosOnly((v) => !v)}
                  style={[
                    styles.sortChip,
                    { backgroundColor: colors.paper, borderColor: colors.line },
                    photosOnly && { backgroundColor: colors.green, borderColor: colors.green },
                  ]}
                >
                  <Text
                    style={[
                      styles.sortChipText,
                      { color: colors.ink },
                      photosOnly && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                    ]}
                  >
                    {photosOnly ? '✓ With photos' : 'With photos'}
                  </Text>
                </Pressable>
              ) : null}
              {starFilter !== null || photosOnly ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setStarFilter(null);
                    setPhotosOnly(false);
                  }}
                  style={[styles.sortChip, { borderColor: colors.line }]}
                >
                  <Text style={[styles.sortChipText, { color: colors.green }]}>Clear filters</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          ) : null}

          {reviewsLoading ? <Text style={[styles.reviewNote, { color: colors.muted }]}>Loading reviews…</Text> : null}
          {sortedReviews.map((review) => (
            <View key={review.id} style={[styles.reviewCard, { borderTopColor: colors.line }]}>
              <Text style={[styles.reviewStars, { color: colors.orange }]}>
                {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
              </Text>
              <Text style={[styles.verifiedReview, { color: colors.green }]}>✓ Verified purchase</Text>
              <Text style={[styles.reviewAuthor, { color: colors.ink }]}>
                {review.authorName}{review.isMine ? ' · You' : ''}
              </Text>
              <Text style={[styles.reviewComment, { color: colors.muted }]}>{review.comment}</Text>
              {review.photos.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewPhotos}>
                  {review.photos.map((photoUri, photoIndex) => (
                    <Pressable
                      key={`${photoUri}:${photoIndex}`}
                      onPress={() => setZoomUri(photoUri)}
                      style={[styles.reviewPhotoThumb, { borderColor: colors.line }]}
                    >
                      <CachedImage uri={photoUri} label={`Review photo ${photoIndex + 1}`} style={styles.thumbnailImage} imageWidth={120} />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: review.isHelpful }}
                onPress={() => void handleHelpfulToggle(review)}
                style={[
                  styles.helpfulButton,
                  { borderColor: colors.line },
                  review.isHelpful && { backgroundColor: colors.paleGreen, borderColor: colors.green },
                ]}
              >
                <Text style={[styles.helpfulText, { color: review.isHelpful ? colors.green : colors.muted }]}>
                  👍 Helpful{review.helpfulCount ? ` (${review.helpfulCount})` : ''}
                </Text>
              </Pressable>
            </View>
          ))}

          {user ? (
            <ReviewFormSection
              productId={product.id}
              ownReview={ownReview}
              disabled={reviewsLoading}
              onSaved={refreshReviews}
            />
          ) : (
            <View style={[styles.reviewForm, { borderTopColor: colors.line }]}>
              <Text style={[styles.reviewNote, { color: colors.muted }]}>Sign in to review products you’ve purchased.</Text>
              <Link href="/account" style={[styles.signInLink, { color: colors.green }]}>Sign in to leave a review →</Link>
              {reviewError ? <Text style={[styles.reviewError, { color: colors.danger }]}>{reviewError}</Text> : null}
            </View>
          )}
        </View>
      </Screen>

      {/* Sticky Add-to-Cart bottom bar */}
      <View
        style={[
          styles.stickyBar,
          {
            backgroundColor: colors.white,
            borderTopColor: colors.line,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.stickyPriceCol}>
          <Text style={[styles.stickyLabel, { color: colors.muted }]}>
            {quantity} × {selectedColor}
          </Text>
          <Text style={[styles.stickyPrice, { color: colors.ink }]}>
            {formatPrice(product.price * quantity)}
          </Text>
        </View>
        <View style={styles.stickyCta}>
          <ActionButton
            title={selectedStock === 0 ? 'Out of stock' : 'Add to cart'}
            onPress={handleAddToCart}
            disabled={selectedStock === 0}
          />
        </View>
      </View>

      {/* Fullscreen zoomable image modal */}
      <Modal
        visible={Boolean(zoomUri)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setZoomed(false);
          setZoomUri(null);
        }}
      >
        <View style={styles.zoomBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close full screen image"
            onPress={() => {
              setZoomed(false);
              setZoomUri(null);
            }}
            style={[styles.zoomClose, { top: Math.max(insets.top, 16) }]}
          >
            <Text style={styles.zoomCloseText}>×</Text>
          </Pressable>
          {zoomUri ? (
            <ScrollView
              maximumZoomScale={3}
              minimumZoomScale={1}
              centerContent
              contentContainerStyle={styles.zoomScrollContent}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel="Toggle zoom"
                onPress={() => setZoomed((z) => !z)}
                style={[styles.zoomImageFrame, zoomed && styles.zoomedFrame]}
              >
                <CachedImage
                  uri={zoomUri}
                  label={product.name}
                  style={styles.image}
                  contentFit="contain"
                  imageWidth={800}
                />
              </Pressable>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = usePreferences();
  return (
    <View style={[styles.detailRow, { borderTopColor: colors.line }]}>
      <Text style={[styles.detailLabel, { color: colors.ink }]}>{label}</Text>
      <Text style={[styles.materialText, { color: colors.muted }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1 },
  scrollPad: { paddingBottom: 112 },
  loadingProduct: { fontSize: 14, paddingVertical: 35, textAlign: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  back: { minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 14, fontWeight: '700' },
  shareBtn: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  shareText: { fontSize: 13.5, fontWeight: '700' },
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
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  dotActive: {
    width: 18,
  },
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
  content: { paddingTop: 18 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  lowStockBadge: {
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  category: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  title: { flex: 1, fontFamily: serifFont, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  price: { fontSize: 19, fontWeight: '700', marginTop: 4 },
  description: { fontSize: 14, lineHeight: 22, marginTop: 10 },
  optionTitle: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 18 },
  colorOption: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 13,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
  },
  colorText: { fontSize: 13, fontWeight: '600' },
  quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  quantity: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
  },
  quantityButton: { minWidth: 42, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  quantityText: { fontSize: 19 },
  quantityValue: { minWidth: 32, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  materials: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    marginBottom: 14,
  },
  materialTitle: { fontSize: 14, fontWeight: '700' },
  materialText: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  detailRow: { borderTopWidth: 1, paddingTop: 10, marginTop: 10 },
  detailLabel: { fontSize: 12, fontWeight: '700' },
  impact: { borderTopWidth: 1, paddingTop: 10, marginTop: 10 },
  impactText: { fontSize: 13, lineHeight: 19 },
  evidenceLink: { fontSize: 13, fontWeight: '700', marginTop: 8 },
  buyingInfo: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    marginBottom: 16,
  },
  buyingNote: { fontSize: 12, lineHeight: 18, marginTop: 10 },
  detailsError: { fontSize: 13, marginBottom: 10 },
  localNotice: { fontSize: 12, textAlign: 'center', marginTop: 10 },
  reviews: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginTop: 22,
  },
  reviewsTitle: { fontFamily: serifFont, fontSize: 22 },
  reviewSummary: { fontSize: 13, marginTop: 5, marginBottom: 12 },
  histogram: { gap: 6, marginBottom: 14 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  histLabel: { width: 28, fontSize: 12, fontWeight: '600' },
  histTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  histFill: { height: '100%', borderRadius: 4 },
  histCount: { width: 24, fontSize: 12, textAlign: 'right' },
  sortRow: { gap: 8, paddingBottom: 12 },
  sortChip: { minHeight: 34, justifyContent: 'center', borderWidth: 1, borderRadius: 17, paddingHorizontal: 12 },
  sortChipText: { fontSize: 12, fontWeight: '600' },
  reviewCard: { borderTopWidth: 1, paddingVertical: 12 },
  reviewStars: { fontSize: 14 },
  verifiedReview: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  reviewAuthor: { fontSize: 13, fontWeight: '700', marginTop: 5 },
  reviewComment: { fontSize: 14, lineHeight: 20, marginTop: 5 },
  reviewPhotos: { gap: 8, paddingTop: 10 },
  reviewPhotoThumb: { width: 68, height: 68, borderRadius: 10, overflow: 'hidden', borderWidth: 1 },
  helpfulButton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  helpfulText: { fontSize: 12, fontWeight: '600' },
  reviewForm: { borderTopWidth: 1, paddingTop: 14, marginTop: 6 },
  reviewFormTitle: { fontSize: 15, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', gap: 4, marginTop: 8, marginBottom: 12 },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ratingStar: { fontSize: 28 },
  photoInput: { minHeight: 68 },
  reviewError: { fontSize: 13, lineHeight: 19, marginBottom: 10 },
  reviewMessage: { fontSize: 13, marginBottom: 10 },
  reviewNote: { fontSize: 12, lineHeight: 18, marginTop: 9 },
  deleteButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  deleteReview: { fontSize: 13, fontWeight: '700' },
  signInLink: { fontSize: 14, fontWeight: '700', marginTop: 10 },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  stickyPriceCol: { minWidth: 96 },
  stickyLabel: { fontSize: 11, fontWeight: '600' },
  stickyPrice: { fontSize: 19, fontWeight: '700' },
  stickyCta: { flex: 1 },
  zoomBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomClose: {
    position: 'absolute',
    right: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  zoomCloseText: { color: '#FFFFFF', fontSize: 28, lineHeight: 30 },
  zoomScrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  zoomImageFrame: { width: '100%', aspectRatio: 1 },
  zoomedFrame: { transform: [{ scale: 1.8 }] },
});
