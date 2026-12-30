import { requireSupabase } from '../lib/supabase';
import { invalidateProductCache } from './products-api';

export type ReviewSort = 'newest' | 'highest' | 'lowest' | 'helpful';

export type ProductReview = {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  photos: string[];
  helpfulCount: number;
  isHelpful: boolean;
  createdAt: string;
  isMine: boolean;
};

export async function listProductReviews(
  productId: string,
  currentUserId: string | null = null,
  limit = 50,
  offset = 0,
): Promise<ProductReview[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safeOffset = Math.max(offset, 0);
  const client = requireSupabase();
  const [{ data, error }, votesResult] = await Promise.all([
    client
      .from('reviews')
      .select('id, user_id, product_id, author_name, rating, comment, photos, helpful_count, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1),
    currentUserId
      ? client
          .from('review_helpful_votes')
          .select('review_id')
          .eq('user_id', currentUserId)
      : Promise.resolve({ data: [] as { review_id: string }[], error: null }),
  ]);
  if (error) {
    // Fallback when optional photos/helpful_count migration hasn't been applied yet.
    const fallback = await client
      .from('reviews')
      .select('id, user_id, product_id, author_name, rating, comment, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit - 1);
    if (fallback.error) throw fallback.error;
    return fallback.data.map((review) => ({
      id: review.id,
      productId: review.product_id,
      authorName: review.author_name,
      rating: review.rating,
      comment: review.comment,
      photos: [],
      helpfulCount: 0,
      isHelpful: false,
      createdAt: review.created_at,
      isMine: Boolean(currentUserId && review.user_id === currentUserId),
    }));
  }
  const votedIds = new Set(
    !votesResult.error && votesResult.data
      ? votesResult.data.map((vote) => vote.review_id)
      : [],
  );

  return data.map((review) => ({
    id: review.id,
    productId: review.product_id,
    authorName: review.author_name,
    rating: review.rating,
    comment: review.comment,
    photos: Array.isArray(review.photos) ? review.photos : [],
    helpfulCount: review.helpful_count ?? 0,
    isHelpful: votedIds.has(review.id),
    createdAt: review.created_at,
    isMine: Boolean(currentUserId && review.user_id === currentUserId),
  }));
}

export async function saveProductReview(
  productId: string,
  rating: number,
  comment: string,
  existingReviewId?: string,
  photos: string[] = [],
): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Choose a rating from 1 to 5 stars.');
  }
  if (!comment.trim()) throw new Error('Write a comment before submitting your review.');
  if (comment.trim().length > 2000) throw new Error('Reviews must be 2,000 characters or less.');
  const cleanPhotos = photos
    .map((uri) => uri.trim())
    .filter((uri) => /^https?:\/\//i.test(uri))
    .slice(0, 4);

  const client = requireSupabase();
  const payload = cleanPhotos.length
    ? { rating, comment: comment.trim(), photos: cleanPhotos }
    : { rating, comment: comment.trim() };
  const result = existingReviewId
    ? await client.from('reviews').update(payload).eq('id', existingReviewId).select('id').single()
    : await client.from('reviews').insert({ product_id: productId, ...payload }).select('id').single();
  if (result.error) throw result.error;
  invalidateProductCache(productId);
}

export async function deleteProductReview(reviewId: string, productId?: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .select('id')
    .single();
  if (error) throw error;
  if (productId) invalidateProductCache(productId);
}

export type AdminReviewItem = {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export async function listAllReviewsForAdmin(limit = 30, offset = 0): Promise<AdminReviewItem[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const safeOffset = Math.max(offset, 0);
  const { data, error } = await requireSupabase()
    .from('reviews')
    .select('id, product_id, author_name, rating, comment, created_at')
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    productId: row.product_id,
    authorName: row.author_name,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
  }));
}

export async function toggleReviewHelpful(
  reviewId: string,
): Promise<{ voted: boolean; helpfulCount: number }> {
  const { data, error } = await requireSupabase().rpc('toggle_review_helpful', {
    p_review_id: reviewId,
  });
  if (error) throw error;
  const row = data?.[0];
  return {
    voted: Boolean(row?.voted),
    helpfulCount: Number(row?.helpful_count ?? 0),
  };
}
