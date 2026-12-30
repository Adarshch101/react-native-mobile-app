import { Link, router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatMoney } from '../../data/products';
import { ActionButton, EmptyState, Screen, TextField, serifFont, theme } from '../../components/store-ui';
import { useStore } from '../../store/store-context';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../lib/error-message';
import { deleteProductReview, listProductReviews, saveProductReview, type ProductReview } from '../../services/reviews-api';
import { ProductAlertControls } from '../../components/product-alerts';
import { CachedImage } from '../../components/cached-image';
import { getProduct } from '../../services/products-api';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { products, wishlist, toggleSaved, addProduct, recordViewed, mergeProducts, catalogLoading } = useStore();
  const product = products.find((item) => item.id === id);
  const productId = product?.id;
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedImage, setSelectedImage] = useState(0);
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
  const [colorSelection, setColorSelection] = useState<{ productId: string; color: string } | null>(null);
  const selectedColor = colorSelection && colorSelection.productId === productId
    ? colorSelection.color
    : product?.colors[0] ?? 'Default';
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewsLoadedFor, setReviewsLoadedFor] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [detailsError, setDetailsError] = useState('');

  const refreshReviews = async () => {
    if (!id) return;
    try {
      const loadedReviews = await listProductReviews(id);
      setReviews(loadedReviews);
      setReviewsLoadedFor(`${id}:${user?.id ?? 'anonymous'}`);
      const ownReview = loadedReviews.find((review) => review.isMine);
      setReviewComment(ownReview?.comment ?? '');
      setReviewRating(ownReview?.rating ?? 5);
      setReviewError('');
    } catch (error) {
      setReviewError(errorMessage(error, 'Could not load product reviews.'));
      setReviewsLoadedFor(`${id}:${user?.id ?? 'anonymous'}`);
    }
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    const requestKey = `${id}:${user?.id ?? 'anonymous'}`;
    listProductReviews(id)
      .then((loadedReviews) => {
        if (!active) return;
        setReviews(loadedReviews);
        setReviewsLoadedFor(requestKey);
        const ownReview = loadedReviews.find((review) => review.isMine);
        setReviewComment(ownReview?.comment ?? '');
        setReviewRating(ownReview?.rating ?? 5);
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
  }, [id, user?.id]);
  const reviewRequestKey = `${id}:${user?.id ?? 'anonymous'}`;
  const reviewsLoading = reviewsLoadedFor !== reviewRequestKey;
  const visibleReviews = reviewsLoading ? [] : reviews;

  const submitReview = async () => {
    if (!product) return;
    setReviewBusy(true);
    setReviewError('');
    setReviewMessage('');
    try {
      const ownReview = visibleReviews.find((review) => review.isMine);
      await saveProductReview(product.id, reviewRating, reviewComment, ownReview?.id);
      setReviewMessage('Your verified-buyer review was saved.');
      await refreshReviews();
    } catch (error) {
      setReviewError(errorMessage(error, 'Could not save your review.'));
    } finally {
      setReviewBusy(false);
    }
  };

  const removeReview = async () => {
    const ownReview = visibleReviews.find((review) => review.isMine);
    if (!ownReview) return;
    setReviewBusy(true);
    setReviewError('');
    try {
      await deleteProductReview(ownReview.id);
      setReviewComment('');
      setReviewRating(5);
      setReviewMessage('Your review was removed.');
      await refreshReviews();
    } catch (error) {
      setReviewError(errorMessage(error, 'Could not remove your review.'));
    } finally {
      setReviewBusy(false);
    }
  };

  if (!product) {
    if (catalogLoading || detailLoading) {
      return (
        <Screen>
          <Text style={styles.loadingProduct}>Loading product details…</Text>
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
  const productImages = product.images?.length ? product.images : [product.image];
  const activeImageIndex = Math.min(selectedImage, productImages.length - 1);
  const activeImage = productImages[activeImageIndex];

  return (
    <Screen keyboardAware>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←  Back to the good stuff</Text>
      </Pressable>
      <View style={styles.imageWrap}>
        <CachedImage uri={activeImage} label={`${product.name}, image ${activeImageIndex + 1}`} style={styles.image} imageWidth={960} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          accessibilityState={{ selected: saved }}
          hitSlop={4}
          onPress={() => toggleSaved(product.id)}
          style={styles.heartButton}
        >
          <Text style={[styles.heart, saved && styles.saved]}>{saved ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      {productImages.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Product images"
          contentContainerStyle={styles.gallery}
          style={styles.galleryWrap}
        >
          {productImages.map((image, index) => (
            <Pressable
              key={`${image}:${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Show product image ${index + 1}`}
              accessibilityState={{ selected: index === activeImageIndex }}
              onPress={() => setSelectedImage(index)}
              style={[styles.galleryThumbnail, index === activeImageIndex && styles.gallerySelected]}
            >
              <CachedImage uri={image} label={`${product.name}, thumbnail ${index + 1}`} style={styles.thumbnailImage} imageWidth={128} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.content}>
        {product.badge ? <Text style={styles.badge}>{product.badge.toUpperCase()}</Text> : null}
        <Text style={styles.category}>{product.category.toUpperCase()}</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{product.name}</Text>
          <Text style={styles.price}>{formatMoney(product.price)}</Text>
        </View>
        <Text style={styles.description}>{product.description}</Text>

        <Text style={styles.optionTitle}>Choose a finish</Text>
        <View style={styles.colors}>
          {product.colors.map((color) => (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedColor === color }}
              onPress={() => setColorSelection({ productId: product.id, color })}
              style={[styles.colorOption, selectedColor === color && styles.colorSelected]}
            >
              <Text style={[styles.colorText, selectedColor === color && styles.colorTextSelected]}>
                {color}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.quantityRow}>
          <Text style={styles.optionTitle}>Quantity</Text>
          <View style={styles.quantity}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease quantity"
              disabled={quantity <= 1}
              hitSlop={4}
              onPress={() => setQuantity((current) => Math.max(1, current - 1))}
              style={[styles.quantityButton, quantity <= 1 && styles.disabled]}
            >
              <Text style={styles.quantityText}>−</Text>
            </Pressable>
            <Text style={styles.quantityValue}>{quantity}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase quantity"
              disabled={selectedStock !== undefined &&
                selectedStock !== null &&
                quantity >= selectedStock}
              hitSlop={4}
              onPress={() => setQuantity((current) => Math.min(
                current + 1,
                selectedStock === undefined || selectedStock === null
                  ? current + 1
                  : selectedStock,
              ))}
              style={[
                styles.quantityButton,
                selectedStock !== undefined &&
                  selectedStock !== null &&
                  quantity >= selectedStock &&
                  styles.disabled,
              ]}
            >
              <Text style={styles.quantityText}>＋</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.materials}>
          <Text style={styles.materialTitle}>Good to know</Text>
          <DetailRow label="Materials" value={product.materials} />
          {product.maker ? <DetailRow label="Maker" value={product.maker} /> : null}
          {product.origin ? <DetailRow label="Origin" value={product.origin} /> : null}
          {product.dimensions ? <DetailRow label="Dimensions" value={product.dimensions} /> : null}
          {product.care ? <DetailRow label="Care" value={product.care} /> : null}
          {!product.maker && !product.origin ? (
            <Text style={styles.materialText}>Maker and origin details have not been supplied.</Text>
          ) : null}
          {product.impactClaim && product.impactEvidenceUrl?.trim() &&
          /^https:\/\/\S+$/i.test(product.impactEvidenceUrl.trim()) ? (
            <View style={styles.impact}>
              <Text style={styles.impactText}>{product.impactClaim}</Text>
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
                <Text style={styles.evidenceLink}>View supporting documentation ↗</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.materialText}>
              {product.impactClaim
                ? 'An impact claim is withheld until supporting documentation is supplied.'
                : 'No evidence-backed sourcing or impact claim has been supplied.'}
            </Text>
          )}
        </View>
        <View style={styles.buyingInfo}>
          <Text style={styles.materialTitle}>Before you order</Text>
          <DetailRow
            label="Availability"
            value={selectedStock === undefined || selectedStock === null
              ? 'Stock information has not been supplied.'
              : selectedStock === 0
                ? 'Currently out of stock.'
                : `${selectedStock} available.`}
          />
          <DetailRow label="Delivery" value={product.deliverySummary?.trim() || 'Delivery timing has not been provided.'} />
          <DetailRow label="Returns" value={product.returnsSummary?.trim() || 'Returns information has not been provided.'} />
          <Text style={styles.buyingNote}>Orders are requests only; payment is not collected in this app.</Text>
        </View>
        {detailsError ? <Text accessibilityRole="alert" style={styles.detailsError}>{detailsError}</Text> : null}
        <ProductAlertControls key={`${product.id}:${user?.id ?? 'anonymous'}`} product={product} />
        <ActionButton
          title={selectedStock === 0
            ? 'Currently unavailable'
            : `Add to cart · ${formatMoney(product.price * quantity)}`}
          onPress={() => {
            for (let count = 0; count < quantity; count += 1) {
              addProduct(product.id, selectedColor || product.colors[0] || 'Default');
            }
            router.push('/cart');
          }}
          disabled={selectedStock === 0}
        />
        <Text style={styles.localNotice}>Product information and prices are loaded from Supabase.</Text>
      </View>
      <View style={styles.reviews}>
        <Text style={styles.reviewsTitle}>Reviews</Text>
        <Text style={styles.reviewSummary}>
          {visibleReviews.length
            ? `${(visibleReviews.reduce((total, review) => total + review.rating, 0) / visibleReviews.length).toFixed(1)} out of 5 · ${visibleReviews.length} ${visibleReviews.length === 1 ? 'review' : 'reviews'}`
            : 'No reviews yet'}
        </Text>
        {reviewsLoading ? <Text style={styles.reviewNote}>Loading reviews…</Text> : null}
        {visibleReviews.map((review) => (
          <View key={review.id} style={styles.reviewCard}>
            <Text style={styles.reviewStars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text>
            <Text style={styles.verifiedReview}>✓ Verified purchase</Text>
            <Text style={styles.reviewAuthor}>{review.authorName}{review.isMine ? ' · You' : ''}</Text>
            <Text style={styles.reviewComment}>{review.comment}</Text>
          </View>
        ))}
        {user ? (
          <View style={styles.reviewForm}>
            <Text style={styles.reviewFormTitle}>
              {visibleReviews.some((review) => review.isMine) ? 'Update your review' : 'Bought this? Leave a review'}
            </Text>
            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((rating) => (
                <Pressable
                  key={rating}
                  accessibilityRole="button"
                  accessibilityLabel={`${rating} star${rating === 1 ? '' : 's'}`}
                  accessibilityState={{ selected: reviewRating === rating }}
                  onPress={() => setReviewRating(rating)}
                  style={styles.starButton}
                >
                  <Text style={[styles.ratingStar, rating <= reviewRating && styles.ratingStarSelected]}>★</Text>
                </Pressable>
              ))}
            </View>
            <TextField
              label="Your review"
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
              maxLength={2000}
              placeholder="Share what you think…"
              accessibilityLabel="Your review"
            />
            {reviewError ? <Text accessibilityRole="alert" style={styles.reviewError}>{reviewError}</Text> : null}
            {reviewMessage ? <Text style={styles.reviewMessage}>{reviewMessage}</Text> : null}
            <ActionButton
              title={reviewBusy ? 'Please wait…' : 'Submit review'}
              onPress={submitReview}
              disabled={reviewBusy || reviewsLoading}
            />
            {visibleReviews.some((review) => review.isMine) ? (
              <Pressable accessibilityRole="button" onPress={removeReview} disabled={reviewBusy} style={styles.deleteButton}>
                <Text style={styles.deleteReview}>Delete my review</Text>
              </Pressable>
            ) : null}
            <Text style={styles.reviewNote}>Reviews are available to customers who ordered this product.</Text>
          </View>
        ) : (
          <View style={styles.reviewForm}>
            <Text style={styles.reviewNote}>Sign in to review products you’ve purchased.</Text>
            <Link href="/account" style={styles.signInLink}>Sign in to leave a review →</Link>
            {reviewError ? <Text style={styles.reviewError}>{reviewError}</Text> : null}
          </View>
        )}
      </View>
    </Screen>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.materialText}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingProduct: { color: theme.muted, fontSize: 14, paddingVertical: 35, textAlign: 'center' },
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { color: theme.green, fontSize: 14, fontWeight: '700' },
  imageWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 0.96,
    maxHeight: 470,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: theme.paleGreen,
  },
  image: { width: '100%', height: '100%' },
  galleryWrap: { marginTop: 10, marginBottom: 4 },
  gallery: { gap: 8, paddingRight: 4 },
  galleryThumbnail: { width: 62, height: 62, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: theme.line },
  gallerySelected: { borderColor: theme.green, borderWidth: 2 },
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
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  heart: { color: theme.ink, fontSize: 22, lineHeight: 24 },
  saved: { color: theme.orange },
  content: { paddingTop: 18 },
  badge: {
    alignSelf: 'flex-start',
    color: theme.green,
    backgroundColor: theme.paleGreen,
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 10,
  },
  category: { color: theme.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  title: { flex: 1, color: theme.ink, fontFamily: serifFont, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  price: { color: theme.ink, fontSize: 19, fontWeight: '700', marginTop: 4 },
  description: { color: theme.muted, fontSize: 14, lineHeight: 22, marginTop: 10 },
  optionTitle: { color: theme.ink, fontSize: 14, fontWeight: '700', marginTop: 4 },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 18 },
  colorOption: {
    minHeight: 40,
    justifyContent: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 20,
    paddingHorizontal: 15,
  },
  colorSelected: { backgroundColor: theme.green, borderColor: theme.green },
  colorText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  colorTextSelected: { color: theme.white },
  quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  quantity: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 12,
  },
  quantityButton: { minWidth: 42, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  quantityText: { color: theme.ink, fontSize: 19 },
  quantityValue: { minWidth: 32, color: theme.ink, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  materials: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 15,
    marginBottom: 14,
  },
  materialTitle: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  materialText: { color: theme.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  detailRow: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 10, marginTop: 10 },
  detailLabel: { color: theme.ink, fontSize: 12, fontWeight: '700' },
  impact: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 10, marginTop: 10 },
  impactText: { color: theme.ink, fontSize: 13, lineHeight: 19 },
  evidenceLink: { color: theme.green, fontSize: 13, fontWeight: '700', marginTop: 8 },
  buyingInfo: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 15,
    marginBottom: 16,
  },
  buyingNote: { color: theme.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  detailsError: { color: theme.danger, fontSize: 13, marginBottom: 10 },
  localNotice: { color: theme.muted, fontSize: 12, textAlign: 'center', marginTop: 10 },
  reviews: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 16,
    padding: 16,
    marginTop: 22,
  },
  reviewsTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 22 },
  reviewSummary: { color: theme.muted, fontSize: 13, marginTop: 5, marginBottom: 12 },
  reviewCard: { borderTopWidth: 1, borderTopColor: theme.line, paddingVertical: 12 },
  reviewStars: { color: theme.orange, fontSize: 14 },
  verifiedReview: { color: theme.green, fontSize: 12, fontWeight: '700', marginTop: 4 },
  reviewAuthor: { color: theme.ink, fontSize: 13, fontWeight: '700', marginTop: 5 },
  reviewComment: { color: theme.muted, fontSize: 14, lineHeight: 20, marginTop: 5 },
  reviewForm: { borderTopWidth: 1, borderTopColor: theme.line, paddingTop: 14, marginTop: 6 },
  reviewFormTitle: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', gap: 4, marginTop: 8, marginBottom: 12 },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ratingStar: { color: theme.line, fontSize: 28 },
  ratingStarSelected: { color: theme.orange },
  reviewError: { color: theme.danger, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  reviewMessage: { color: theme.green, fontSize: 13, marginBottom: 10 },
  reviewNote: { color: theme.muted, fontSize: 12, lineHeight: 18, marginTop: 9 },
  deleteButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  deleteReview: { color: theme.danger, fontSize: 13, fontWeight: '700' },
  signInLink: { color: theme.green, fontSize: 14, fontWeight: '700', marginTop: 10 },
});
