import { requireSupabase } from '../lib/supabase';
import { clearProductCaches } from './products-api';

export type ProductReview = {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  isMine: boolean;
};

export async function listProductReviews(productId: string): Promise<ProductReview[]> {
  const client = requireSupabase();
  const [{ data: authData }, { data, error }] = await Promise.all([
    client.auth.getUser(),
    client
      .from('reviews')
      .select('id, user_id, product_id, author_name, rating, comment, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false }),
  ]);
  if (error) throw error;

  return data.map((review) => ({
    id: review.id,
    productId: review.product_id,
    authorName: review.author_name,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.created_at,
    isMine: review.user_id === authData.user?.id,
  }));
}

export async function saveProductReview(
  productId: string,
  rating: number,
  comment: string,
  existingReviewId?: string,
): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Choose a rating from 1 to 5 stars.');
  }
  if (!comment.trim()) throw new Error('Write a comment before submitting your review.');
  if (comment.trim().length > 2000) throw new Error('Reviews must be 2,000 characters or less.');

  const client = requireSupabase();
  const payload = { rating, comment: comment.trim() };
  const result = existingReviewId
    ? await client.from('reviews').update(payload).eq('id', existingReviewId).select('id').single()
    : await client.from('reviews').insert({ product_id: productId, ...payload }).select('id').single();
  if (result.error) throw result.error;
  clearProductCaches();
}

export async function deleteProductReview(reviewId: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .select('id')
    .single();
  if (error) throw error;
  clearProductCaches();
}
